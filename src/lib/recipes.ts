import { asc, desc, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import {
  bouquetRecipeItems,
  bouquetRecipes,
  inventoryItems,
  type BouquetRecipe,
} from "@/db/schema";
import { roundQty, type InventoryUnit } from "./inventory";

export type RecipeItemWithInventoryDTO = {
  id: number;
  inventoryItemId: number;
  qtyUsed: number;
  name: string;
  unit: InventoryUnit;
  unitPrice: number;
  stockQty: number;
};

export type RecipeWithLiveCogsDTO = {
  id: number;
  name: string;
  defaultSellingPrice: number;
  miscCost: number;
  notes: string | null;
  estimatedCogs: number;
  items: RecipeItemWithInventoryDTO[];
};

export async function getRecipesWithLiveCogs(): Promise<
  RecipeWithLiveCogsDTO[]
> {
  const db = getDb();

  const [recipes, joinedItems] = await Promise.all([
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
      })
      .from(bouquetRecipeItems)
      .innerJoin(
        inventoryItems,
        eq(bouquetRecipeItems.inventoryItemId, inventoryItems.id),
      )
      .orderBy(asc(bouquetRecipeItems.id)),
  ]);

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
    const materialsCogs = items.reduce(
      (sum, item) => sum + Math.round(item.qtyUsed * item.unitPrice),
      0,
    );
    return {
      id: recipe.id,
      name: recipe.name,
      defaultSellingPrice: recipe.defaultSellingPrice,
      miscCost: recipe.miscCost,
      notes: recipe.notes,
      estimatedCogs: materialsCogs + recipe.miscCost,
      items,
    };
  });
}

export type UpsertRecipeInput = {
  name: string;
  defaultSellingPrice: number;
  miscCost: number;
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
        miscCost: input.miscCost,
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
        miscCost: input.miscCost,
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
