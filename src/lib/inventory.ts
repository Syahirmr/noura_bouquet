import { asc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import {
  inventoryCategories,
  inventoryItems,
  receiptItems,
  type InventoryCategoryRow,
  type InventoryItem,
} from "@/db/schema";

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

export async function syncPurchasedMaterialsToInventory(
  items: ReceiptMaterialSyncInput[],
): Promise<void> {
  const materialInputs = items.filter((item) => item.category === "material");
  if (materialInputs.length === 0) return;

  const db = getDb();
  const existingRows = await db.select().from(inventoryItems);
  const existingByName = new Map<string, InventoryItem>();
  for (const row of existingRows) {
    existingByName.set(row.name.trim().toLowerCase(), row);
  }

  const now = new Date();

  for (const item of materialInputs) {
    const trimmedName = item.name.trim();
    if (!trimmedName) continue;
    const key = trimmedName.toLowerCase();
    const addedQty = item.qty && item.qty > 0 ? item.qty : 1;
    const computedUnitPrice = Math.round(item.totalPrice / addedQty);

    const existing = existingByName.get(key);
    if (existing) {
      const nextStock = roundQty(existing.stockQty + addedQty);
      const [updated] = await db
        .update(inventoryItems)
        .set({
          stockQty: nextStock,
          unitPrice: computedUnitPrice,
          lastPurchaseTotal: item.totalPrice,
          updatedAt: now,
        })
        .where(eq(inventoryItems.id, existing.id))
        .returning();

      if (updated) {
        existingByName.set(key, updated);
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
        existingByName.set(key, inserted);
      }
    }
  }
}
