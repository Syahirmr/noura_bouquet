import { asc, desc, eq } from "drizzle-orm";
import { AppShell } from "@/components/AppShell";
import {
  ExpensesClient,
  type ExistingInventoryOption,
  type ExpenseItemDTO,
  type ExpenseReceiptDTO,
} from "@/components/ExpensesClient";
import { LogoutButton } from "@/components/LogoutButton";
import { getDb } from "@/db";
import { budgets, inventoryItems, receiptItems, receipts } from "@/db/schema";
import { getOrSeedFundingSources } from "@/lib/funding-sources";

export const dynamic = "force-dynamic";

export default async function ExpensesPage() {
  const db = getDb();

  const [
    activeBudgetRows,
    allReceipts,
    allItems,
    allInventory,
    fundingSources,
  ] = await Promise.all([
    db
      .select()
      .from(budgets)
      .where(eq(budgets.isActive, true))
      .orderBy(desc(budgets.id))
      .limit(1),
    db
      .select()
      .from(receipts)
      .orderBy(desc(receipts.purchaseDate), desc(receipts.id)),
    db.select().from(receiptItems).orderBy(asc(receiptItems.id)),
    db
      .select({
        id: inventoryItems.id,
        name: inventoryItems.name,
        unit: inventoryItems.unit,
        category: inventoryItems.category,
      })
      .from(inventoryItems)
      .orderBy(asc(inventoryItems.name), asc(inventoryItems.id)),
    getOrSeedFundingSources(),
  ]);

  const budget =
    activeBudgetRows[0] ??
    (
      await db
        .select()
        .from(budgets)
        .orderBy(desc(budgets.id))
        .limit(1)
    )[0] ??
    null;

  const itemsByReceipt = new Map<number, ExpenseItemDTO[]>();
  for (const item of allItems) {
    const dto: ExpenseItemDTO = {
      id: item.id,
      name: item.name,
      category: item.category,
      totalPrice: item.totalPrice,
      qty: item.qty,
      unitPrice: item.unitPrice,
    };
    const existing = itemsByReceipt.get(item.receiptId);
    if (existing) {
      existing.push(dto);
    } else {
      itemsByReceipt.set(item.receiptId, [dto]);
    }
  }

  const receiptDTOs: ExpenseReceiptDTO[] = allReceipts.map((r) => ({
    id: r.id,
    purchaseDate: r.purchaseDate,
    storeName: r.storeName,
    paymentMethod: r.paymentMethod,
    fundingSource: r.fundingSource,
    discountAmount: r.discountAmount,
    totalAmount: r.totalAmount,
    notes: r.notes,
    items: itemsByReceipt.get(r.id) ?? [],
  }));

  const budgetSpent = budget
    ? allReceipts
        .filter((r) => r.budgetId === budget.id)
        .reduce((sum, r) => sum + r.totalAmount, 0)
    : allReceipts.reduce((sum, r) => sum + r.totalAmount, 0);

  const existingInventory: ExistingInventoryOption[] = allInventory.map(
    (inv) => ({
      id: inv.id,
      name: inv.name,
      unit: inv.unit,
      category: inv.category,
    }),
  );

  return (
    <AppShell>
      <header className="mb-3.5 flex items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-[28px] font-semibold leading-tight text-burgundy-dark">
            Belanja &amp; Struk
          </h1>
          <p className="text-xs text-muted-plum">
            Catat belanja bahan &amp; scan struk otomatis
          </p>
        </div>
        <LogoutButton />
      </header>

      <ExpensesClient
        receipts={receiptDTOs}
        budgetName={budget?.name ?? "Modal Aktif"}
        initialBudgetAmount={budget?.initialAmount ?? 0}
        totalSpent={budgetSpent}
        existingInventory={existingInventory}
        fundingSources={fundingSources}
      />
    </AppShell>
  );
}
