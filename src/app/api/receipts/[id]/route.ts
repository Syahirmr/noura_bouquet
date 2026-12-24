import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { receipts } from "@/db/schema";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function DELETE(_request: NextRequest, context: RouteContext) {
  const { id: rawId } = await context.params;
  if (!/^\d+$/.test(rawId)) {
    return NextResponse.json(
      { error: "ID struk tidak valid." },
      { status: 400 },
    );
  }

  const receiptId = Number(rawId);
  if (!Number.isSafeInteger(receiptId) || receiptId <= 0) {
    return NextResponse.json(
      { error: "ID struk tidak valid." },
      { status: 400 },
    );
  }

  try {
    const db = getDb();
    const [deleted] = await db
      .delete(receipts)
      .where(eq(receipts.id, receiptId))
      .returning({ id: receipts.id });

    if (!deleted) {
      return NextResponse.json(
        { error: "Struk belanja tidak ditemukan." },
        { status: 404 },
      );
    }

    revalidatePath("/");
    revalidatePath("/expenses");
    revalidatePath("/materials");

    return NextResponse.json({ ok: true, id: deleted.id });
  } catch (err) {
    console.error("DELETE /api/receipts/[id] failed:", err);
    return NextResponse.json(
      { error: "Gagal menghapus struk belanja." },
      { status: 500 },
    );
  }
}
