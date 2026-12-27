import { and, asc, eq, gt } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { inventoryBatches, inventoryItems } from "@/db/schema";
import { getTodayWibDate } from "@/lib/fifo";
import {
  addInventoryBatch,
  deductStockFIFO,
  ensureInventoryBatchesBackfilled,
  getSingleInventoryItemWithBatches,
  recalculateInventoryItemSummary,
  roundQty,
} from "@/lib/inventory";
import { scheduleSheetsSync } from "@/lib/sheets-sync";

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const addBatchSchema = z.object({
  purchasedDate: z
    .string()
    .regex(ISO_DATE_REGEX, "Format tanggal kloter harus YYYY-MM-DD."),
  qty: z
    .number()
    .finite("Jumlah kloter tidak valid.")
    .gt(0, "Jumlah kloter harus lebih dari 0.")
    .max(1_000_000),
  totalCost: z
    .number()
    .int("Total harga harus bilangan bulat.")
    .min(0)
    .max(500_000_000)
    .optional(),
  unitPrice: z
    .number()
    .int("Harga satuan harus bilangan bulat.")
    .min(0)
    .max(500_000_000)
    .optional(),
});

const updateBatchSchema = z.object({
  batchId: z.number().int().min(1, "ID kloter tidak valid."),
  purchasedDate: z
    .string()
    .regex(ISO_DATE_REGEX, "Format tanggal kloter harus YYYY-MM-DD.")
    .optional(),
  remainingQty: z
    .number()
    .finite("Sisa kloter tidak valid.")
    .min(0, "Sisa kloter tidak boleh negatif.")
    .max(1_000_000)
    .optional(),
  unitPrice: z
    .number()
    .int("Harga satuan kloter harus bilangan bulat.")
    .min(0)
    .max(500_000_000)
    .optional(),
});

const patchInventorySchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Nama bahan wajib diisi.")
      .max(100, "Nama bahan maksimal 100 karakter.")
      .optional(),
    category: z
      .string()
      .trim()
      .min(1, "Kategori tidak valid.")
      .max(40, "Slug kategori maksimal 40 karakter.")
      .regex(/^[a-z0-9-]+$/, "Format kategori tidak valid.")
      .optional(),
    unit: z
      .enum(["pcs", "lembar", "tangkai", "meter", "batang", "roll", "pack"])
      .optional(),
    stockQty: z
      .number()
      .finite("Jumlah stok tidak valid.")
      .min(0, "Jumlah stok tidak boleh negatif.")
      .max(1_000_000, "Jumlah stok terlalu besar.")
      .optional(),
    adjustDelta: z
      .number()
      .finite("Nilai penyesuaian tidak valid.")
      .min(-1_000_000)
      .max(1_000_000)
      .optional(),
    purchasedDate: z
      .string()
      .regex(ISO_DATE_REGEX, "Format tanggal beli harus YYYY-MM-DD.")
      .optional(),
    addBatch: addBatchSchema.optional(),
    updateBatch: updateBatchSchema.optional(),
    minStock: z
      .number()
      .finite("Batas menipis tidak valid.")
      .min(0, "Batas menipis tidak boleh negatif.")
      .max(1_000_000, "Batas menipis terlalu besar.")
      .optional(),
    unitPrice: z
      .number()
      .int("Harga satuan harus bilangan bulat.")
      .min(0, "Harga satuan tidak boleh negatif.")
      .max(500_000_000, "Harga satuan terlalu besar.")
      .optional(),
    lastPurchaseTotal: z
      .number()
      .int("Harga total harus bilangan bulat.")
      .min(0, "Harga total tidak boleh negatif.")
      .max(500_000_000, "Harga total terlalu besar.")
      .optional(),
    wastePercent: z
      .number()
      .int("Persentase waste harus bilangan bulat.")
      .min(0, "Waste minimal 0%.")
      .max(50, "Waste maksimal 50%.")
      .optional(),
    notes: z
      .string()
      .trim()
      .max(200, "Catatan maksimal 200 karakter.")
      .nullable()
      .optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.category !== undefined ||
      data.unit !== undefined ||
      data.stockQty !== undefined ||
      data.adjustDelta !== undefined ||
      data.addBatch !== undefined ||
      data.updateBatch !== undefined ||
      data.minStock !== undefined ||
      data.unitPrice !== undefined ||
      data.lastPurchaseTotal !== undefined ||
      data.wastePercent !== undefined ||
      data.notes !== undefined,
    { message: "Tidak ada perubahan yang dikirim." },
  );

