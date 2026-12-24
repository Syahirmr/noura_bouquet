import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { inventoryItems } from "@/db/schema";
import { roundQty } from "@/lib/inventory";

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
      data.minStock !== undefined ||
      data.unitPrice !== undefined ||
      data.lastPurchaseTotal !== undefined ||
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
    const updates: Partial<typeof inventoryItems.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (input.name !== undefined) updates.name = input.name;
    if (input.category !== undefined) updates.category = input.category;
    if (input.unit !== undefined) updates.unit = input.unit;
    if (input.minStock !== undefined) updates.minStock = roundQty(input.minStock);
    if (input.unitPrice !== undefined) updates.unitPrice = input.unitPrice;
    if (input.lastPurchaseTotal !== undefined) {
      updates.lastPurchaseTotal = input.lastPurchaseTotal;
    }
    if (input.notes !== undefined) {
      updates.notes =
        input.notes && input.notes.length > 0 ? input.notes : null;
    }

    if (input.adjustDelta !== undefined) {
      updates.stockQty = Math.max(
        0,
        roundQty(existing.stockQty + input.adjustDelta),
      );
    } else if (input.stockQty !== undefined) {
      updates.stockQty = Math.max(0, roundQty(input.stockQty));
    }

    const [updated] = await db
      .update(inventoryItems)
      .set(updates)
      .where(eq(inventoryItems.id, itemId))
      .returning();

    revalidatePath("/");
    revalidatePath("/materials");
    revalidatePath("/orders");

    return NextResponse.json({ item: updated });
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

    return NextResponse.json({ ok: true, id: deleted.id });
  } catch (err) {
    console.error("DELETE /api/inventory/[id] failed:", err);
    return NextResponse.json(
      { error: "Gagal menghapus item stok." },
      { status: 500 },
    );
  }
}
