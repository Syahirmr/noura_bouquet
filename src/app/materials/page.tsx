import { desc } from "drizzle-orm";
import { AppShell } from "@/components/AppShell";
import { LogoutButton } from "@/components/LogoutButton";
import {
  MaterialsClient,
  type InventoryCategoryDTO,
  type InventoryItemDTO,
} from "@/components/MaterialsClient";
import { getDb } from "@/db";
import { inventoryItems } from "@/db/schema";
import {
  getOrSeedCategories,
  syncInventoryFromReceiptsIfEmpty,
} from "@/lib/inventory";

export const dynamic = "force-dynamic";

export default async function MaterialsPage() {
  await syncInventoryFromReceiptsIfEmpty();

  const db = getDb();
  const [categoryRows, itemRows] = await Promise.all([
    getOrSeedCategories(),
    db
      .select()
      .from(inventoryItems)
      .orderBy(desc(inventoryItems.updatedAt), desc(inventoryItems.id)),
  ]);

  const categories: InventoryCategoryDTO[] = categoryRows.map((c) => ({
    id: c.id,
    slug: c.slug,
    label: c.label,
    sortOrder: c.sortOrder,
  }));

  const items: InventoryItemDTO[] = itemRows.map((row) => ({
    id: row.id,
    name: row.name,
    category: row.category,
    unit: row.unit,
    stockQty: row.stockQty,
    minStock: row.minStock,
    unitPrice: row.unitPrice,
    lastPurchaseTotal: row.lastPurchaseTotal,
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }));

  return (
    <AppShell>
      <header className="mb-3.5 flex items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-[28px] font-semibold leading-tight text-burgundy-dark">
            Stok Bahan
          </h1>
          <p className="text-xs text-muted-plum">
            Inventori studio &amp; harga satuan bahan
          </p>
        </div>
        <LogoutButton />
      </header>

      <MaterialsClient items={items} categories={categories} />
    </AppShell>
  );
}
