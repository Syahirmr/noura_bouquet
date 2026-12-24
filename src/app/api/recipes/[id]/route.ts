import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { bouquetRecipes } from "@/db/schema";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function DELETE(_request: NextRequest, context: RouteContext) {
  const { id: rawId } = await context.params;
  if (!/^\d+$/.test(rawId)) {
    return NextResponse.json(
      { error: "ID resep tidak valid." },
      { status: 400 },
    );
  }

  const recipeId = Number(rawId);
  if (!Number.isSafeInteger(recipeId) || recipeId <= 0) {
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
