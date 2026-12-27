import { AppShell } from "@/components/AppShell";
import { LogoutButton } from "@/components/LogoutButton";
import {
  MaterialsClient,
  type InventoryCategoryDTO,
  type InventoryItemDTO,
} from "@/components/MaterialsClient";
import { getTodayWibDate } from "@/lib/fifo";
import { getInventoryWithBatches, getOrSeedCategories } from "@/lib/inventory";
import { getOrCreateProfile } from "@/lib/profile";
import { getRecipesWithLiveCogs } from "@/lib/recipes";

export const dynamic = "force-dynamic";

export default async function MaterialsPage() {
  const [categoryRows, itemRows, savedRecipes, profile] = await Promise.all([
    getOrSeedCategories(),
    getInventoryWithBatches(),
    getRecipesWithLiveCogs(),
    getOrCreateProfile(),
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
    wastePercent: row.wastePercent ?? 0,
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    batches: row.batches,
    oldestBatchDate: row.oldestBatchDate,
  }));

  const todayWib = getTodayWibDate();

  return (
    <AppShell>
      <header className="mb-3.5 flex items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-[28px] font-semibold leading-tight text-burgundy-dark">
            Stok Bahan
          </h1>
          <p className="text-xs text-muted-plum">
            Inventori studio, urutan kloter FIFO, &amp; harga satuan
          </p>
        </div>
        <LogoutButton />
      </header>

      <MaterialsClient
        items={items}
        categories={categories}
        recipes={savedRecipes}
        defaultLaborRatePerHour={profile.defaultLaborRatePerHour}
        defaultOverheadPercent={profile.defaultOverheadPercent}
        todayWib={todayWib}
      />
    </AppShell>
  );
}
