export type InventoryBatchSource = "receipt" | "manual" | "backfill";

export type InventoryBatchDTO = {
  id: number;
  inventoryItemId: number;
  receiptId: number | null;
  purchasedDate: string;
  initialQty: number;
  remainingQty: number;
  unitPrice: number;
  totalCost: number;
  source: InventoryBatchSource;
};

export type FifoSlice = {
  batchId: number | null;
  purchasedDate: string | null;
  qtyUsed: number;
  unitPrice: number;
  subtotal: number;
};

export type FifoSimulationResult = {
  totalCogs: number;
  slices: FifoSlice[];
  hasShortfall: boolean;
};

const INDO_SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
] as const;

export function roundFifoQty(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 10000) / 10000;
}

export function getTodayWibDate(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const year = parts.find((p) => p.type === "year")?.value ?? "2026";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

export function formatShortIndoDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return isoDate;
  const monthIdx = Number(match[2]) - 1;
  const dayNum = Number(match[3]);
  const monthLabel = INDO_SHORT_MONTHS[monthIdx];
  if (!monthLabel || !Number.isFinite(dayNum)) return isoDate;
  return `${dayNum} ${monthLabel}`;
}

export function sortBatchesFifo(
  batches: InventoryBatchDTO[],
): InventoryBatchDTO[] {
  return [...batches].sort((a, b) => {
    const dateCmp = a.purchasedDate.localeCompare(b.purchasedDate);
    if (dateCmp !== 0) return dateCmp;
    return a.id - b.id;
  });
}

export function getOldestActiveBatch(
  batches: InventoryBatchDTO[],
): InventoryBatchDTO | null {
  const sorted = sortBatchesFifo(batches);
  for (const batch of sorted) {
    if (batch.remainingQty > 0) {
      return batch;
    }
  }
  return null;
}

export function simulateFifoCost(
  batches: InventoryBatchDTO[],
  qtyUsed: number,
  fallbackUnitPrice: number,
): FifoSimulationResult {
  let remaining = roundFifoQty(qtyUsed);
  if (remaining <= 0) {
    return { totalCogs: 0, slices: [], hasShortfall: false };
  }

  const safeFallbackPrice = Math.max(0, Math.round(fallbackUnitPrice));
  const activeBatches = sortBatchesFifo(batches).filter(
    (b) => b.remainingQty > 0,
  );

  const slices: FifoSlice[] = [];

  for (const batch of activeBatches) {
    if (remaining <= 0) break;
    const available = roundFifoQty(batch.remainingQty);
    if (available <= 0) continue;

    const take = roundFifoQty(Math.min(available, remaining));
    if (take <= 0) continue;

    const unitPrice = Math.max(0, Math.round(batch.unitPrice));
    slices.push({
      batchId: batch.id,
      purchasedDate: batch.purchasedDate,
      qtyUsed: take,
      unitPrice,
      subtotal: Math.round(take * unitPrice),
    });

    remaining = roundFifoQty(remaining - take);
  }

  let hasShortfall = false;
  if (remaining > 0) {
    hasShortfall = true;
    slices.push({
      batchId: null,
      purchasedDate: null,
      qtyUsed: remaining,
      unitPrice: safeFallbackPrice,
      subtotal: Math.round(remaining * safeFallbackPrice),
    });
  }

  const totalCogs = slices.reduce((sum, slice) => sum + slice.subtotal, 0);
  return { totalCogs, slices, hasShortfall };
}
