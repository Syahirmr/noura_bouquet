import { asc, desc, eq, ne, sql } from "drizzle-orm";
import { ArrowRight, CalendarClock, Receipt } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { DashboardBento } from "@/components/DashboardBento";
import { DashboardStage } from "@/components/DashboardStage";
import { LogoutButton } from "@/components/LogoutButton";
import { PersonalHeroCard } from "@/components/PersonalHeroCard";
import { ThemeStudioTrigger } from "@/components/ThemeStudioTrigger";
import { getDb } from "@/db";
import {
  budgets,
  inventoryItems,
  materialWasteLogs,
  orders,
  receipts,
} from "@/db/schema";
import { formatIDR, formatShortWibDate, getWibGreeting } from "@/lib/format";
import { syncInventoryFromReceiptsIfEmpty } from "@/lib/inventory";
import {
  classifyPickupBucket,
  getRemainingBalance,
  getTodayWibIso,
} from "@/lib/po-utils";
import { getOrCreateProfile } from "@/lib/profile";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const db = getDb();

  await syncInventoryFromReceiptsIfEmpty();

  const [
    profile,
    activeBudgetRows,
    activeOrders,
    stockPreview,
    totalWasteCost,
  ] = await Promise.all([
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
        pickupDate: orders.pickupDate,
        dpAmount: orders.dpAmount,
        paymentStatus: orders.paymentStatus,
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
    db
      .select({
        total: sql<number>`coalesce(sum(${materialWasteLogs.fifoCost}), 0)::int`,
      })
      .from(materialWasteLogs)
      .then((rows) => Number(rows[0]?.total ?? 0))
      .catch(() => 0),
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
  const orderGrossProfit = doneOrders.reduce(
    (sum, order) => sum + (order.sellingPrice - order.estimatedCogs),
    0,
  );
  const netProfit = orderGrossProfit - totalWasteCost;
  const doneOrderCount = doneOrders.length;

  const now = new Date();
  const greeting = getWibGreeting(now);
  const shortDate = formatShortWibDate(now);
  const todayWib = getTodayWibIso(now);

  // Lightweight conditional PO schedule & billing summary (zero extra DB query)
  let overdueCount = 0;
  let todayCount = 0;
  let tomorrowCount = 0;
  let unpaidCount = 0;
  let totalRemainingBalance = 0;

  for (const order of activeOrders) {
    if (order.status === "pending") {
      const bucket = classifyPickupBucket(order.pickupDate, todayWib);
      if (bucket === "overdue") overdueCount += 1;
      else if (bucket === "today") todayCount += 1;
      else if (bucket === "tomorrow") tomorrowCount += 1;
    }

    const rem = getRemainingBalance({
      status: order.status,
      paymentStatus: order.paymentStatus,
      dpAmount: order.dpAmount,
      totalAmount: order.sellingPrice,
    });
    if (rem > 0) {
      unpaidCount += 1;
      totalRemainingBalance += rem;
    }
  }

  const showPoStrip =
    overdueCount + todayCount + tomorrowCount + unpaidCount > 0;
  const poStripHref =
    unpaidCount > 0 && overdueCount + todayCount === 0
      ? "/orders?view=billing"
      : "/orders?filter=schedule";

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

      {showPoStrip && (
        <section aria-label="Jadwal dan Tagihan PO" className="mb-3.5">
          <div className="surface-ceramic rounded-[24px] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-pale-pink/60 text-burgundy">
                  <CalendarClock className="h-4 w-4" strokeWidth={2} />
                </span>
                <div className="min-w-0">
                  <h2 className="truncate text-xs font-bold text-burgundy-dark">
                    Jadwal &amp; Tagihan PO
                  </h2>
                  <p className="truncate text-[10.5px] text-muted-plum">
                    Pantau jadwal ambil &amp; sisa pelunasan pelanggan
                  </p>
                </div>
              </div>

              <Link
                href={poStripHref}
                className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-full border border-pale-pink bg-blush-canvas px-3 text-[11px] font-semibold text-burgundy transition-colors active:bg-pale-pink/45"
              >
                Lihat
                <ArrowRight className="h-3 w-3" strokeWidth={2.2} />
              </Link>
            </div>

            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              {overdueCount > 0 && (
                <Link
                  href="/orders?filter=schedule"
                  className="inline-flex items-center gap-1 rounded-full bg-danger-bg px-2.5 py-1 text-[11px] font-bold text-danger-text tabular-nums"
                >
                  Terlewat: {overdueCount}
                </Link>
              )}
              {todayCount > 0 && (
                <Link
                  href="/orders?filter=schedule"
                  className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-800 tabular-nums"
                >
                  Hari ini: {todayCount}
                </Link>
              )}
              {tomorrowCount > 0 && (
                <Link
                  href="/orders?filter=schedule"
                  className="inline-flex items-center gap-1 rounded-full bg-pale-pink/65 px-2.5 py-1 text-[11px] font-semibold text-burgundy tabular-nums"
                >
                  Besok: {tomorrowCount}
                </Link>
              )}
              {unpaidCount > 0 && (
                <Link
                  href="/orders?view=billing"
                  className="inline-flex items-center gap-1 rounded-full border border-rose-gold/45 bg-card-white px-2.5 py-1 text-[11px] font-bold text-burgundy-dark tabular-nums"
                >
                  <Receipt className="h-3 w-3 text-burgundy" strokeWidth={2} />
                  Sisa Tagihan: {formatIDR(totalRemainingBalance)}
                </Link>
              )}
            </div>
          </div>
        </section>
      )}

      <DashboardBento
        totalSpent={totalSpent}
        receiptCount={receiptCount}
        orderNetProfit={netProfit}
        doneOrderCount={doneOrderCount}
        totalWasteCost={totalWasteCost}
        recentReceipts={recentReceipts}
        stockPreview={stockPreview}
      />
    </AppShell>
  );
}
