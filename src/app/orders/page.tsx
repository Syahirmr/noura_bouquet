import { and, asc, desc, eq, isNotNull } from "drizzle-orm";
import { AppShell } from "@/components/AppShell";
import { LogoutButton } from "@/components/LogoutButton";
import {
  OrdersClient,
  type HppMaterialOption,
  type OrderDTO,
} from "@/components/OrdersClient";
import { getDb } from "@/db";
import { orders, receiptItems, receipts } from "@/db/schema";

export const dynamic = "force-dynamic";

export default async function OrdersPage() {
  const db = getDb();

  const [allOrders, pricedMaterials] = await Promise.all([
    db
      .select()
      .from(orders)
      .orderBy(desc(orders.orderDate), desc(orders.id)),
    db
      .select({
        id: receiptItems.id,
        name: receiptItems.name,
        unitPrice: receiptItems.unitPrice,
        storeName: receipts.storeName,
      })
      .from(receiptItems)
      .innerJoin(receipts, eq(receiptItems.receiptId, receipts.id))
      .where(
        and(
          eq(receiptItems.category, "material"),
          isNotNull(receiptItems.unitPrice),
        ),
      )
      .orderBy(asc(receiptItems.name), desc(receiptItems.id)),
  ]);

  const orderDTOs: OrderDTO[] = allOrders.map((o) => ({
    id: o.id,
    orderDate: o.orderDate,
    customerName: o.customerName,
    bouquetName: o.bouquetName,
    sellingPrice: o.sellingPrice,
    estimatedCogs: o.estimatedCogs,
    status: o.status,
    notes: o.notes,
  }));

  const materialOptions: HppMaterialOption[] = pricedMaterials
    .filter((m): m is typeof m & { unitPrice: number } => m.unitPrice !== null)
    .map((m) => ({
      id: m.id,
      name: m.name,
      unitPrice: m.unitPrice,
      storeName: m.storeName,
    }));

  return (
    <AppShell>
      <header className="mb-3.5 flex items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-[28px] font-semibold leading-tight text-burgundy-dark">
            Order &amp; Laba
          </h1>
          <p className="text-xs text-muted-plum">
            Pesanan buket, HPP bahan, &amp; laba bersih
          </p>
        </div>
        <LogoutButton />
      </header>

      <OrdersClient orders={orderDTOs} materialOptions={materialOptions} />
    </AppShell>
  );
}
