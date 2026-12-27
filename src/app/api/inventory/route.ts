import { eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { inventoryItems } from "@/db/schema";
import { getTodayWibDate } from "@/lib/fifo";
import {
  addInventoryBatch,
  ensureInventoryBatchesBackfilled,
  getInventoryWithBatches,
  getSingleInventoryItemWithBatches,
  roundQty,
} from "@/lib/inventory";
import { scheduleSheetsSync } from "@/lib/sheets-sync";

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const createInventorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Nama bahan wajib diisi.")
    .max(100, "Nama bahan maksimal 100 karakter."),
  category: z
    .string()
    .trim()
    .min(1, "Kategori wajib dipilih.")
    .max(40, "Slug kategori maksimal 40 karakter.")
    .regex(/^[a-z0-9-]+$/, "Format kategori tidak valid.")
    .default("lainnya"),
  unit: z
    .enum(["pcs", "lembar", "tangkai", "meter", "batang", "roll", "pack"])
    .default("pcs"),
  stockQty: z
    .number()
    .finite("Jumlah stok tidak valid.")
    .min(0, "Jumlah stok tidak boleh negatif.")
    .max(1_000_000, "Jumlah stok terlalu besar."),
  minStock: z
    .number()
    .finite("Batas menipis tidak valid.")
    .min(0, "Batas menipis tidak boleh negatif.")
    .max(1_000_000, "Batas menipis terlalu besar.")
    .default(5),
  lastPurchaseTotal: z
    .number()
    .int("Harga total harus bilangan bulat.")
    .min(0, "Harga total tidak boleh negatif.")
    .max(500_000_000, "Harga total terlalu besar.")
    .default(0),
  unitPrice: z
    .number()
    .int("Harga satuan harus bilangan bulat.")
    .min(0, "Harga satuan tidak boleh negatif.")
    .max(500_000_000, "Harga satuan terlalu besar.")
    .optional(),
  purchasedDate: z
    .string()
    .regex(ISO_DATE_REGEX, "Format tanggal beli harus YYYY-MM-DD.")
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
});

export async function GET() {
  try {
    const items = await getInventoryWithBatches();
    return NextResponse.json({ items });
  } catch (err) {
    console.error("GET /api/inventory failed:", err);
    return NextResponse.json(
      { error: "Gagal memuat daftar stok bahan." },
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

  const parsed = createInventorySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Data stok bahan tidak valid.",
      },
      { status: 400 },
    );
  }

  const input = parsed.data;
  const stockQty = roundQty(input.stockQty);
  const minStock = roundQty(input.minStock);
  const computedUnitPrice =
    input.unitPrice !== undefined
      ? input.unitPrice
      : stockQty > 0
        ? Math.round(input.lastPurchaseTotal / stockQty)
        : 0;
  const purchasedDate = input.purchasedDate || getTodayWibDate();
  const normalizedName = input.name.trim().toLowerCase();

  try {
    const db = getDb();

    // Auto-merge restock into existing item (case-insensitive trimmed name)
    const [existing] = await db
      .select()
      .from(inventoryItems)
      .where(sql`lower(btrim(${inventoryItems.name})) = ${normalizedName}`)
      .limit(1);

    if (existing) {
      await ensureInventoryBatchesBackfilled();

      await db
        .update(inventoryItems)
        .set({
          lastPurchaseTotal: input.lastPurchaseTotal,
          ...(input.wastePercent !== undefined
            ? { wastePercent: input.wastePercent }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(inventoryItems.id, existing.id));

      if (stockQty > 0) {
        await addInventoryBatch({
          inventoryItemId: existing.id,
          purchasedDate,
          qty: stockQty,
          unitPrice: computedUnitPrice,
          totalCost: input.lastPurchaseTotal,
          source: "manual",
        });
      }

      const enriched = await getSingleInventoryItemWithBatches(existing.id);

      revalidatePath("/");
      revalidatePath("/materials");
      revalidatePath("/orders");

      scheduleSheetsSync("inventory-created");

      return NextResponse.json(
        { item: enriched ?? existing, mergedIntoExisting: true },
        { status: 200 },
      );
    }

    const [created] = await db
      .insert(inventoryItems)
      .values({
        name: input.name,
        category: input.category,
        unit: input.unit,
        stockQty,
        minStock,
        unitPrice: computedUnitPrice,
        lastPurchaseTotal: input.lastPurchaseTotal,
        wastePercent: input.wastePercent ?? 0,
        notes: input.notes && input.notes.length > 0 ? input.notes : null,
        updatedAt: new Date(),
      })
      .returning();

    if (stockQty > 0) {
      await addInventoryBatch({
        inventoryItemId: created.id,
        purchasedDate,
        qty: stockQty,
        unitPrice: computedUnitPrice,
        totalCost: input.lastPurchaseTotal,
        source: "manual",
      });
    }

    const enriched = await getSingleInventoryItemWithBatches(created.id);

    revalidatePath("/");
    revalidatePath("/materials");
    revalidatePath("/orders");

    scheduleSheetsSync("inventory-created");

    return NextResponse.json(
      { item: enriched ?? created, mergedIntoExisting: false },
      { status: 201 },
    );
  } catch (err) {
    console.error("POST /api/inventory failed:", err);
    return NextResponse.json(
      { error: "Gagal menyimpan stok bahan." },
      { status: 500 },
    );
  }
}
