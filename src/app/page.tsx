import { asc, desc, eq, ne, sql } from "drizzle-orm";
import Image from "next/image";
import { AppShell } from "@/components/AppShell";
import { DashboardBento } from "@/components/DashboardBento";
import { DashboardStage } from "@/components/DashboardStage";
import { LogoutButton } from "@/components/LogoutButton";
import { PersonalHeroCard } from "@/components/PersonalHeroCard";
import { ThemeStudioTrigger } from "@/components/ThemeStudioTrigger";
import { getDb } from "@/db";
import { budgets, inventoryItems, orders, receipts } from "@/db/schema";
import { formatShortWibDate, getWibGreeting } from "@/lib/format";
import { syncInventoryFromReceiptsIfEmpty } from "@/lib/inventory";
import { getOrCreateProfile } from "@/lib/profile";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const db = getDb();

  await syncInventoryFromReceiptsIfEmpty();

  const [profile, activeBudgetRows, activeOrders, stockPreview] =
    await Promise.all([
      getOrCreateProfile(),
      db
        .select()
        .from(budgets)
        .where(eq(budgets.isActive, true))
        .orderBy(desc(budgets.id))
        .limit(1),
      db
        .select({
          sellingPrice: orders.sellingPrice,
          estimatedCogs: orders.estimatedCogs,
          status: orders.status,
        })
        .from(orders)
        .where(ne(orders.status, "cancelled")),
      db
        .select({
          id: inventoryItems.id,
          name: inventoryItems.name,
          category: inventoryItems.category,
          unit: inventoryItems.unit,
          stockQty: inventoryItems.stockQty,
          minStock: inventoryItems.minStock,
          unitPrice: inventoryItems.unitPrice,
        })
        .from(inventoryItems)
        .orderBy(
          asc(
            sql`CASE WHEN ${inventoryItems.stockQty} <= ${inventoryItems.minStock} THEN 0 ELSE 1 END`,
          ),
          asc(inventoryItems.stockQty),
          desc(inventoryItems.updatedAt),
        )
        .limit(5),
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

  const budgetReceipts = budget
    ? await db
        .select()
        .from(receipts)
        .where(eq(receipts.budgetId, budget.id))
        .orderBy(desc(receipts.purchaseDate), desc(receipts.id))
    : [];

  const initialAmount = budget?.initialAmount ?? 0;
  const totalSpent = budgetReceipts.reduce(
    (sum, item) => sum + item.totalAmount,
    0,
  );
  const receiptCount = budgetReceipts.length;
  const recentReceipts = budgetReceipts.slice(0, 4).map((r) => ({
    id: r.id,
    storeName: r.storeName,
    purchaseDate: r.purchaseDate,
    fundingSource: r.fundingSource,
    paymentMethod: r.paymentMethod,
    totalAmount: r.totalAmount,
  }));

  const totalOmzet = activeOrders.reduce(
    (sum, order) => sum + order.sellingPrice,
    0,
  );
  const doneOrders = activeOrders.filter((order) => order.status === "done");
  const orderNetProfit = doneOrders.reduce(
    (sum, order) => sum + (order.sellingPrice - order.estimatedCogs),
    0,
  );
  const doneOrderCount = doneOrders.length;

  const now = new Date();
  const greeting = getWibGreeting(now);
  const shortDate = formatShortWibDate(now);

  return (
    <AppShell>
      <DashboardStage
        header={
          <header className="mb-3 flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className="surface-ceramic h-10 w-10 shrink-0 overflow-hidden rounded-[14px] p-0.5">
                <Image
                  src="/images/logo.png"
                  alt="Logo Noura Bouquet"
                  width={40}
                  height={40}
                  priority
                  className="h-full w-full rounded-[11px] object-cover"
                />
              </div>
              <div className="min-w-0">
                <p className="truncate font-serif text-[22px] font-semibold leading-none tracking-tight text-burgundy-dark">
                  Noura Bouquet
                </p>
                <p className="mt-1 truncate text-[11px] font-medium text-muted-plum">
                  {shortDate}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <ThemeStudioTrigger />
              <LogoutButton />
            </div>
          </header>
        }
        hero={
          <PersonalHeroCard
            greeting={greeting}
            initialProfile={{
              displayName: profile.displayName,
              subtitle: profile.subtitle,
              noteText: profile.noteText,
              quoteText: profile.quoteText,
              avatarData: profile.avatarData,
            }}
            initialBudgetName={budget?.name ?? "Modal Awal"}
            initialAmount={initialAmount}
            totalSpent={totalSpent}
            totalOmzet={totalOmzet}
          />
        }
      />

      <DashboardBento
        totalSpent={totalSpent}
        receiptCount={receiptCount}
        orderNetProfit={orderNetProfit}
        doneOrderCount={doneOrderCount}
        recentReceipts={recentReceipts}
        stockPreview={stockPreview}
      />
    </AppShell>
  );
}
