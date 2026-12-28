import { asc, desc, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import {
  inventoryBatches,
  inventoryItems,
  orderMaterialUsages,
  orders,
  type InventoryItem,
  type OrderMaterialUsage,
} from "@/db/schema";
import {
  getTodayWibDate,
  simulateFifoCost,
  type InventoryBatchDTO,
} from "@/lib/fifo";
import {
  deductStockFIFO,
  ensureInventoryBatchesBackfilled,
  restoreStockToBatch,
  roundQty,
  toBatchDTO,
} from "@/lib/inventory";
import {
  normalizeMiscCostForRead,
  resolveMiscCostForWrite,
  upsertBouquetRecipe,
} from "@/lib/recipes";
import { scheduleSheetsSync } from "@/lib/sheets-sync";

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_24H_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

const optionalIsoDateSchema = z
  .union([
    z.literal(""),
    z
      .string()
      .trim()
      .regex(ISO_DATE_REGEX, "Format tanggal ambil harus YYYY-MM-DD."),
  ])
  .nullable()
  .optional()
  .transform((v) => (v === "" ? null : v));

const optionalTimeSchema = z
  .union([
    z.literal(""),
    z.string().trim().regex(TIME_24H_REGEX, "Format jam ambil harus HH:mm."),
  ])
  .nullable()
  .optional()
  .transform((v) => (v === "" ? null : v));

const optionalTrimmedText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .nullable()
    .optional()
    .transform((v) => (v === "" ? null : v));

const miscCostItemSchema = z.object({
  label: z
    .string()
    .trim()
    .min(1, "Nama biaya pendukung wajib diisi.")
    .max(60, "Nama biaya maksimal 60 karakter."),
  amount: z
    .number()
    .int("Nominal biaya harus bilangan bulat.")
    .min(0, "Nominal biaya tidak boleh negatif.")
    .max(100_000_000, "Nominal biaya terlalu besar."),
});

const orderMaterialInputSchema = z.object({
  inventoryItemId: z
    .number()
    .int("ID bahan tidak valid.")
    .min(1, "ID bahan tidak valid."),
  qtyUsed: z
    .number()
    .finite("Jumlah bahan tidak valid.")
    .gt(0, "Jumlah pakai harus lebih dari 0.")
    .max(100_000, "Jumlah pakai terlalu besar."),
});

const createOrderSchema = z.object({
  orderDate: z
    .string()
    .regex(ISO_DATE_REGEX, "Format tanggal harus YYYY-MM-DD."),
  customerName: z
    .string()
    .trim()
    .min(1, "Nama pelanggan wajib diisi.")
    .max(80, "Nama pelanggan maksimal 80 karakter."),
  bouquetName: z
    .string()
    .trim()
    .min(1, "Nama buket wajib diisi.")
    .max(100, "Nama buket maksimal 100 karakter."),
  sellingPrice: z
    .number()
    .int("Harga jual harus bilangan bulat.")
    .min(0, "Harga jual tidak boleh negatif.")
    .max(500_000_000, "Harga jual terlalu besar."),
  estimatedCogs: z
    .number()
    .int("Estimasi HPP harus bilangan bulat.")
    .min(0, "Estimasi HPP tidak boleh negatif.")
    .max(500_000_000, "Estimasi HPP terlalu besar.")
    .optional(),
  recipeId: z.number().int().min(1).nullable().optional(),
  miscCost: z
    .number()
    .int("Biaya pendukung harus bilangan bulat.")
    .min(0, "Biaya pendukung tidak boleh negatif.")
    .max(500_000_000, "Biaya pendukung terlalu besar.")
    .default(0),
  miscCostItems: z
    .array(miscCostItemSchema)
    .max(20, "Maksimal 20 item biaya pendukung.")
    .optional(),
  saveAsRecipe: z.boolean().default(false),
  materials: z.array(orderMaterialInputSchema).max(50).optional(),
  status: z.enum(["pending", "done", "cancelled"]).default("pending"),
  customerPhone: optionalTrimmedText(24, "Nomor HP maksimal 24 karakter."),
  pickupDate: optionalIsoDateSchema,
  pickupTime: optionalTimeSchema,
  cardMessage: optionalTrimmedText(500, "Pesan kartu maksimal 500 karakter."),
  dpAmount: z
    .number()
    .int("Nominal DP harus bilangan bulat.")
    .min(0, "Nominal DP tidak boleh negatif.")
    .max(500_000_000, "Nominal DP terlalu besar.")
    .default(0),
  paymentStatus: z.enum(["unpaid", "dp", "paid"]).optional(),
  eventTag: optionalTrimmedText(40, "Tag acara maksimal 40 karakter."),
  notes: z
    .string()
    .trim()
    .max(200, "Catatan maksimal 200 karakter.")
    .nullable()
    .optional(),
});

export async function GET() {
  try {
    const db = getDb();
    const [orderList, allUsages] = await Promise.all([
      db
        .select()
        .from(orders)
        .orderBy(desc(orders.orderDate), desc(orders.id)),
      db
        .select()
        .from(orderMaterialUsages)
        .orderBy(asc(orderMaterialUsages.id)),
    ]);

    const usagesByOrder = new Map<number, OrderMaterialUsage[]>();
    for (const usage of allUsages) {
      const list = usagesByOrder.get(usage.orderId);
      if (list) {
        list.push(usage);
      } else {
        usagesByOrder.set(usage.orderId, [usage]);
      }
    }

    const data = orderList.map((order) => ({
      ...order,
      miscCostItems: normalizeMiscCostForRead(
        order.miscCostItems,
        order.miscCost,
      ),
      usages: usagesByOrder.get(order.id) ?? [],
    }));

    return NextResponse.json({ orders: data });
  } catch (err) {
    console.error("GET /api/orders failed:", err);
    return NextResponse.json(
      { error: "Gagal memuat daftar order." },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Format permintaan tidak valid." },
      { status: 400 },
    );
  }

  const parsed = createOrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message ?? "Data order tidak valid.",
      },
      { status: 400 },
    );
  }

  const input = parsed.data;
  if (input.dpAmount > input.sellingPrice) {
    return NextResponse.json(
      { error: "Nominal DP tidak boleh melebihi harga jual." },
      { status: 400 },
    );
  }

  const resolvedPaymentStatus =
    input.paymentStatus ??
    (input.status === "done"
      ? "paid"
      : input.sellingPrice > 0 && input.dpAmount >= input.sellingPrice
        ? "paid"
        : input.dpAmount > 0
          ? "dp"
          : "unpaid");

  const normalizedNotes =
    input.notes && input.notes.length > 0 ? input.notes : null;

  const db = getDb();

  // Merge duplicate materials cleanly
  const mergedMaterials = new Map<number, number>();
  for (const m of input.materials ?? []) {
    const prev = mergedMaterials.get(m.inventoryItemId) ?? 0;
    mergedMaterials.set(m.inventoryItemId, roundQty(prev + m.qtyUsed));
  }
  const cleanMaterials = Array.from(mergedMaterials.entries())
    .filter(([, qty]) => qty > 0)
    .map(([inventoryItemId, qtyUsed]) => ({ inventoryItemId, qtyUsed }));

  let matchedInventoryById = new Map<number, InventoryItem>();
  const batchesByItem = new Map<number, InventoryBatchDTO[]>();

  if (cleanMaterials.length > 0) {
    try {
      await ensureInventoryBatchesBackfilled();
      const ids = cleanMaterials.map((m) => m.inventoryItemId);
      const [rows, batchRows] = await Promise.all([
        db
          .select()
          .from(inventoryItems)
          .where(inArray(inventoryItems.id, ids)),
        db
          .select()
          .from(inventoryBatches)
          .where(inArray(inventoryBatches.inventoryItemId, ids))
          .orderBy(asc(inventoryBatches.purchasedDate), asc(inventoryBatches.id)),
      ]);
      matchedInventoryById = new Map(rows.map((r) => [r.id, r]));
      for (const b of batchRows) {
        const dto = toBatchDTO(b);
        const list = batchesByItem.get(b.inventoryItemId);
        if (list) {
          list.push(dto);
        } else {
          batchesByItem.set(b.inventoryItemId, [dto]);
        }
      }
    } catch (err) {
      console.error("POST /api/orders inventory lookup failed:", err);
      return NextResponse.json(
        { error: "Gagal memeriksa stok bahan." },
        { status: 500 },
      );
    }
  }

  const resolvedMaterials = cleanMaterials
    .map((entry) => {
      const inv = matchedInventoryById.get(entry.inventoryItemId);
      if (!inv) return null;
      return {
        inv,
        qtyUsed: entry.qtyUsed,
        batches: batchesByItem.get(inv.id) ?? [],
      };
    })
    .filter((row): row is NonNullable<typeof row> => row !== null);

  const { miscCost: resolvedMiscCost, miscCostItems: resolvedMiscCostItems } =
    resolveMiscCostForWrite(input.miscCostItems, input.miscCost);

  // Pre-simulate FIFO COGS so we know whether user provided a manual override
  const simulatedMaterialsCogs = resolvedMaterials.reduce((sum, entry) => {
    const sim = simulateFifoCost(
      entry.batches,
      entry.qtyUsed,
      entry.inv.unitPrice,
    );
    return sum + sim.totalCogs;
  }, 0);

  const simulatedTotalCogs = simulatedMaterialsCogs + resolvedMiscCost;
  const hasExplicitManualOverride =
    input.estimatedCogs !== undefined &&
    input.estimatedCogs > 0 &&
    input.estimatedCogs !== simulatedTotalCogs;

  const initialEstimatedCogs = hasExplicitManualOverride
    ? input.estimatedCogs!
    : resolvedMaterials.length > 0 || resolvedMiscCost > 0
      ? simulatedTotalCogs
      : (input.estimatedCogs ?? 0);

  let insertedOrderId: number | null = null;
  const deductedForRollback: {
    batchId: number | null;
    inventoryItemId: number;
    qtyUsed: number;
    purchasedDate: string | null;
    unitPrice: number;
  }[] = [];

  try {
    const [createdOrder] = await db
      .insert(orders)
      .values({
        orderDate: input.orderDate,
        customerName: input.customerName,
        bouquetName: input.bouquetName,
        sellingPrice: input.sellingPrice,
        estimatedCogs: initialEstimatedCogs,
        recipeId: input.recipeId ?? null,
        miscCost: resolvedMiscCost,
        miscCostItems: resolvedMiscCostItems,
        status: input.status,
        customerPhone: input.customerPhone ?? null,
        pickupDate: input.pickupDate ?? null,
        pickupTime: input.pickupTime ?? null,
        cardMessage: input.cardMessage ?? null,
        dpAmount: input.dpAmount,
        paymentStatus: resolvedPaymentStatus,
        eventTag: input.eventTag ?? null,
        notes: normalizedNotes,
      })
      .returning();

    insertedOrderId = createdOrder.id;

    const shouldDeduct = input.status !== "cancelled";
    let insertedUsages: OrderMaterialUsage[] = [];
    let actualMaterialsCogs = 0;

    if (resolvedMaterials.length > 0) {
      const usageRowsToInsert: (typeof orderMaterialUsages.$inferInsert)[] = [];

      for (const entry of resolvedMaterials) {
        if (shouldDeduct) {
          const result = await deductStockFIFO(
            entry.inv.id,
            entry.qtyUsed,
            entry.inv.unitPrice,
          );
          actualMaterialsCogs += result.totalCogs;

          for (const slice of result.slices) {
            deductedForRollback.push({
              batchId: slice.batchId,
              inventoryItemId: entry.inv.id,
              qtyUsed: slice.qtyUsed,
              purchasedDate: slice.purchasedDate,
              unitPrice: slice.unitPrice,
            });
            usageRowsToInsert.push({
              orderId: createdOrder.id,
              inventoryItemId: entry.inv.id,
              batchId: slice.batchId,
              batchDateSnapshot: slice.purchasedDate,
              materialName: entry.inv.name,
              unit: entry.inv.unit,
              qtyUsed: slice.qtyUsed,
              unitPriceSnapshot: slice.unitPrice,
              stockDeducted: true,
            });
          }
        } else {
          const sim = simulateFifoCost(
            entry.batches,
            entry.qtyUsed,
            entry.inv.unitPrice,
          );
          actualMaterialsCogs += sim.totalCogs;

          for (const slice of sim.slices) {
            usageRowsToInsert.push({
              orderId: createdOrder.id,
              inventoryItemId: entry.inv.id,
              batchId: slice.batchId,
              batchDateSnapshot: slice.purchasedDate,
              materialName: entry.inv.name,
              unit: entry.inv.unit,
              qtyUsed: slice.qtyUsed,
              unitPriceSnapshot: slice.unitPrice,
              stockDeducted: false,
            });
          }
        }
      }

      if (usageRowsToInsert.length > 0) {
        insertedUsages = await db
          .insert(orderMaterialUsages)
          .values(usageRowsToInsert)
          .returning();
      }
    }

    // Ensure authoritative FIFO COGS is stored if actual slices differed from pre-sim
    let finalOrder = createdOrder;
    const authoritativeTotalCogs = actualMaterialsCogs + resolvedMiscCost;
    if (
      !hasExplicitManualOverride &&
      resolvedMaterials.length > 0 &&
      authoritativeTotalCogs !== createdOrder.estimatedCogs
    ) {
      const [updatedOrder] = await db
        .update(orders)
        .set({ estimatedCogs: authoritativeTotalCogs })
        .where(eq(orders.id, createdOrder.id))
        .returning();
      if (updatedOrder) {
        finalOrder = updatedOrder;
      }
    }

    // Optionally save bouquet recipe (best-effort after order & stock are persisted)
    if (input.saveAsRecipe && resolvedMaterials.length > 0) {
      try {
        const savedRecipe = await upsertBouquetRecipe({
          name: input.bouquetName,
          defaultSellingPrice: input.sellingPrice,
          miscCost: resolvedMiscCost,
          miscCostItems: resolvedMiscCostItems,
          notes: null,
          items: resolvedMaterials.map((entry) => ({
            inventoryItemId: entry.inv.id,
            qtyUsed: entry.qtyUsed,
          })),
        });
        if (!finalOrder.recipeId) {
          const [linked] = await db
            .update(orders)
            .set({ recipeId: savedRecipe.id })
            .where(eq(orders.id, finalOrder.id))
            .returning();
          if (linked) finalOrder = linked;
        }
      } catch (recipeErr) {
        console.error("POST /api/orders saveAsRecipe warning:", recipeErr);
      }
    }

    revalidatePath("/");
    revalidatePath("/materials");
    revalidatePath("/orders");

    // Keep Ringkasan PO counts, receivables, and Daftar Order synced on every order creation
    scheduleSheetsSync(
      finalOrder.status === "done" ? "order_created_done" : "order_created_po",
    );

    return NextResponse.json(
      { order: { ...finalOrder, usages: insertedUsages } },
      { status: 201 },
    );
  } catch (err) {
    console.error("POST /api/orders failed:", err);
    // Rollback any deducted batches cleanly on partial failure
    const today = getTodayWibDate();
    for (const slice of deductedForRollback) {
      try {
        await restoreStockToBatch(
          slice.batchId,
          slice.inventoryItemId,
          slice.qtyUsed,
          slice.purchasedDate ?? today,
          slice.unitPrice,
        );
      } catch (rollbackErr) {
        console.error("POST /api/orders batch rollback failed:", rollbackErr);
      }
    }
    if (insertedOrderId !== null) {
      try {
        await db.delete(orders).where(eq(orders.id, insertedOrderId));
      } catch (cleanupErr) {
        console.error("POST /api/orders cleanup failed:", cleanupErr);
      }
    }
    return NextResponse.json(
      { error: "Gagal menyimpan order." },
      { status: 500 },
    );
  }
}
