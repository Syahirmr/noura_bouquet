import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { inventoryBatches, materialWasteLogs } from "@/db/schema";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth";
import { recalculateInventoryItemSummary, roundQty } from "@/lib/inventory";
import { scheduleSheetsSync } from "@/lib/sheets-sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type WasteAllocation = {
  batchId: number;
  qty: number;
  unitCost: number;
};

type RouteContext = {
  params: Promise<{ id: string }>;
};

function parseLogId(rawId: string): number | null {
  if (!/^\d+$/.test(rawId)) return null;
  const parsed = Number(rawId);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

function parseAllocations(raw: string | null): WasteAllocation[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid: WasteAllocation[] = [];
    for (const entry of parsed) {
      if (
        entry &&
        typeof entry === "object" &&
        typeof (entry as Record<string, unknown>).batchId === "number" &&
        typeof (entry as Record<string, unknown>).qty === "number" &&
        typeof (entry as Record<string, unknown>).unitCost === "number"
      ) {
        const batchId = Math.floor((entry as WasteAllocation).batchId);
        const qty = roundQty((entry as WasteAllocation).qty);
        const unitCost = Math.max(0, Math.round((entry as WasteAllocation).unitCost));
        if (batchId > 0 && qty > 0) {
          valid.push({ batchId, qty, unitCost });
        }
      }
    }
    return valid;
  } catch {
    return [];
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!(await verifySessionToken(token))) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  const { id: rawId } = await context.params;
  const logId = parseLogId(rawId);
  if (logId === null) {
    return NextResponse.json(
      { error: "ID catatan bahan rusak tidak valid." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const db = getDb();
    const [existingLog] = await db
      .select()
      .from(materialWasteLogs)
      .where(eq(materialWasteLogs.id, logId))
      .limit(1);

    if (!existingLog) {
      return NextResponse.json(
        { error: "Catatan bahan rusak tidak ditemukan." },
        { status: 404, headers: { "Cache-Control": "no-store" } },
      );
    }

    const allocations = parseAllocations(existingLog.allocations);
    let restoredQty = 0;
    const touchedItemIds = new Set<number>();

    for (const alloc of allocations) {
      const [batch] = await db
        .select()
        .from(inventoryBatches)
        .where(eq(inventoryBatches.id, alloc.batchId))
        .limit(1);

      if (!batch) continue;

      const nextRemaining = roundQty(batch.remainingQty + alloc.qty);
      const nextInitial = roundQty(Math.max(batch.initialQty, nextRemaining));

      await db
        .update(inventoryBatches)
        .set({
          remainingQty: nextRemaining,
          initialQty: nextInitial,
        })
        .where(eq(inventoryBatches.id, batch.id));

      restoredQty = roundQty(restoredQty + alloc.qty);
      touchedItemIds.add(batch.inventoryItemId);
    }

    if (existingLog.inventoryItemId !== null) {
      touchedItemIds.add(existingLog.inventoryItemId);
    }

    for (const itemId of touchedItemIds) {
      await recalculateInventoryItemSummary(itemId);
    }

    await db
      .delete(materialWasteLogs)
      .where(eq(materialWasteLogs.id, logId));

    revalidatePath("/");
    revalidatePath("/materials");
    revalidatePath("/orders");

    scheduleSheetsSync("inventory-waste-undone");

    return NextResponse.json(
      {
        ok: true,
        restoredQty,
        restoredCost: existingLog.fifoCost,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    console.error("DELETE /api/inventory/waste/[id] failed:", err);
    return NextResponse.json(
      { error: "Gagal membatalkan catatan bahan rusak." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
