import { asc, desc, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import {
  inventoryItems,
  orderMaterialUsages,
  orders,
  type InventoryItem,
  type OrderMaterialUsage,
} from "@/db/schema";
import { roundQty } from "@/lib/inventory";
import {
  normalizeMiscCostForRead,
  resolveMiscCostForWrite,
  upsertBouquetRecipe,
} from "@/lib/recipes";

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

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
  if (cleanMaterials.length > 0) {
    try {
      const ids = cleanMaterials.map((m) => m.inventoryItemId);
      const rows = await db
        .select()
        .from(inventoryItems)
        .where(inArray(inventoryItems.id, ids));
      matchedInventoryById = new Map(rows.map((r) => [r.id, r]));
    } catch (err) {
      console.error("POST /api/orders inventory lookup failed:", err);
      return NextResponse.json(
        { error: "Gagal memeriksa stok bahan." },
        { status: 500 },
      );
    }
  }

  const usageSnapshots = cleanMaterials
    .map((entry) => {
      const inv = matchedInventoryById.get(entry.inventoryItemId);
      if (!inv) return null;
      return {
        inventoryItemId: inv.id,
        materialName: inv.name,
        unit: inv.unit,
        qtyUsed: entry.qtyUsed,
        unitPriceSnapshot: inv.unitPrice,
        currentStockQty: inv.stockQty,
      };
    })
    .filter((row): row is NonNullable<typeof row> => row !== null);

  const materialsCogs = usageSnapshots.reduce(
    (sum, item) => sum + Math.round(item.qtyUsed * item.unitPriceSnapshot),
    0,
  );

  const { miscCost: resolvedMiscCost, miscCostItems: resolvedMiscCostItems } =
    resolveMiscCostForWrite(input.miscCostItems, input.miscCost);

  const computedCogs = materialsCogs + resolvedMiscCost;
  const finalEstimatedCogs =
    (usageSnapshots.length > 0 || resolvedMiscCost > 0) &&
    (input.estimatedCogs === undefined || input.estimatedCogs === 0)
      ? computedCogs
      : (input.estimatedCogs ?? computedCogs);

  let insertedOrderId: number | null = null;
  try {
    const [createdOrder] = await db
      .insert(orders)
      .values({
        orderDate: input.orderDate,
        customerName: input.customerName,
        bouquetName: input.bouquetName,
        sellingPrice: input.sellingPrice,
        estimatedCogs: finalEstimatedCogs,
        recipeId: input.recipeId ?? null,
        miscCost: resolvedMiscCost,
        miscCostItems: resolvedMiscCostItems,
        status: input.status,
        notes: normalizedNotes,
      })
      .returning();

    insertedOrderId = createdOrder.id;

    const shouldDeduct = input.status !== "cancelled";
    let insertedUsages: OrderMaterialUsage[] = [];

    if (usageSnapshots.length > 0) {
      insertedUsages = await db
        .insert(orderMaterialUsages)
        .values(
          usageSnapshots.map((snap) => ({
            orderId: createdOrder.id,
            inventoryItemId: snap.inventoryItemId,
            materialName: snap.materialName,
            unit: snap.unit,
            qtyUsed: snap.qtyUsed,
            unitPriceSnapshot: snap.unitPriceSnapshot,
            stockDeducted: shouldDeduct,
          })),
        )
        .returning();

      if (shouldDeduct) {
        const now = new Date();
        for (const snap of usageSnapshots) {
          const nextStock = roundQty(
            Math.max(0, snap.currentStockQty - snap.qtyUsed),
          );
          await db
            .update(inventoryItems)
            .set({ stockQty: nextStock, updatedAt: now })
            .where(eq(inventoryItems.id, snap.inventoryItemId));
        }
      }
    }

    // Optionally save bouquet recipe (best-effort after order & stock are persisted)
    if (input.saveAsRecipe && usageSnapshots.length > 0) {
      try {
        const savedRecipe = await upsertBouquetRecipe({
          name: input.bouquetName,
          defaultSellingPrice: input.sellingPrice,
          miscCost: resolvedMiscCost,
          miscCostItems: resolvedMiscCostItems,
          notes: null,
          items: usageSnapshots.map((s) => ({
            inventoryItemId: s.inventoryItemId,
            qtyUsed: s.qtyUsed,
          })),
        });
        if (!createdOrder.recipeId) {
          await db
            .update(orders)
            .set({ recipeId: savedRecipe.id })
            .where(eq(orders.id, createdOrder.id));
        }
      } catch (recipeErr) {
        console.error("POST /api/orders saveAsRecipe warning:", recipeErr);
      }
    }

    revalidatePath("/");
    revalidatePath("/materials");
    revalidatePath("/orders");

    return NextResponse.json(
      { order: { ...createdOrder, usages: insertedUsages } },
      { status: 201 },
    );
  } catch (err) {
    console.error("POST /api/orders failed:", err);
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
