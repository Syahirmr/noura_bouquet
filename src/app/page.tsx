import { and, desc, eq, isNotNull } from "drizzle-orm";
import Image from "next/image";
import { AppShell } from "@/components/AppShell";
import { DashboardBento } from "@/components/DashboardBento";
import { DashboardStage } from "@/components/DashboardStage";
import { LogoutButton } from "@/components/LogoutButton";
import { PersonalHeroCard } from "@/components/PersonalHeroCard";
import { getDb } from "@/db";
import { budgets, orders, receiptItems, receipts } from "@/db/schema";
import { formatShortWibDate, getWibGreeting } from "@/lib/format";
import { getOrCreateProfile } from "@/lib/profile";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const db = getDb();

  const [profile, activeBudgetRows, doneOrders, topMaterials] =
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
        })
        .from(orders)
        .where(eq(orders.status, "done")),
      db
        .select({
          id: receiptItems.id,
          name: receiptItems.name,
          totalPrice: receiptItems.totalPrice,
          qty: receiptItems.qty,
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
        .orderBy(desc(receiptItems.totalPrice))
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
            <LogoutButton />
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
          />
        }
      />

      <DashboardBento
        totalSpent={totalSpent}
        receiptCount={receiptCount}
        orderNetProfit={orderNetProfit}
        doneOrderCount={doneOrderCount}
        recentReceipts={recentReceipts}
        topMaterials={topMaterials}
      />
    </AppShell>
  );
}
