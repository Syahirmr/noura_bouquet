import { and, eq, ne, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { bouquetRecipeItems, bouquetRecipes } from "@/db/schema";
import { roundQty } from "@/lib/inventory";
import {
  getSingleRecipeWithLiveCogs,
  resolveMiscCostForWrite,
} from "@/lib/recipes";

const recipeItemSchema = z.object({
  inventoryItemId: z
    .number()
    .int("ID bahan tidak valid.")
    .min(1, "ID bahan tidak valid."),
  qtyUsed: z
    .number()
    .finite("Jumlah pakai tidak valid.")
    .gt(0, "Jumlah pakai harus lebih dari 0.")
    .max(100_000, "Jumlah pakai terlalu besar."),
});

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

const patchRecipeSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Nama resep buket wajib diisi.")
      .max(80, "Nama resep maksimal 80 karakter.")
      .optional(),
    defaultSellingPrice: z
      .number()
      .int("Harga jual default harus bilangan bulat.")
      .min(0, "Harga jual tidak boleh negatif.")
      .max(500_000_000)
      .optional(),
    miscCost: z
      .number()
      .int("Biaya pendukung harus bilangan bulat.")
      .min(0, "Biaya pendukung tidak boleh negatif.")
      .max(500_000_000)
      .optional(),
    miscCostItems: z
      .array(miscCostItemSchema)
      .max(20, "Maksimal 20 item biaya pendukung.")
      .optional(),
    laborMinutes: z
      .number()
      .int("Durasi merangkai harus bilangan bulat (menit).")
      .min(0, "Durasi merangkai minimal 0 menit.")
      .max(600, "Durasi merangkai maksimal 600 menit.")
      .optional(),
    overheadPercent: z
      .number()
      .int("Persentase overhead harus bilangan bulat.")
      .min(0, "Overhead minimal 0%.")
      .max(100, "Overhead maksimal 100%.")
      .optional(),
    targetMarginPercent: z
      .number()
      .int("Target margin harus bilangan bulat.")
      .min(5, "Target margin minimal 5%.")
      .max(85, "Target margin maksimal 85%.")
      .optional(),
    notes: z
      .string()
      .trim()
      .max(200, "Catatan maksimal 200 karakter.")
      .nullable()
      .optional(),
    items: z
      .array(recipeItemSchema)
      .min(1, "Resep minimal memiliki 1 bahan.")
      .max(50, "Maksimal 50 bahan per resep.")
      .optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.defaultSellingPrice !== undefined ||
      data.miscCost !== undefined ||
      data.miscCostItems !== undefined ||
      data.laborMinutes !== undefined ||
      data.overheadPercent !== undefined ||
      data.targetMarginPercent !== undefined ||
      data.notes !== undefined ||
      data.items !== undefined,
    { message: "Tidak ada perubahan resep yang dikirim." },
  );

type RouteContext = {
  params: Promise<{ id: string }>;
};

function parseRecipeId(rawId: string): number | null {
  if (!/^\d+$/.test(rawId)) return null;
  const parsed = Number(rawId);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const { id: rawId } = await context.params;
  const recipeId = parseRecipeId(rawId);
  if (recipeId === null) {
    return NextResponse.json(
      { error: "ID resep tidak valid." },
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

  const parsed = patchRecipeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Data perubahan resep tidak valid.",
      },
      { status: 400 },
    );
  }

  const input = parsed.data;

  try {
    const db = getDb();
    const [existing] = await db
      .select()
      .from(bouquetRecipes)
      .where(eq(bouquetRecipes.id, recipeId))
      .limit(1);

    if (!existing) {
      return NextResponse.json(
        { error: "Resep buket tidak ditemukan." },
        { status: 404 },
      );
    }

    if (input.name !== undefined) {
      const normalizedName = input.name.trim().toLowerCase();
      const [conflict] = await db
        .select({ id: bouquetRecipes.id })
        .from(bouquetRecipes)
        .where(
          and(
            sql`lower(${bouquetRecipes.name}) = ${normalizedName}`,
            ne(bouquetRecipes.id, recipeId),
          ),
        )
        .limit(1);

      if (conflict) {
        return NextResponse.json(
          { error: "Nama resep buket sudah digunakan resep lain." },
          { status: 409 },
        );
      }
    }

    const updates: Partial<typeof bouquetRecipes.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (input.name !== undefined) {
      updates.name = input.name.trim();
    }
    if (input.defaultSellingPrice !== undefined) {
      updates.defaultSellingPrice = input.defaultSellingPrice;
    }
    if (input.miscCostItems !== undefined || input.miscCost !== undefined) {
      const resolved = resolveMiscCostForWrite(
        input.miscCostItems,
        input.miscCost,
      );
      updates.miscCost = resolved.miscCost;
      updates.miscCostItems = resolved.miscCostItems;
    }
    if (input.laborMinutes !== undefined) {
      updates.laborMinutes = input.laborMinutes;
    }
    if (input.overheadPercent !== undefined) {
      updates.overheadPercent = input.overheadPercent;
    }
    if (input.targetMarginPercent !== undefined) {
      updates.targetMarginPercent = input.targetMarginPercent;
    }
    if (input.notes !== undefined) {
      updates.notes =
        input.notes && input.notes.trim().length > 0
          ? input.notes.trim()
          : null;
    }

    await db
      .update(bouquetRecipes)
      .set(updates)
      .where(eq(bouquetRecipes.id, recipeId));

    // Only replace recipe ingredients when caller explicitly passes `items`
    if (input.items !== undefined) {
      const mergedItems = new Map<number, number>();
      for (const item of input.items) {
        const prev = mergedItems.get(item.inventoryItemId) ?? 0;
        mergedItems.set(item.inventoryItemId, roundQty(prev + item.qtyUsed));
      }
      const cleanItems = Array.from(mergedItems.entries())
        .filter(([, qty]) => qty > 0)
        .map(([inventoryItemId, qtyUsed]) => ({ inventoryItemId, qtyUsed }));

      await db
        .delete(bouquetRecipeItems)
        .where(eq(bouquetRecipeItems.recipeId, recipeId));

      if (cleanItems.length > 0) {
        await db.insert(bouquetRecipeItems).values(
          cleanItems.map((it) => ({
            recipeId,
            inventoryItemId: it.inventoryItemId,
            qtyUsed: it.qtyUsed,
          })),
        );
      }
    }

    const recipe = await getSingleRecipeWithLiveCogs(recipeId);

    revalidatePath("/orders");
    return NextResponse.json({ recipe });
  } catch (err) {
    console.error("PATCH /api/recipes/[id] failed:", err);
    return NextResponse.json(
      { error: "Gagal memperbarui resep buket." },
      { status: 500 },
    );
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  const { id: rawId } = await context.params;
  const recipeId = parseRecipeId(rawId);
  if (recipeId === null) {
    return NextResponse.json(
      { error: "ID resep tidak valid." },
      { status: 400 },
    );
  }

  try {
    const db = getDb();
    const [deleted] = await db
      .delete(bouquetRecipes)
      .where(eq(bouquetRecipes.id, recipeId))
      .returning({ id: bouquetRecipes.id });

    if (!deleted) {
      return NextResponse.json(
        { error: "Resep buket tidak ditemukan." },
        { status: 404 },
      );
    }

    revalidatePath("/orders");
    return NextResponse.json({ ok: true, id: deleted.id });
  } catch (err) {
    console.error("DELETE /api/recipes/[id] failed:", err);
    return NextResponse.json(
      { error: "Gagal menghapus resep buket." },
      { status: 500 },
    );
  }
}
