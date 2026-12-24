import { desc, eq } from "drizzle-orm";
import { AppShell } from "@/components/AppShell";
import { LogoutButton } from "@/components/LogoutButton";
import {
  MaterialsClient,
  type MaterialCatalogDTO,
} from "@/components/MaterialsClient";
import { getDb } from "@/db";
import { receiptItems, receipts } from "@/db/schema";

export const dynamic = "force-dynamic";

export default async function MaterialsPage() {
  const db = getDb();

  const rows = await db
    .select({
      id: receiptItems.id,
      name: receiptItems.name,
      totalPrice: receiptItems.totalPrice,
      qty: receiptItems.qty,
      unitPrice: receiptItems.unitPrice,
      storeName: receipts.storeName,
      purchaseDate: receipts.purchaseDate,
    })
    .from(receiptItems)
    .innerJoin(receipts, eq(receiptItems.receiptId, receipts.id))
    .where(eq(receiptItems.category, "material"))
    .orderBy(desc(receipts.purchaseDate), desc(receiptItems.id));

  const materials: MaterialCatalogDTO[] = rows.map((row) => ({
    id: row.id,
    name: row.name,
    totalPrice: row.totalPrice,
    qty: row.qty,
    unitPrice: row.unitPrice,
    storeName: row.storeName,
    purchaseDate: row.purchaseDate,
  }));

  return (
    <AppShell>
      <header className="mb-3.5 flex items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-[28px] font-semibold leading-tight text-burgundy-dark">
            Katalog Bahan
          </h1>
          <p className="text-xs text-muted-plum">
            Perbandingan harga satuan /pcs antar toko
          </p>
        </div>
        <LogoutButton />
      </header>

      <MaterialsClient materials={materials} />
    </AppShell>
  );
}
