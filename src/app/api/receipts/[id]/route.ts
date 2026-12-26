import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { inventoryBatches, receipts } from "@/db/schema";
import { recalculateInventoryItemSummary } from "@/lib/inventory";
import { scheduleSheetsSync } from "@/lib/sheets-sync";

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

    // Find linked FIFO batches before deleting the receipt
    const linkedBatches = await db
      .select()
      .from(inventoryBatches)
      .where(eq(inventoryBatches.receiptId, receiptId));

    const affectedItemIds = new Set<number>();

    // Delete only completely untouched batches; keep partially/fully consumed batches for order history
    for (const batch of linkedBatches) {
      if (Math.abs(batch.remainingQty - batch.initialQty) < 0.001) {
        await db
          .delete(inventoryBatches)
          .where(eq(inventoryBatches.id, batch.id));
        affectedItemIds.add(batch.inventoryItemId);
      }
    }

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

    // Recalculate materialized stock summaries for every affected inventory item
    for (const itemId of affectedItemIds) {
      await recalculateInventoryItemSummary(itemId);
    }

    revalidatePath("/");
    revalidatePath("/expenses");
    revalidatePath("/materials");
    revalidatePath("/orders");

    scheduleSheetsSync("receipt_deleted");

    return NextResponse.json({ ok: true, id: deleted.id });
  } catch (err) {
    console.error("DELETE /api/receipts/[id] failed:", err);
    return NextResponse.json(
      { error: "Gagal menghapus struk belanja." },
      { status: 500 },
    );
  }
}
