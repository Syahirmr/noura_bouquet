import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { inventoryCategories, inventoryItems } from "@/db/schema";

const patchCategorySchema = z.object({
  label: z
    .string()
    .trim()
    .min(1, "Nama kategori wajib diisi.")
    .max(32, "Nama kategori maksimal 32 karakter."),
});

type RouteContext = {
  params: Promise<{ id: string }>;
};

function parseCategoryId(rawId: string): number | null {
  if (!/^\d+$/.test(rawId)) return null;
  const parsed = Number(rawId);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const { id: rawId } = await context.params;
  const categoryId = parseCategoryId(rawId);
  if (categoryId === null) {
    return NextResponse.json(
      { error: "ID kategori tidak valid." },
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

  const parsed = patchCategorySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Nama kategori tidak valid.",
      },
      { status: 400 },
    );
  }

  try {
    const db = getDb();
    const [updated] = await db
      .update(inventoryCategories)
      .set({ label: parsed.data.label })
      .where(eq(inventoryCategories.id, categoryId))
      .returning();

    if (!updated) {
      return NextResponse.json(
        { error: "Kategori tidak ditemukan." },
        { status: 404 },
      );
    }

    revalidatePath("/");
    revalidatePath("/materials");
    revalidatePath("/orders");

    return NextResponse.json({ category: updated });
  } catch (err) {
    console.error("PATCH /api/inventory/categories/[id] failed:", err);
    return NextResponse.json(
      { error: "Gagal mengubah nama kategori." },
      { status: 500 },
    );
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  const { id: rawId } = await context.params;
  const categoryId = parseCategoryId(rawId);
  if (categoryId === null) {
    return NextResponse.json(
      { error: "ID kategori tidak valid." },
      { status: 400 },
    );
  }

  try {
    const db = getDb();
    const [target] = await db
      .select()
      .from(inventoryCategories)
      .where(eq(inventoryCategories.id, categoryId))
      .limit(1);

    if (!target) {
      return NextResponse.json(
        { error: "Kategori tidak ditemukan." },
        { status: 404 },
      );
    }

    if (target.slug === "lainnya") {
      return NextResponse.json(
        { error: "Kategori bawaan 'Lainnya' tidak dapat dihapus." },
        { status: 400 },
      );
    }

    // Stateless neon-http sequential reassignment before deletion
    await db
      .update(inventoryItems)
      .set({ category: "lainnya", updatedAt: new Date() })
      .where(eq(inventoryItems.category, target.slug));

    await db
      .delete(inventoryCategories)
      .where(eq(inventoryCategories.id, categoryId));

    revalidatePath("/");
    revalidatePath("/materials");
    revalidatePath("/orders");

    return NextResponse.json({ ok: true, id: categoryId });
  } catch (err) {
    console.error("DELETE /api/inventory/categories/[id] failed:", err);
    return NextResponse.json(
      { error: "Gagal menghapus kategori." },
      { status: 500 },
    );
  }
}
