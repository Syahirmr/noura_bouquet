import { and, asc, desc, eq, gt } from "drizzle-orm";
import { getDb } from "@/db";
import {
  inventoryBatches,
  inventoryCategories,
  inventoryItems,
  receiptItems,
  receipts,
  type InventoryBatch,
  type InventoryCategoryRow,
  type InventoryItem,
} from "@/db/schema";
import {
  getOldestActiveBatch,
  getTodayWibDate,
  type FifoSlice,
  type InventoryBatchDTO,
  type InventoryBatchSource,
} from "./fifo";

export type InventoryCategory =
  | "bunga"
  | "kertas"
  | "pita"
  | "peralatan"
  | "lainnya";

export type InventoryUnit =
  | "pcs"
  | "lembar"
  | "tangkai"
  | "meter"
  | "batang"
  | "roll"
  | "pack";

export const INVENTORY_CATEGORY_LABELS: Record<InventoryCategory, string> = {
  bunga: "Bunga",
  kertas: "Kertas",
  pita: "Pita",
  peralatan: "Peralatan",
  lainnya: "Lainnya",
};

export const INVENTORY_CATEGORY_LIST: InventoryCategory[] = [
  "bunga",
  "kertas",
  "pita",
  "peralatan",
  "lainnya",
];

export const INVENTORY_UNITS: InventoryUnit[] = [
  "pcs",
  "lembar",
  "tangkai",
  "meter",
  "batang",
  "roll",
  "pack",
];

export const INVENTORY_UNIT_SHORT: Record<InventoryUnit, string> = {
  pcs: "pcs",
  lembar: "lbr",
  tangkai: "tgk",
  meter: "m",
  batang: "btg",
  roll: "roll",
  pack: "pack",
};

const qtyFormatter = new Intl.NumberFormat("id-ID", {
  maximumFractionDigits: 2,
});

export function roundQty(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
}

export function formatQty(n: number): string {
  return qtyFormatter.format(roundQty(n));
}

export function inferInventoryCategory(name: string): InventoryCategory {
  const lower = name.toLowerCase();

  if (
    /(pita|ribbon|satin|fishtail|organdi|organza|tali)/.test(lower)
  ) {
    return "pita";
  }

  if (
    /(cellophane|plastik|kertas|tisu|tissue|wrapping|box|kotak|kartu|kraft|craft|sterofoam|styrofoam|busa)/.test(
      lower,
    )
  ) {
    return "kertas";
  }

  if (
    /(lem|gunting|solasi|solatip|tape|lakban|cutter|tang|jarum|peniti)/.test(
      lower,
    )
  ) {
    return "peralatan";
  }

  if (
    /(bunga|mawar|rose|tulip|lily|peony|daisy|pipe|kawat|batang|daun|putik|grass|baby|artificial|dried|preserved|flower)/.test(
      lower,
    )
  ) {
    return "bunga";
  }

  return "lainnya";
}

export function inferInventoryUnit(name: string): InventoryUnit {
  const lower = name.toLowerCase();

  if (/(lem\s*tembak|glue\s*stick|batang\s*lem)/.test(lower)) {
    return "batang";
  }

  if (/(floral\s*tape|solasi|solatip|lakban|roll)/.test(lower)) {
    return "roll";
  }

  if (/(pita|ribbon|satin|fishtail)/.test(lower)) {
    return "meter";
  }

  if (/(cellophane|kertas|tisu|tissue|wrapping)/.test(lower)) {
    return "lembar";
  }

  if (/(mawar|rose|tulip|lily|bunga|tangkai)/.test(lower)) {
    return "tangkai";
  }

  if (/(pack|bungkus)/.test(lower)) {
    return "pack";
  }

  return "pcs";
}

export const DEFAULT_INVENTORY_CATEGORIES: {
  slug: InventoryCategory;
  label: string;
  sortOrder: number;
}[] = [
  { slug: "bunga", label: "Bunga", sortOrder: 1 },
  { slug: "kertas", label: "Kertas", sortOrder: 2 },
  { slug: "pita", label: "Pita", sortOrder: 3 },
  { slug: "peralatan", label: "Peralatan", sortOrder: 4 },
  { slug: "lainnya", label: "Lainnya", sortOrder: 99 },
];

export function slugifyCategory(label: string): string {
  const base = label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32)
    .replace(/-+$/g, "");
  return base;
}

