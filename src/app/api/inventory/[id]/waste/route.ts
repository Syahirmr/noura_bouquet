import { and, asc, eq, gt } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import {
  inventoryBatches,
  inventoryItems,
  materialWasteLogs,
} from "@/db/schema";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth";
import {
  ensureInventoryBatchesBackfilled,
  formatQty,
  recalculateInventoryItemSummary,
  roundQty,
} from "@/lib/inventory";
import { scheduleSheetsSync } from "@/lib/sheets-sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type WasteAllocation = {
  batchId: number;
  qty: number;
  unitCost: number;
};

const createWasteSchema = z.object({
  qty: z
    .number()
    .finite("Jumlah rusak tidak valid.")
    .positive("Jumlah rusak harus lebih dari 0.")
    .max(10_000, "Jumlah rusak maksimal 10.000."),
  notes: z
    .string()
    .trim()
    .max(240, "Catatan maksimal 240 karakter.")
    .nullable()
    .optional(),
});

type RouteContext = {
  params: Promise<{ id: string }>;
};

function parseItemId(rawId: string): number | null {
  if (!/^\d+$/.test(rawId)) return null;
  const parsed = Number(rawId);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

export async function POST(request: NextRequest, context: RouteContext) {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!(await verifySessionToken(token))) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  const { id: rawId } = await context.params;
  const itemId = parseItemId(rawId);
  if (itemId === null) {
    return NextResponse.json(
      { error: "ID bahan tidak valid." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Format permintaan tidak valid." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const parsed = createWasteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Data bahan rusak tidak valid.",
      },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const requestedQty = roundQty(parsed.data.qty);
  const normalizedNotes =
    parsed.data.notes && parsed.data.notes.length > 0
      ? parsed.data.notes
      : null;

  const db = getDb();
  const appliedDeductions: { batchId: number; prevRemaining: number }[] = [];

  try {
    await ensureInventoryBatchesBackfilled();

    const [item] = await db
      .select()
      .from(inventoryItems)
      .where(eq(inventoryItems.id, itemId))
      .limit(1);

    if (!item) {
      return NextResponse.json(
        { error: "Item stok tidak ditemukan." },
        { status: 404, headers: { "Cache-Control": "no-store" } },
      );
    }

    const activeBatches = await db
      .select()
      .from(inventoryBatches)
      .where(
        and(
          eq(inventoryBatches.inventoryItemId, itemId),
          gt(inventoryBatches.remainingQty, 0),
        ),
      )
      .orderBy(asc(inventoryBatches.purchasedDate), asc(inventoryBatches.id));

    const available = roundQty(
      activeBatches.reduce((sum, b) => sum + roundQty(b.remainingQty), 0),
    );

    if (requestedQty > available) {
      return NextResponse.json(
        {
          error: `Jumlah rusak (${formatQty(requestedQty)} ${item.unit}) melebihi sisa stok tersedia (${formatQty(available)} ${item.unit}).`,
        },
        { status: 400, headers: { "Cache-Control": "no-store" } },
      );
    }

    let remainingToTake = requestedQty;
    const allocations: WasteAllocation[] = [];

    for (const batch of activeBatches) {
      if (remainingToTake <= 0) break;
      const batchAvailable = roundQty(batch.remainingQty);
      if (batchAvailable <= 0) continue;

      const taken = roundQty(Math.min(batchAvailable, remainingToTake));
      if (taken <= 0) continue;

      const nextRemaining = roundQty(Math.max(0, batchAvailable - taken));
      await db
        .update(inventoryBatches)
        .set({ remainingQty: nextRemaining })
        .where(eq(inventoryBatches.id, batch.id));

      appliedDeductions.push({
        batchId: batch.id,
        prevRemaining: batchAvailable,
      });

      const unitCost = Math.max(0, Math.round(batch.unitPrice));
      allocations.push({
        batchId: batch.id,
        qty: taken,
        unitCost,
      });

      remainingToTake = roundQty(remainingToTake - taken);
    }

    const fifoCost = Math.round(
      allocations.reduce((sum, a) => sum + a.qty * a.unitCost, 0),
    );

    const [createdLog] = await db
      .insert(materialWasteLogs)
      .values({
        inventoryItemId: item.id,
        itemName: item.name,
        unit: item.unit,
        qty: requestedQty,
        fifoCost,
        allocations: JSON.stringify(allocations),
        notes: normalizedNotes,
      })
      .returning();

    const updatedItem = await recalculateInventoryItemSummary(item.id);

    revalidatePath("/");
    revalidatePath("/materials");
    revalidatePath("/orders");

    scheduleSheetsSync("inventory-waste-logged");

    return NextResponse.json(
      {
        log: createdLog,
        remainingStock:
          updatedItem?.stockQty ?? roundQty(Math.max(0, available - requestedQty)),
      },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    console.error("POST /api/inventory/[id]/waste failed:", err);
    // Clean rollback of any batch deductions if log insertion failed
    for (const ded of appliedDeductions) {
      try {
        await db
          .update(inventoryBatches)
          .set({ remainingQty: ded.prevRemaining })
          .where(eq(inventoryBatches.id, ded.batchId));
      } catch {
        // Ignore rollback errors
      }
    }
    if (appliedDeductions.length > 0) {
      try {
        await recalculateInventoryItemSummary(itemId);
      } catch {
        // Ignore summary recalculation errors
      }
    }
    return NextResponse.json(
      { error: "Gagal mencatat bahan rusak." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
