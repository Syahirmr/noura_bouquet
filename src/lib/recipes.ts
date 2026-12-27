import { asc, desc, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import {
  bouquetRecipeItems,
  bouquetRecipes,
  inventoryBatches,
  inventoryItems,
  type BouquetRecipe,
  type MiscCostItem,
} from "@/db/schema";
import { simulateFifoCost, type InventoryBatchDTO } from "./fifo";
import {
  ensureInventoryBatchesBackfilled,
  roundQty,
  toBatchDTO,
  type InventoryUnit,
} from "./inventory";

export function normalizeMiscCostForRead(
  items: MiscCostItem[] | null | undefined,
  miscCost: number,
): MiscCostItem[] {
  const validItems: MiscCostItem[] = [];
  if (Array.isArray(items)) {
    for (const item of items) {
      if (
        item &&
        typeof item.label === "string" &&
        item.label.trim().length > 0 &&
        typeof item.amount === "number" &&
        Number.isFinite(item.amount) &&
        item.amount > 0
      ) {
        validItems.push({
          label: item.label.trim().slice(0, 60),
          amount: Math.round(item.amount),
        });
      }
    }
  }

  if (validItems.length === 0 && miscCost > 0) {
    return [{ label: "Biaya Pendukung", amount: Math.round(miscCost) }];
  }

  return validItems;
}

export function resolveMiscCostForWrite(
  miscCostItems: MiscCostItem[] | undefined,
  legacyMiscCost: number | undefined,
): { miscCost: number; miscCostItems: MiscCostItem[] } {
  if (miscCostItems !== undefined) {
    const cleanItems = miscCostItems
      .map((item) => ({
        label: item.label.trim().slice(0, 60),
        amount: Math.max(0, Math.round(item.amount)),
      }))
      .filter((item) => item.label.length > 0 && item.amount > 0);

    const total = cleanItems.reduce((sum, item) => sum + item.amount, 0);
    return {
      miscCost: total,
      miscCostItems: cleanItems,
    };
  }

  const resolvedAmt = Math.max(0, Math.round(legacyMiscCost ?? 0));
  return {
    miscCost: resolvedAmt,
    miscCostItems:
      resolvedAmt > 0
        ? [{ label: "Biaya Pendukung", amount: resolvedAmt }]
        : [],
  };
}

export type RecipeItemWithInventoryDTO = {
  id: number;
  inventoryItemId: number;
  qtyUsed: number;
  name: string;
  unit: InventoryUnit;
  unitPrice: number;
  stockQty: number;
  wastePercent: number;
};

export type RecipeWithLiveCogsDTO = {
  id: number;
  name: string;
  defaultSellingPrice: number;
  miscCost: number;
  miscCostItems: MiscCostItem[];
  laborMinutes: number;
  overheadPercent: number;
  targetMarginPercent: number;
  notes: string | null;
  estimatedCogs: number;
  items: RecipeItemWithInventoryDTO[];
};

export async function getRecipesWithLiveCogs(): Promise<
  RecipeWithLiveCogsDTO[]
> {
  await ensureInventoryBatchesBackfilled();

  const db = getDb();

  const [recipes, joinedItems, allBatches] = await Promise.all([
    db
      .select()
      .from(bouquetRecipes)
      .orderBy(desc(bouquetRecipes.updatedAt), desc(bouquetRecipes.id)),
    db
      .select({
        id: bouquetRecipeItems.id,
        recipeId: bouquetRecipeItems.recipeId,
        inventoryItemId: bouquetRecipeItems.inventoryItemId,
        qtyUsed: bouquetRecipeItems.qtyUsed,
        name: inventoryItems.name,
        unit: inventoryItems.unit,
        unitPrice: inventoryItems.unitPrice,
        stockQty: inventoryItems.stockQty,
        wastePercent: inventoryItems.wastePercent,
      })
      .from(bouquetRecipeItems)
      .innerJoin(
        inventoryItems,
        eq(bouquetRecipeItems.inventoryItemId, inventoryItems.id),
      )
      .orderBy(asc(bouquetRecipeItems.id)),
    db
      .select()
      .from(inventoryBatches)
      .orderBy(asc(inventoryBatches.purchasedDate), asc(inventoryBatches.id)),
  ]);

  const batchesByItem = new Map<number, InventoryBatchDTO[]>();
  for (const b of allBatches) {
    const dto = toBatchDTO(b);
    const list = batchesByItem.get(b.inventoryItemId);
    if (list) {
      list.push(dto);
    } else {
      batchesByItem.set(b.inventoryItemId, [dto]);
    }
  }

  const itemsByRecipe = new Map<number, RecipeItemWithInventoryDTO[]>();
  for (const row of joinedItems) {
    const dto: RecipeItemWithInventoryDTO = {
      id: row.id,
      inventoryItemId: row.inventoryItemId,
      qtyUsed: roundQty(row.qtyUsed),
      name: row.name,
      unit: row.unit,
      unitPrice: row.unitPrice,
      stockQty: roundQty(row.stockQty),
      wastePercent: row.wastePercent ?? 0,
    };
    const existing = itemsByRecipe.get(row.recipeId);
    if (existing) {
      existing.push(dto);
    } else {
      itemsByRecipe.set(row.recipeId, [dto]);
    }
  }

  return recipes.map((recipe) => {
    const items = itemsByRecipe.get(recipe.id) ?? [];
    const materialsCogs = items.reduce((sum, item) => {
      const itemBatches = batchesByItem.get(item.inventoryItemId) ?? [];
      const sim = simulateFifoCost(itemBatches, item.qtyUsed, item.unitPrice);
      return sum + sim.totalCogs;
    }, 0);
    const resolvedMiscItems = normalizeMiscCostForRead(
      recipe.miscCostItems,
      recipe.miscCost,
    );
    return {
      id: recipe.id,
      name: recipe.name,
      defaultSellingPrice: recipe.defaultSellingPrice,
      miscCost: recipe.miscCost,
      miscCostItems: resolvedMiscItems,
      laborMinutes: recipe.laborMinutes ?? 0,
      overheadPercent: recipe.overheadPercent ?? 0,
      targetMarginPercent: recipe.targetMarginPercent ?? 50,
      notes: recipe.notes,
      estimatedCogs: materialsCogs + recipe.miscCost,
      items,
    };
  });
}

export async function getSingleRecipeWithLiveCogs(
  recipeId: number,
): Promise<RecipeWithLiveCogsDTO | null> {
  const all = await getRecipesWithLiveCogs();
  return all.find((r) => r.id === recipeId) ?? null;
}

export type UpsertRecipeInput = {
  name: string;
  defaultSellingPrice: number;
  miscCost?: number;
  miscCostItems?: MiscCostItem[];
  laborMinutes?: number;
  overheadPercent?: number;
  targetMarginPercent?: number;
  notes?: string | null;
  items: { inventoryItemId: number; qtyUsed: number }[];
};

export async function upsertBouquetRecipe(
  input: UpsertRecipeInput,
): Promise<BouquetRecipe> {
  const db = getDb();
  const trimmedName = input.name.trim();
  const normalizedNotes =
    input.notes && input.notes.trim().length > 0 ? input.notes.trim() : null;
  const { miscCost: resolvedMiscCost, miscCostItems: resolvedMiscItems } =
    resolveMiscCostForWrite(input.miscCostItems, input.miscCost);

  // Merge duplicate inventoryItemId entries safely
  const mergedItems = new Map<number, number>();
  for (const item of input.items) {
    const prev = mergedItems.get(item.inventoryItemId) ?? 0;
    mergedItems.set(item.inventoryItemId, roundQty(prev + item.qtyUsed));
  }
  const cleanItems = Array.from(mergedItems.entries())
    .filter(([, qty]) => qty > 0)
    .map(([inventoryItemId, qtyUsed]) => ({ inventoryItemId, qtyUsed }));

  const now = new Date();
  const [existing] = await db
    .select()
    .from(bouquetRecipes)
    .where(sql`lower(${bouquetRecipes.name}) = ${trimmedName.toLowerCase()}`)
    .limit(1);

  if (existing) {
    const [updated] = await db
      .update(bouquetRecipes)
      .set({
        name: trimmedName,
        defaultSellingPrice: input.defaultSellingPrice,
        miscCost: resolvedMiscCost,
        miscCostItems: resolvedMiscItems,
        laborMinutes: input.laborMinutes ?? existing.laborMinutes,
        overheadPercent: input.overheadPercent ?? existing.overheadPercent,
        targetMarginPercent:
          input.targetMarginPercent ?? existing.targetMarginPercent,
        notes: normalizedNotes,
        updatedAt: now,
      })
      .where(eq(bouquetRecipes.id, existing.id))
      .returning();

    await db
      .delete(bouquetRecipeItems)
      .where(eq(bouquetRecipeItems.recipeId, existing.id));

    if (cleanItems.length > 0) {
      await db.insert(bouquetRecipeItems).values(
        cleanItems.map((it) => ({
          recipeId: existing.id,
          inventoryItemId: it.inventoryItemId,
          qtyUsed: it.qtyUsed,
        })),
      );
    }

    return updated;
  }

  let createdId: number | null = null;
  try {
    const [created] = await db
      .insert(bouquetRecipes)
      .values({
        name: trimmedName,
        defaultSellingPrice: input.defaultSellingPrice,
        miscCost: resolvedMiscCost,
        miscCostItems: resolvedMiscItems,
        laborMinutes: input.laborMinutes ?? 0,
        overheadPercent: input.overheadPercent ?? 0,
        targetMarginPercent: input.targetMarginPercent ?? 50,
        notes: normalizedNotes,
        updatedAt: now,
      })
      .returning();

    createdId = created.id;

    if (cleanItems.length > 0) {
      await db.insert(bouquetRecipeItems).values(
        cleanItems.map((it) => ({
          recipeId: created.id,
          inventoryItemId: it.inventoryItemId,
          qtyUsed: it.qtyUsed,
        })),
      );
    }

    return created;
  } catch (err) {
    if (createdId !== null) {
      try {
        await db
          .delete(bouquetRecipes)
          .where(eq(bouquetRecipes.id, createdId));
      } catch {
        // Ignore cleanup failure
      }
    }
    throw err;
  }
}