export function formatCategoryFallbackLabel(slug: string): string {
  const builtin =
    INVENTORY_CATEGORY_LABELS[slug as InventoryCategory];
  if (builtin) return builtin;
  return slug
    .split("-")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export async function getOrSeedCategories(): Promise<InventoryCategoryRow[]> {
  const db = getDb();
  const existing = await db
    .select()
    .from(inventoryCategories)
    .orderBy(asc(inventoryCategories.sortOrder), asc(inventoryCategories.id));

  if (existing.length > 0) {
    return existing;
  }

  await db
    .insert(inventoryCategories)
    .values(DEFAULT_INVENTORY_CATEGORIES)
    .onConflictDoNothing({ target: inventoryCategories.slug });

  return db
    .select()
    .from(inventoryCategories)
    .orderBy(asc(inventoryCategories.sortOrder), asc(inventoryCategories.id));
}

export async function syncInventoryFromReceiptsIfEmpty(): Promise<void> {
  const db = getDb();

  const existing = await db
    .select({ id: inventoryItems.id })
    .from(inventoryItems)
    .limit(1);

  if (existing.length > 0) {
    return;
  }

  const materialRows = await db
    .select()
    .from(receiptItems)
    .where(eq(receiptItems.category, "material"))
    .orderBy(asc(receiptItems.id));

  if (materialRows.length === 0) {
    return;
  }

  type Agg = {
    name: string;
    stockQty: number;
    unitPrice: number;
    lastPurchaseTotal: number;
  };

  const byKey = new Map<string, Agg>();

  for (const row of materialRows) {
    const trimmedName = row.name.trim();
    if (!trimmedName) continue;
    const key = trimmedName.toLowerCase();
    const addedQty = row.qty && row.qty > 0 ? row.qty : 1;
    const computedUnitPrice =
      row.unitPrice !== null
        ? row.unitPrice
        : Math.round(row.totalPrice / addedQty);

    const prev = byKey.get(key);
    if (prev) {
      prev.name = trimmedName;
      prev.stockQty = roundQty(prev.stockQty + addedQty);
      prev.unitPrice = computedUnitPrice;
      prev.lastPurchaseTotal = row.totalPrice;
    } else {
      byKey.set(key, {
        name: trimmedName,
        stockQty: roundQty(addedQty),
        unitPrice: computedUnitPrice,
        lastPurchaseTotal: row.totalPrice,
      });
    }
  }

  const valuesToInsert = Array.from(byKey.values()).map((agg) => ({
    name: agg.name,
    category: inferInventoryCategory(agg.name),
    unit: inferInventoryUnit(agg.name),
    stockQty: agg.stockQty,
    minStock: 5,
    unitPrice: agg.unitPrice,
    lastPurchaseTotal: agg.lastPurchaseTotal,
    notes: null,
  }));

  if (valuesToInsert.length > 0) {
    await db.insert(inventoryItems).values(valuesToInsert);
  }
}

export type ReceiptMaterialSyncInput = {
  name: string;
  category: "material" | "fee";
  totalPrice: number;
  qty: number | null;
};

export type ReceiptMaterialSyncMeta = {
  receiptId?: number | null;
  purchaseDate?: string;
};

export type InventoryItemWithBatches = InventoryItem & {
  batches: InventoryBatchDTO[];
  oldestBatchDate: string | null;
};

export function toBatchDTO(row: InventoryBatch): InventoryBatchDTO {
  return {
    id: row.id,
    inventoryItemId: row.inventoryItemId,
    receiptId: row.receiptId,
    purchasedDate: row.purchasedDate,
    initialQty: roundQty(row.initialQty),
    remainingQty: roundQty(row.remainingQty),
    unitPrice: row.unitPrice,
    totalCost: row.totalCost,
    source: row.source,
  };
}

export async function ensureInventoryBatchesBackfilled(): Promise<void> {
  const db = getDb();
  const [allItems, existingBatchRefs] = await Promise.all([
    db.select().from(inventoryItems),
    db
      .select({ inventoryItemId: inventoryBatches.inventoryItemId })
      .from(inventoryBatches),
  ]);

  if (allItems.length === 0) return;

  const hasBatches = new Set<number>(
    existingBatchRefs.map((b) => b.inventoryItemId),
  );
  const missingItems = allItems.filter(
    (item) => !hasBatches.has(item.id) && item.stockQty > 0,
  );

  if (missingItems.length === 0) return;

  const receiptMaterialDates = await db
    .select({
      name: receiptItems.name,
      purchaseDate: receipts.purchaseDate,
      receiptId: receipts.id,
    })
    .from(receiptItems)
    .innerJoin(receipts, eq(receiptItems.receiptId, receipts.id))
    .where(eq(receiptItems.category, "material"))
    .orderBy(asc(receipts.purchaseDate), asc(receipts.id));

  const earliestReceiptByName = new Map<
    string,
    { purchaseDate: string; receiptId: number }
  >();
  for (const row of receiptMaterialDates) {
    const key = row.name.trim().toLowerCase();
    if (key && !earliestReceiptByName.has(key)) {
      earliestReceiptByName.set(key, {
        purchaseDate: row.purchaseDate,
        receiptId: row.receiptId,
      });
    }
  }

  for (const item of missingItems) {
    const match = earliestReceiptByName.get(item.name.trim().toLowerCase());
    const purchasedDate =
      match?.purchaseDate ?? getTodayWibDate(item.createdAt);
    const qty = roundQty(item.stockQty);
    const totalCost =
      item.lastPurchaseTotal > 0
        ? item.lastPurchaseTotal
        : Math.round(qty * item.unitPrice);

    await db.insert(inventoryBatches).values({
      inventoryItemId: item.id,
      receiptId: match?.receiptId ?? null,
      purchasedDate,
      initialQty: qty,
      remainingQty: qty,
      unitPrice: item.unitPrice,
      totalCost,
      source: "backfill",
    });
  }
}

export async function recalculateInventoryItemSummary(
  inventoryItemId: number,
): Promise<InventoryItem | null> {
  const db = getDb();
  const batches = await db
    .select()
    .from(inventoryBatches)
    .where(eq(inventoryBatches.inventoryItemId, inventoryItemId))
    .orderBy(asc(inventoryBatches.purchasedDate), asc(inventoryBatches.id));

  const totalRemaining = roundQty(
    batches.reduce((sum, b) => sum + Math.max(0, b.remainingQty), 0),
  );

  const oldestActive = batches.find((b) => b.remainingQty > 0) ?? null;
  const newestBatch =
    batches.length > 0 ? batches[batches.length - 1] : null;

  const updatePatch: Partial<typeof inventoryItems.$inferInsert> = {
    stockQty: totalRemaining,
    updatedAt: new Date(),
  };

  if (oldestActive) {
    updatePatch.unitPrice = oldestActive.unitPrice;
  } else if (newestBatch) {
    updatePatch.unitPrice = newestBatch.unitPrice;
  }

  const [updated] = await db
    .update(inventoryItems)
    .set(updatePatch)
    .where(eq(inventoryItems.id, inventoryItemId))
    .returning();

  return updated ?? null;
}

export async function addInventoryBatch(input: {
  inventoryItemId: number;
  purchasedDate: string;
  qty: number;
  unitPrice: number;
  totalCost?: number;
  receiptId?: number | null;
  source?: InventoryBatchSource;
}): Promise<{ batch: InventoryBatch; item: InventoryItem | null }> {
  const db = getDb();
  const safeQty = roundQty(Math.max(0, input.qty));
  const safeUnitPrice = Math.max(0, Math.round(input.unitPrice));
  const safeTotalCost =
    input.totalCost !== undefined
      ? Math.max(0, Math.round(input.totalCost))
      : Math.round(safeQty * safeUnitPrice);

  const [batch] = await db
    .insert(inventoryBatches)
    .values({
      inventoryItemId: input.inventoryItemId,
      receiptId: input.receiptId ?? null,
      purchasedDate: input.purchasedDate,
      initialQty: safeQty,
      remainingQty: safeQty,
      unitPrice: safeUnitPrice,
      totalCost: safeTotalCost,
      source: input.source ?? "manual",
    })
    .returning();

  const item = await recalculateInventoryItemSummary(input.inventoryItemId);
  return { batch, item };
}

export async function deductStockFIFO(
  inventoryItemId: number,
  qtyToDeduct: number,
  fallbackUnitPrice: number,
): Promise<{
  slices: FifoSlice[];
  totalCogs: number;
  hasShortfall: boolean;
  item: InventoryItem | null;
}> {
  const db = getDb();
  let remaining = roundQty(qtyToDeduct);
  if (remaining <= 0) {
    return { slices: [], totalCogs: 0, hasShortfall: false, item: null };
  }

  const activeBatches = await db
    .select()
    .from(inventoryBatches)
    .where(
      and(
        eq(inventoryBatches.inventoryItemId, inventoryItemId),
        gt(inventoryBatches.remainingQty, 0),
      ),
    )
    .orderBy(asc(inventoryBatches.purchasedDate), asc(inventoryBatches.id));

  const slices: FifoSlice[] = [];

  for (const batch of activeBatches) {
    if (remaining <= 0) break;
    const available = roundQty(batch.remainingQty);
    if (available <= 0) continue;

    const take = roundQty(Math.min(available, remaining));
    if (take <= 0) continue;

    const nextRemaining = roundQty(Math.max(0, available - take));
    await db
      .update(inventoryBatches)
      .set({ remainingQty: nextRemaining })
      .where(eq(inventoryBatches.id, batch.id));

    const unitPrice = Math.max(0, Math.round(batch.unitPrice));
    slices.push({
      batchId: batch.id,
      purchasedDate: batch.purchasedDate,
      qtyUsed: take,
      unitPrice,
      subtotal: Math.round(take * unitPrice),
    });

    remaining = roundQty(remaining - take);
  }

  let hasShortfall = false;
  if (remaining > 0) {
    hasShortfall = true;
    const safeFallback = Math.max(0, Math.round(fallbackUnitPrice));
    slices.push({
      batchId: null,
      purchasedDate: null,
      qtyUsed: remaining,
      unitPrice: safeFallback,
      subtotal: Math.round(remaining * safeFallback),
    });
  }

  const totalCogs = slices.reduce((sum, slice) => sum + slice.subtotal, 0);
  const item = await recalculateInventoryItemSummary(inventoryItemId);

  return { slices, totalCogs, hasShortfall, item };
}

export async function restoreStockToBatch(
  batchId: number | null,
  inventoryItemId: number,
  qtyToRestore: number,
  fallbackDate: string,
  fallbackUnitPrice: number,
): Promise<InventoryItem | null> {
  const safeQty = roundQty(qtyToRestore);
  if (safeQty <= 0) return null;

  const db = getDb();

  if (batchId !== null) {
    const [targetBatch] = await db
      .select()
      .from(inventoryBatches)
      .where(
        and(
          eq(inventoryBatches.id, batchId),
          eq(inventoryBatches.inventoryItemId, inventoryItemId),
        ),
      )
      .limit(1);

    if (targetBatch) {
      const nextRemaining = roundQty(targetBatch.remainingQty + safeQty);
      const nextInitial = roundQty(
        Math.max(targetBatch.initialQty, nextRemaining),
      );
      await db
        .update(inventoryBatches)
        .set({
          remainingQty: nextRemaining,
          initialQty: nextInitial,
        })
        .where(eq(inventoryBatches.id, targetBatch.id));

      return recalculateInventoryItemSummary(inventoryItemId);
    }
  }

  const [oldestExisting] = await db
    .select()
    .from(inventoryBatches)
    .where(eq(inventoryBatches.inventoryItemId, inventoryItemId))
    .orderBy(asc(inventoryBatches.purchasedDate), asc(inventoryBatches.id))
    .limit(1);

  if (oldestExisting) {
    const nextRemaining = roundQty(oldestExisting.remainingQty + safeQty);
    const nextInitial = roundQty(
      Math.max(oldestExisting.initialQty, nextRemaining),
    );
    await db
      .update(inventoryBatches)
      .set({
        remainingQty: nextRemaining,
        initialQty: nextInitial,
      })
      .where(eq(inventoryBatches.id, oldestExisting.id));
  } else {
    const safePrice = Math.max(0, Math.round(fallbackUnitPrice));
    await db.insert(inventoryBatches).values({
      inventoryItemId,
      receiptId: null,
      purchasedDate: fallbackDate || getTodayWibDate(),
      initialQty: safeQty,
      remainingQty: safeQty,
      unitPrice: safePrice,
      totalCost: Math.round(safeQty * safePrice),
      source: "manual",
    });
  }

  return recalculateInventoryItemSummary(inventoryItemId);
}

export async function getInventoryWithBatches(): Promise<
  InventoryItemWithBatches[]
> {
  await syncInventoryFromReceiptsIfEmpty();
  await ensureInventoryBatchesBackfilled();

  const db = getDb();
  const [items, allBatches] = await Promise.all([
    db
      .select()
      .from(inventoryItems)
      .orderBy(desc(inventoryItems.updatedAt), desc(inventoryItems.id)),
    db
      .select()
      .from(inventoryBatches)
      .orderBy(asc(inventoryBatches.purchasedDate), asc(inventoryBatches.id)),
  ]);

  const batchesByItem = new Map<number, InventoryBatchDTO[]>();
  for (const row of allBatches) {
    const dto = toBatchDTO(row);
    const list = batchesByItem.get(row.inventoryItemId);
    if (list) {
      list.push(dto);
    } else {
      batchesByItem.set(row.inventoryItemId, [dto]);
    }
  }

  return items.map((item) => {
    const batches = batchesByItem.get(item.id) ?? [];
    const oldest = getOldestActiveBatch(batches);
    return {
      ...item,
      batches,
      oldestBatchDate: oldest?.purchasedDate ?? null,
    };
  });
}

export async function getSingleInventoryItemWithBatches(
  inventoryItemId: number,
): Promise<InventoryItemWithBatches | null> {
  const db = getDb();
  const [[item], itemBatches] = await Promise.all([
    db
      .select()
      .from(inventoryItems)
      .where(eq(inventoryItems.id, inventoryItemId))
      .limit(1),
    db
      .select()
      .from(inventoryBatches)
      .where(eq(inventoryBatches.inventoryItemId, inventoryItemId))
      .orderBy(asc(inventoryBatches.purchasedDate), asc(inventoryBatches.id)),
  ]);

  if (!item) return null;

  const batches = itemBatches.map(toBatchDTO);
  const oldest = getOldestActiveBatch(batches);

  return {
    ...item,
    batches,
    oldestBatchDate: oldest?.purchasedDate ?? null,
  };
}

export async function syncPurchasedMaterialsToInventory(
  items: ReceiptMaterialSyncInput[],
  meta?: ReceiptMaterialSyncMeta,
): Promise<void> {
  const materialInputs = items.filter((item) => item.category === "material");
  if (materialInputs.length === 0) return;

  await ensureInventoryBatchesBackfilled();

  const db = getDb();
  const existingRows = await db.select().from(inventoryItems);
  const existingByName = new Map<string, InventoryItem>();
  for (const row of existingRows) {
    existingByName.set(row.name.trim().toLowerCase(), row);
  }

  const now = new Date();
  const purchasedDate = meta?.purchaseDate || getTodayWibDate(now);
  const receiptId = meta?.receiptId ?? null;

  for (const item of materialInputs) {
    const trimmedName = item.name.trim();
    if (!trimmedName) continue;
    const key = trimmedName.toLowerCase();
    const addedQty = item.qty && item.qty > 0 ? item.qty : 1;
    const computedUnitPrice = Math.round(item.totalPrice / addedQty);

    const existing = existingByName.get(key);
    if (existing) {
      await db
        .update(inventoryItems)
        .set({
          lastPurchaseTotal: item.totalPrice,
          updatedAt: now,
        })
        .where(eq(inventoryItems.id, existing.id));

      const { item: refreshed } = await addInventoryBatch({
        inventoryItemId: existing.id,
        purchasedDate,
        qty: addedQty,
        unitPrice: computedUnitPrice,
        totalCost: item.totalPrice,
        receiptId,
        source: "receipt",
      });

      if (refreshed) {
        existingByName.set(key, refreshed);
      }
    } else {
      const [inserted] = await db
        .insert(inventoryItems)
        .values({
          name: trimmedName,
          category: inferInventoryCategory(trimmedName),
          unit: inferInventoryUnit(trimmedName),
          stockQty: roundQty(addedQty),
          minStock: 5,
          unitPrice: computedUnitPrice,
          lastPurchaseTotal: item.totalPrice,
          notes: null,
          updatedAt: now,
        })
        .returning();

      if (inserted) {
        const { item: refreshed } = await addInventoryBatch({
          inventoryItemId: inserted.id,
          purchasedDate,
          qty: addedQty,
          unitPrice: computedUnitPrice,
          totalCost: item.totalPrice,
          receiptId,
          source: "receipt",
        });
        existingByName.set(key, refreshed ?? inserted);
      }
    }
  }
}