type RouteContext = {
  params: Promise<{ id: string }>;
};

function parseItemId(rawId: string): number | null {
  if (!/^\d+$/.test(rawId)) return null;
  const parsed = Number(rawId);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const { id: rawId } = await context.params;
  const itemId = parseItemId(rawId);
  if (itemId === null) {
    return NextResponse.json(
      { error: "ID stok tidak valid." },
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

  const parsed = patchInventorySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Data perubahan stok tidak valid.",
      },
      { status: 400 },
    );
  }

  try {
    await ensureInventoryBatchesBackfilled();

    const db = getDb();
    const [existing] = await db
      .select()
      .from(inventoryItems)
      .where(eq(inventoryItems.id, itemId))
      .limit(1);

    if (!existing) {
      return NextResponse.json(
        { error: "Item stok tidak ditemukan." },
        { status: 404 },
      );
    }

    const input = parsed.data;

    // 1. Optional direct addBatch operation
    if (input.addBatch) {
      const qty = roundQty(input.addBatch.qty);
      const unitPrice =
        input.addBatch.unitPrice !== undefined
          ? input.addBatch.unitPrice
          : input.addBatch.totalCost !== undefined && qty > 0
            ? Math.round(input.addBatch.totalCost / qty)
            : existing.unitPrice;
      const totalCost =
        input.addBatch.totalCost !== undefined
          ? input.addBatch.totalCost
          : Math.round(qty * unitPrice);

      await db
        .update(inventoryItems)
        .set({ lastPurchaseTotal: totalCost, updatedAt: new Date() })
        .where(eq(inventoryItems.id, itemId));

      await addInventoryBatch({
        inventoryItemId: itemId,
        purchasedDate: input.addBatch.purchasedDate,
        qty,
        unitPrice,
        totalCost,
        source: "manual",
      });
    }

    // 2. Optional inline batch edit (e.g., adjusting purchase date / remaining / unitPrice)
    if (input.updateBatch) {
      const [targetBatch] = await db
        .select()
        .from(inventoryBatches)
        .where(
          and(
            eq(inventoryBatches.id, input.updateBatch.batchId),
            eq(inventoryBatches.inventoryItemId, itemId),
          ),
        )
        .limit(1);

      if (!targetBatch) {
        return NextResponse.json(
          { error: "Kloter stok tidak ditemukan." },
          { status: 404 },
        );
      }

      const batchPatch: Partial<typeof inventoryBatches.$inferInsert> = {};
      if (input.updateBatch.purchasedDate !== undefined) {
        batchPatch.purchasedDate = input.updateBatch.purchasedDate;
      }
      if (input.updateBatch.remainingQty !== undefined) {
        const nextRem = roundQty(Math.max(0, input.updateBatch.remainingQty));
        batchPatch.remainingQty = nextRem;
        batchPatch.initialQty = roundQty(
          Math.max(targetBatch.initialQty, nextRem),
        );
      }
      if (input.updateBatch.unitPrice !== undefined) {
        batchPatch.unitPrice = input.updateBatch.unitPrice;
      }

      if (Object.keys(batchPatch).length > 0) {
        await db
          .update(inventoryBatches)
          .set(batchPatch)
          .where(eq(inventoryBatches.id, targetBatch.id));
        await recalculateInventoryItemSummary(itemId);
      }
    }

    // 3. Metadata updates on inventory_items
    const updates: Partial<typeof inventoryItems.$inferInsert> = {
      updatedAt: new Date(),
    };
    let hasMetadataUpdate = false;

    if (input.name !== undefined) {
      updates.name = input.name;
      hasMetadataUpdate = true;
    }
    if (input.category !== undefined) {
      updates.category = input.category;
      hasMetadataUpdate = true;
    }
    if (input.unit !== undefined) {
      updates.unit = input.unit;
      hasMetadataUpdate = true;
    }
    if (input.minStock !== undefined) {
      updates.minStock = roundQty(input.minStock);
      hasMetadataUpdate = true;
    }
    if (input.unitPrice !== undefined) {
      updates.unitPrice = input.unitPrice;
      hasMetadataUpdate = true;
    }
    if (input.lastPurchaseTotal !== undefined) {
      updates.lastPurchaseTotal = input.lastPurchaseTotal;
      hasMetadataUpdate = true;
    }
    if (input.wastePercent !== undefined) {
      updates.wastePercent = input.wastePercent;
      hasMetadataUpdate = true;
    }
    if (input.notes !== undefined) {
      updates.notes =
        input.notes && input.notes.length > 0 ? input.notes : null;
      hasMetadataUpdate = true;
    }

    if (hasMetadataUpdate) {
      await db
        .update(inventoryItems)
        .set(updates)
        .where(eq(inventoryItems.id, itemId));
    }

    // Keep oldest active batch's unitPrice synced if user explicitly edited unitPrice in Kelola Stok
    if (input.unitPrice !== undefined && input.unitPrice !== existing.unitPrice) {
      const [oldestActive] = await db
        .select()
        .from(inventoryBatches)
        .where(
          and(
            eq(inventoryBatches.inventoryItemId, itemId),
            gt(inventoryBatches.remainingQty, 0),
          ),
        )
        .orderBy(asc(inventoryBatches.purchasedDate), asc(inventoryBatches.id))
        .limit(1);

      if (oldestActive) {
        await db
          .update(inventoryBatches)
          .set({ unitPrice: input.unitPrice })
          .where(eq(inventoryBatches.id, oldestActive.id));
      }
    }

    // 4. Stock quantity mutations reconciled cleanly through FIFO batches
    const effectiveUnitPrice = input.unitPrice ?? existing.unitPrice;
    if (input.adjustDelta !== undefined) {
      const delta = roundQty(input.adjustDelta);
      if (delta < 0) {
        await deductStockFIFO(itemId, Math.abs(delta), effectiveUnitPrice);
      } else if (delta > 0) {
        await addInventoryBatch({
          inventoryItemId: itemId,
          purchasedDate: input.purchasedDate || getTodayWibDate(),
          qty: delta,
          unitPrice: effectiveUnitPrice,
          totalCost: Math.round(delta * effectiveUnitPrice),
          source: "manual",
        });
      }
    } else if (input.stockQty !== undefined) {
      const targetQty = roundQty(Math.max(0, input.stockQty));
      const delta = roundQty(targetQty - existing.stockQty);
      if (delta < 0) {
        await deductStockFIFO(itemId, Math.abs(delta), effectiveUnitPrice);
      } else if (delta > 0) {
        await addInventoryBatch({
          inventoryItemId: itemId,
          purchasedDate: input.purchasedDate || getTodayWibDate(),
          qty: delta,
          unitPrice: effectiveUnitPrice,
          totalCost: Math.round(delta * effectiveUnitPrice),
          source: "manual",
        });
      }
    }

    const enriched = await getSingleInventoryItemWithBatches(itemId);

    revalidatePath("/");
    revalidatePath("/materials");
    revalidatePath("/orders");

    scheduleSheetsSync("inventory-updated");

    return NextResponse.json({ item: enriched });
  } catch (err) {
    console.error("PATCH /api/inventory/[id] failed:", err);
    return NextResponse.json(
      { error: "Gagal memperbarui stok bahan." },
      { status: 500 },
    );
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  const { id: rawId } = await context.params;
  const itemId = parseItemId(rawId);
  if (itemId === null) {
    return NextResponse.json(
      { error: "ID stok tidak valid." },
      { status: 400 },
    );
  }

  try {
    const db = getDb();
    const [deleted] = await db
      .delete(inventoryItems)
      .where(eq(inventoryItems.id, itemId))
      .returning({ id: inventoryItems.id });

    if (!deleted) {
      return NextResponse.json(
        { error: "Item stok tidak ditemukan." },
        { status: 404 },
      );
    }

    revalidatePath("/");
    revalidatePath("/materials");
    revalidatePath("/orders");

    scheduleSheetsSync("inventory-deleted");

    return NextResponse.json({ ok: true, id: deleted.id });
  } catch (err) {
    console.error("DELETE /api/inventory/[id] failed:", err);
    return NextResponse.json(
      { error: "Gagal menghapus item stok." },
      { status: 500 },
    );
  }
}
