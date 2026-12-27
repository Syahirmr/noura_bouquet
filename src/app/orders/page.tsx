import { asc, desc } from "drizzle-orm";
import { AppShell } from "@/components/AppShell";
import { LogoutButton } from "@/components/LogoutButton";
import {
  OrdersClient,
  type InventoryOptionDTO,
  type OrderDTO,
  type OrderUsageDTO,
} from "@/components/OrdersClient";
import { getDb } from "@/db";
import { orderMaterialUsages, orders } from "@/db/schema";
import { getTodayWibDate } from "@/lib/fifo";
import { getInventoryWithBatches, roundQty } from "@/lib/inventory";
import { getOrCreateProfile } from "@/lib/profile";
import {
  getRecipesWithLiveCogs,
  normalizeMiscCostForRead,
} from "@/lib/recipes";

export const dynamic = "force-dynamic";

export default async function OrdersPage() {
  const db = getDb();
  const [allInventory, allOrders, allUsages, savedRecipes, profile] =
    await Promise.all([
      getInventoryWithBatches(),
      db
        .select()
        .from(orders)
        .orderBy(desc(orders.orderDate), desc(orders.id)),
      db
        .select()
        .from(orderMaterialUsages)
        .orderBy(asc(orderMaterialUsages.id)),
      getRecipesWithLiveCogs(),
      getOrCreateProfile(),
    ]);

  const usagesByOrder = new Map<number, OrderUsageDTO[]>();
  for (const usage of allUsages) {
    const dto: OrderUsageDTO = {
      id: usage.id,
      inventoryItemId: usage.inventoryItemId,
      batchId: usage.batchId,
      batchDateSnapshot: usage.batchDateSnapshot,
      materialName: usage.materialName,
      unit: usage.unit,
      qtyUsed: roundQty(usage.qtyUsed),
      unitPriceSnapshot: usage.unitPriceSnapshot,
      stockDeducted: usage.stockDeducted,
    };
    const existing = usagesByOrder.get(usage.orderId);
    if (existing) {
      existing.push(dto);
    } else {
      usagesByOrder.set(usage.orderId, [dto]);
    }
  }

  const orderDTOs: OrderDTO[] = allOrders.map((o) => ({
    id: o.id,
    orderDate: o.orderDate,
    customerName: o.customerName,
    customerPhone: o.customerPhone ?? null,
    bouquetName: o.bouquetName,
    sellingPrice: o.sellingPrice,
    estimatedCogs: o.estimatedCogs,
    recipeId: o.recipeId,
    miscCost: o.miscCost,
    miscCostItems: normalizeMiscCostForRead(o.miscCostItems, o.miscCost),
    status: o.status,
    pickupDate: o.pickupDate ?? null,
    pickupTime: o.pickupTime ?? null,
    cardMessage: o.cardMessage ?? null,
    dpAmount: o.dpAmount ?? 0,
    paymentStatus: o.paymentStatus ?? null,
    eventTag: o.eventTag ?? null,
    notes: o.notes,
    usages: usagesByOrder.get(o.id) ?? [],
  }));

  const inventoryOptions: InventoryOptionDTO[] = allInventory.map((inv) => ({
    id: inv.id,
    name: inv.name,
    unit: inv.unit,
    stockQty: roundQty(inv.stockQty),
    unitPrice: inv.unitPrice,
    wastePercent: inv.wastePercent ?? 0,
    batches: inv.batches,
    oldestBatchDate: inv.oldestBatchDate,
  }));

  const todayWib = getTodayWibDate();

  return (
    <AppShell>
      <header className="mb-3.5 flex items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-[28px] font-semibold leading-tight text-burgundy-dark">
            Order &amp; Laba
          </h1>
          <p className="text-xs text-muted-plum">
            Resep buket, potong stok Auto-FIFO, &amp; laba bersih
          </p>
        </div>
        <LogoutButton />
      </header>

      <OrdersClient
        orders={orderDTOs}
        inventoryOptions={inventoryOptions}
        recipes={savedRecipes}
        defaultLaborRatePerHour={profile.defaultLaborRatePerHour}
        defaultOverheadPercent={profile.defaultOverheadPercent}
        todayWib={todayWib}
      />
    </AppShell>
  );
}
