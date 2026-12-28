import { and, asc, eq, isNotNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { inventoryItems, orderMaterialUsages, orders } from "@/db/schema";
import { getTodayWibDate } from "@/lib/fifo";
import {
  deductStockFIFO,
  ensureInventoryBatchesBackfilled,
  restoreStockToBatch,
  roundQty,
} from "@/lib/inventory";
import { resolveMiscCostForWrite } from "@/lib/recipes";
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

const patchOrderSchema = z
  .object({
    orderDate: z
      .string()
      .regex(ISO_DATE_REGEX, "Format tanggal harus YYYY-MM-DD.")
      .optional(),
    customerName: z
      .string()
      .trim()
      .min(1, "Nama pelanggan wajib diisi.")
      .max(80, "Nama pelanggan maksimal 80 karakter.")
      .optional(),
    bouquetName: z
      .string()
      .trim()
      .min(1, "Nama buket wajib diisi.")
      .max(100, "Nama buket maksimal 100 karakter.")
      .optional(),
    sellingPrice: z
      .number()
      .int("Harga jual harus bilangan bulat.")
      .min(0, "Harga jual tidak boleh negatif.")
      .max(500_000_000, "Harga jual terlalu besar.")
      .optional(),
    estimatedCogs: z
      .number()
      .int("Estimasi HPP harus bilangan bulat.")
      .min(0, "Estimasi HPP tidak boleh negatif.")
      .max(500_000_000, "Estimasi HPP terlalu besar.")
      .optional(),
    miscCost: z
      .number()
      .int("Biaya pendukung harus bilangan bulat.")
      .min(0, "Biaya pendukung tidak boleh negatif.")
      .max(500_000_000, "Biaya pendukung terlalu besar.")
      .optional(),
    miscCostItems: z
      .array(miscCostItemSchema)
      .max(20, "Maksimal 20 item biaya pendukung.")
      .optional(),
    status: z.enum(["pending", "done", "cancelled"]).optional(),
    customerPhone: optionalTrimmedText(24, "Nomor HP maksimal 24 karakter."),
    pickupDate: optionalIsoDateSchema,
    pickupTime: optionalTimeSchema,
    cardMessage: optionalTrimmedText(500, "Pesan kartu maksimal 500 karakter."),
    dpAmount: z
      .number()
      .int("Nominal DP harus bilangan bulat.")
      .min(0, "Nominal DP tidak boleh negatif.")
      .max(500_000_000, "Nominal DP terlalu besar.")
      .optional(),
    paymentStatus: z.enum(["unpaid", "dp", "paid"]).optional(),
    markPaid: z.boolean().optional(),
    eventTag: optionalTrimmedText(40, "Tag acara maksimal 40 karakter."),
    notes: z
      .string()
      .trim()
      .max(200, "Catatan maksimal 200 karakter.")
      .nullable()
      .optional(),
  })
  .refine(
    (data) =>
      data.orderDate !== undefined ||
      data.customerName !== undefined ||
      data.bouquetName !== undefined ||
      data.sellingPrice !== undefined ||
      data.estimatedCogs !== undefined ||
      data.miscCost !== undefined ||
      data.miscCostItems !== undefined ||
      data.status !== undefined ||
      data.customerPhone !== undefined ||
      data.pickupDate !== undefined ||
      data.pickupTime !== undefined ||
      data.cardMessage !== undefined ||
      data.dpAmount !== undefined ||
      data.paymentStatus !== undefined ||
      data.markPaid !== undefined ||
      data.eventTag !== undefined ||
      data.notes !== undefined,
    { message: "Tidak ada perubahan yang dikirim." },
  );

type RouteContext = {
  params: Promise<{ id: string }>;
};

function parseOrderId(rawId: string): number | null {
  if (!/^\d+$/.test(rawId)) return null;
  const parsed = Number(rawId);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

async function restoreOrderStock(orderId: number): Promise<void> {
  const db = getDb();
  const usagesToRestore = await db
    .select()
    .from(orderMaterialUsages)
    .where(
      and(
        eq(orderMaterialUsages.orderId, orderId),
        eq(orderMaterialUsages.stockDeducted, true),
        isNotNull(orderMaterialUsages.inventoryItemId),
      ),
    )
    .orderBy(asc(orderMaterialUsages.id));

  const today = getTodayWibDate();

  for (const usage of usagesToRestore) {
    if (usage.inventoryItemId === null) continue;
    await restoreStockToBatch(
      usage.batchId,
      usage.inventoryItemId,
      usage.qtyUsed,
      usage.batchDateSnapshot ?? today,
      usage.unitPriceSnapshot,
    );

    await db
      .update(orderMaterialUsages)
      .set({ stockDeducted: false })
      .where(eq(orderMaterialUsages.id, usage.id));
  }
}

async function redeductOrderStockFIFO(orderId: number): Promise<void> {
  await ensureInventoryBatchesBackfilled();

  const db = getDb();
  const inactiveUsages = await db
    .select()
    .from(orderMaterialUsages)
    .where(
      and(
        eq(orderMaterialUsages.orderId, orderId),
        eq(orderMaterialUsages.stockDeducted, false),
        isNotNull(orderMaterialUsages.inventoryItemId),
      ),
    )
    .orderBy(asc(orderMaterialUsages.id));

  if (inactiveUsages.length === 0) return;

  // Aggregate total qty per inventoryItemId before running fresh FIFO deduction
  const aggregated = new Map<
    number,
    {
      qtyUsed: number;
      materialName: string;
      unit: string;
      fallbackUnitPrice: number;
    }
  >();

  for (const usage of inactiveUsages) {
    if (usage.inventoryItemId === null) continue;
    const prev = aggregated.get(usage.inventoryItemId);
    if (prev) {
      prev.qtyUsed = roundQty(prev.qtyUsed + usage.qtyUsed);
    } else {
      aggregated.set(usage.inventoryItemId, {
        qtyUsed: roundQty(usage.qtyUsed),
        materialName: usage.materialName,
        unit: usage.unit,
        fallbackUnitPrice: usage.unitPriceSnapshot,
      });
    }
  }

  // Delete old inactive slice rows so fresh FIFO slices replace them cleanly
  await db
    .delete(orderMaterialUsages)
    .where(
      and(
        eq(orderMaterialUsages.orderId, orderId),
        eq(orderMaterialUsages.stockDeducted, false),
        isNotNull(orderMaterialUsages.inventoryItemId),
      ),
    );

  const freshRows: (typeof orderMaterialUsages.$inferInsert)[] = [];

  for (const [inventoryItemId, agg] of aggregated.entries()) {
    if (agg.qtyUsed <= 0) continue;

    const [inv] = await db
      .select()
      .from(inventoryItems)
      .where(eq(inventoryItems.id, inventoryItemId))
      .limit(1);

    if (!inv) {
      freshRows.push({
        orderId,
        inventoryItemId: null,
        batchId: null,
        batchDateSnapshot: null,
        materialName: agg.materialName,
        unit: agg.unit,
        qtyUsed: agg.qtyUsed,
        unitPriceSnapshot: agg.fallbackUnitPrice,
        stockDeducted: false,
      });
      continue;
    }

    const result = await deductStockFIFO(
      inv.id,
      agg.qtyUsed,
      inv.unitPrice || agg.fallbackUnitPrice,
    );

    for (const slice of result.slices) {
      freshRows.push({
        orderId,
        inventoryItemId: inv.id,
        batchId: slice.batchId,
        batchDateSnapshot: slice.purchasedDate,
        materialName: inv.name,
        unit: inv.unit,
        qtyUsed: slice.qtyUsed,
        unitPriceSnapshot: slice.unitPrice,
        stockDeducted: true,
      });
    }
  }

  if (freshRows.length > 0) {
    await db.insert(orderMaterialUsages).values(freshRows);
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const { id: rawId } = await context.params;
  const orderId = parseOrderId(rawId);
  if (orderId === null) {
    return NextResponse.json(
      { error: "ID order tidak valid." },
      { status: 400 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Format permintaan tidak valid." },
      { status: 400 },
    );
  }

  const parsed = patchOrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message ?? "Data perubahan tidak valid.",
      },
      { status: 400 },
    );
  }

  try {
    const db = getDb();
    const [existing] = await db
      .select()
      .from(orders)
      .where(eq(orders.id, orderId))
      .limit(1);

    if (!existing) {
      return NextResponse.json(
        { error: "Order tidak ditemukan." },
        { status: 404 },
      );
    }

    const effectiveSellingPrice =
      parsed.data.sellingPrice ?? existing.sellingPrice;

    if (
      parsed.data.dpAmount !== undefined &&
      parsed.data.dpAmount > effectiveSellingPrice
    ) {
      return NextResponse.json(
        { error: "Nominal DP tidak boleh melebihi harga jual." },
        { status: 400 },
      );
    }

    const updates: Partial<typeof orders.$inferInsert> = {};
    if (parsed.data.orderDate !== undefined) {
      updates.orderDate = parsed.data.orderDate;
    }
    if (parsed.data.customerName !== undefined) {
      updates.customerName = parsed.data.customerName;
    }
    if (parsed.data.bouquetName !== undefined) {
      updates.bouquetName = parsed.data.bouquetName;
    }
    if (parsed.data.sellingPrice !== undefined) {
      updates.sellingPrice = parsed.data.sellingPrice;
      if (
        parsed.data.dpAmount === undefined &&
        existing.dpAmount > effectiveSellingPrice
      ) {
        updates.dpAmount = effectiveSellingPrice;
      }
    }
    if (parsed.data.estimatedCogs !== undefined) {
      updates.estimatedCogs = parsed.data.estimatedCogs;
    }
    if (
      parsed.data.miscCostItems !== undefined ||
      parsed.data.miscCost !== undefined
    ) {
      const resolved = resolveMiscCostForWrite(
        parsed.data.miscCostItems,
        parsed.data.miscCost,
      );
      updates.miscCost = resolved.miscCost;
      updates.miscCostItems = resolved.miscCostItems;
    }
    if (parsed.data.status !== undefined) {
      updates.status = parsed.data.status;
    }
    if (parsed.data.customerPhone !== undefined) {
      updates.customerPhone = parsed.data.customerPhone;
    }
    if (parsed.data.pickupDate !== undefined) {
      updates.pickupDate = parsed.data.pickupDate;
    }
    if (parsed.data.pickupTime !== undefined) {
      updates.pickupTime = parsed.data.pickupTime;
    }
    if (parsed.data.cardMessage !== undefined) {
      updates.cardMessage = parsed.data.cardMessage;
    }
    if (parsed.data.eventTag !== undefined) {
      updates.eventTag = parsed.data.eventTag;
    }
    if (parsed.data.dpAmount !== undefined) {
      updates.dpAmount = parsed.data.dpAmount;
    }

    if (parsed.data.markPaid === true) {
      updates.paymentStatus = "paid";
    } else if (parsed.data.paymentStatus !== undefined) {
      updates.paymentStatus = parsed.data.paymentStatus;
    } else if (parsed.data.dpAmount !== undefined) {
      updates.paymentStatus =
        effectiveSellingPrice > 0 &&
        parsed.data.dpAmount >= effectiveSellingPrice
          ? "paid"
          : parsed.data.dpAmount > 0
            ? "dp"
            : "unpaid";
    }

    if (parsed.data.notes !== undefined) {
      updates.notes =
        parsed.data.notes && parsed.data.notes.length > 0
          ? parsed.data.notes
          : null;
    }

    const [updated] = await db
      .update(orders)
      .set(updates)
      .where(eq(orders.id, orderId))
      .returning();

    const nextStatus = parsed.data.status;
    if (nextStatus && nextStatus !== existing.status) {
      if (nextStatus === "cancelled") {
        await restoreOrderStock(orderId);
      } else if (existing.status === "cancelled") {
        await redeductOrderStockFIFO(orderId);
      }
    }

    revalidatePath("/");
    revalidatePath("/materials");
    revalidatePath("/orders");

    // Sync whenever order status/financial/PO billing fields change (keeps Ringkasan & Daftar Order aligned)
    const affectsSheets =
      existing.status === "done" ||
      updated.status === "done" ||
      parsed.data.status !== undefined ||
      parsed.data.sellingPrice !== undefined ||
      parsed.data.estimatedCogs !== undefined ||
      parsed.data.miscCost !== undefined ||
      parsed.data.miscCostItems !== undefined ||
      parsed.data.dpAmount !== undefined ||
      parsed.data.paymentStatus !== undefined ||
      parsed.data.markPaid !== undefined ||
      parsed.data.pickupDate !== undefined ||
      parsed.data.pickupTime !== undefined ||
      parsed.data.eventTag !== undefined;

    if (affectsSheets) {
      scheduleSheetsSync(
        existing.status === "done" || updated.status === "done"
          ? "order_updated_done"
          : "order_updated_po",
      );
    }

    return NextResponse.json({ order: updated });
  } catch (err) {
    console.error("PATCH /api/orders/[id] failed:", err);
    return NextResponse.json(
      { error: "Gagal memperbarui order." },
      { status: 500 },
    );
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  const { id: rawId } = await context.params;
  const orderId = parseOrderId(rawId);
  if (orderId === null) {
    return NextResponse.json(
      { error: "ID order tidak valid." },
      { status: 400 },
    );
  }

  try {
    const db = getDb();
    const [existing] = await db
      .select({ id: orders.id, status: orders.status })
      .from(orders)
      .where(eq(orders.id, orderId))
      .limit(1);

    if (!existing) {
      return NextResponse.json(
        { error: "Order tidak ditemukan." },
        { status: 404 },
      );
    }

    // Refund every deducted FIFO slice back to its exact batch before deleting the order
    await restoreOrderStock(orderId);

    const [deleted] = await db
      .delete(orders)
      .where(eq(orders.id, orderId))
      .returning({ id: orders.id });

    revalidatePath("/");
    revalidatePath("/materials");
    revalidatePath("/orders");

    // Sync whenever any order is deleted so Ringkasan PO counts/receivables & Daftar Order stay exact
    scheduleSheetsSync(
      existing.status === "done" ? "order_deleted_done" : "order_deleted_po",
    );

    return NextResponse.json({ ok: true, id: deleted?.id ?? orderId });
  } catch (err) {
    console.error("DELETE /api/orders/[id] failed:", err);
    return NextResponse.json(
      { error: "Gagal menghapus order." },
      { status: 500 },
    );
  }
}
