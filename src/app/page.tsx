import Image from "next/image";
import Link from "next/link";
import { and, desc, eq, isNotNull } from "drizzle-orm";
import {
  ChevronRight,
  Package,
  ReceiptText,
  TrendingUp,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { LogoutButton } from "@/components/LogoutButton";
import { getDb } from "@/db";
import { budgets, orders, receiptItems, receipts } from "@/db/schema";
import {
  formatCurrentWibDate,
  formatDateID,
  formatIDR,
  getWibGreeting,
} from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const db = getDb();

  const [activeBudget] = await db
    .select()
    .from(budgets)
    .where(eq(budgets.isActive, true))
    .orderBy(desc(budgets.id))
    .limit(1);

  const budget =
    activeBudget ??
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

  const doneOrders = await db
    .select({
      sellingPrice: orders.sellingPrice,
      estimatedCogs: orders.estimatedCogs,
    })
    .from(orders)
    .where(eq(orders.status, "done"));

  const topMaterials = await db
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
    .limit(5);

  const initialAmount = budget?.initialAmount ?? 0;
  const totalSpent = budgetReceipts.reduce(
    (sum, item) => sum + item.totalAmount,
    0,
  );
  const remainingBudget = initialAmount - totalSpent;
  const usagePercent =
    initialAmount > 0 ? Math.round((totalSpent / initialAmount) * 100) : 0;
  const clampedBarWidth = Math.max(0, Math.min(100, usagePercent));
  const isBudgetLow = usagePercent >= 80;
  const receiptCount = budgetReceipts.length;
  const recentReceipts = budgetReceipts.slice(0, 4);

  const orderNetProfit = doneOrders.reduce(
    (sum, order) => sum + (order.sellingPrice - order.estimatedCogs),
    0,
  );
  const doneOrderCount = doneOrders.length;

  const now = new Date();
  const greeting = getWibGreeting(now);
  const wibDate = formatCurrentWibDate(now);

  return (
    <AppShell>
      <header className="mb-5 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="h-12 w-12 shrink-0 overflow-hidden rounded-2xl border border-pale-pink bg-card-white shadow-bento">
            <Image
              src="/images/logo.png"
              alt="Logo Noura Bouquet"
              width={48}
              height={48}
              priority
              className="h-full w-full object-cover"
            />
          </div>
          <div className="min-w-0">
            <p className="truncate font-serif text-[26px] font-semibold leading-none text-burgundy-dark">
              {greeting}
            </p>
            <p className="mt-1 truncate text-xs text-muted-plum">{wibDate}</p>
          </div>
        </div>
        <LogoutButton />
      </header>

      <section
        aria-label="Ringkasan Budget"
        className="relative mb-4 overflow-hidden rounded-[24px] border border-pale-pink bg-card-white p-5 shadow-bento"
        style={{
          backgroundImage:
            "radial-gradient(circle at 92% 10%, rgba(243, 215, 220, 0.78) 0%, rgba(255, 255, 255, 0) 62%)",
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-plum">
              {budget?.name ?? "Belum ada budget aktif"}
            </p>
            <p className="mt-1.5 text-xs text-muted-plum">Sisa Budget</p>
          </div>
          <span
            className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold tabular-nums ${
              isBudgetLow
                ? "bg-danger-bg text-danger-text"
                : "bg-profit-bg text-profit-text"
            }`}
          >
            {isBudgetLow ? "Budget Menipis" : "Aman"}
          </span>
        </div>

        <p
          className={`mt-1 text-[34px] font-bold leading-tight tracking-tight tabular-nums ${
            remainingBudget < 0 ? "text-danger-text" : "text-burgundy-dark"
          }`}
        >
          {formatIDR(remainingBudget)}
        </p>

        <div className="mt-4">
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <span className="font-medium text-muted-plum">Terpakai</span>
            <span
              className={`font-semibold tabular-nums ${
                isBudgetLow ? "text-danger-text" : "text-burgundy"
              }`}
            >
              {usagePercent}%
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-pale-pink/60">
            <div
              className="h-full rounded-full bg-gradient-to-r from-burgundy to-burgundy-dark transition-all"
              style={{ width: `${clampedBarWidth}%` }}
            />
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-pale-pink/80 pt-3.5">
          <div>
            <p className="text-[11px] text-muted-plum">Modal Awal</p>
            <p className="mt-0.5 text-sm font-semibold text-burgundy-dark tabular-nums">
              {formatIDR(initialAmount)}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[11px] text-muted-plum">Terpakai</p>
            <p className="mt-0.5 text-sm font-semibold text-burgundy-dark tabular-nums">
              {formatIDR(totalSpent)}
            </p>
          </div>
        </div>
      </section>

      <section
        aria-label="Metrik Utama"
        className="mb-6 grid grid-cols-2 gap-3"
      >
        <Link
          href="/expenses"
          className="rounded-[24px] border border-pale-pink bg-card-white p-4 shadow-bento transition-colors active:bg-pale-pink/25"
        >
          <span className="mb-3 flex h-9 w-9 items-center justify-center rounded-2xl bg-piggy-pink/55 text-burgundy">
            <ReceiptText className="h-[18px] w-[18px]" strokeWidth={1.8} />
          </span>
          <p className="text-xs font-medium text-muted-plum">Total Belanja</p>
          <p className="mt-1 text-xl font-bold text-burgundy-dark tabular-nums">
            {receiptCount} Struk
          </p>
          <p className="mt-0.5 text-[11px] text-muted-plum tabular-nums">
            {formatIDR(totalSpent)}
          </p>
        </Link>

        <Link
          href="/orders"
          className="rounded-[24px] border border-pale-pink bg-card-white p-4 shadow-bento transition-colors active:bg-pale-pink/25"
        >
          <span className="mb-3 flex h-9 w-9 items-center justify-center rounded-2xl bg-profit-bg text-profit-text">
            <TrendingUp className="h-[18px] w-[18px]" strokeWidth={1.8} />
          </span>
          <p className="text-xs font-medium text-muted-plum">
            Laba Bersih Order
          </p>
          <p
            className={`mt-1 text-xl font-bold tabular-nums ${
              orderNetProfit < 0 ? "text-danger-text" : "text-profit-text"
            }`}
          >
            {formatIDR(orderNetProfit)}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-plum tabular-nums">
            {doneOrderCount} order selesai
          </p>
        </Link>
      </section>

      <section aria-label="Struk Terbaru" className="mb-6">
        <div className="mb-2.5 flex items-center justify-between px-1">
          <h2 className="font-serif text-xl font-semibold text-burgundy-dark">
            Belanja Terbaru
          </h2>
          <Link
            href="/expenses"
            className="inline-flex min-h-[44px] items-center gap-0.5 px-1 text-xs font-semibold text-burgundy"
          >
            Lihat semua
            <ChevronRight className="h-3.5 w-3.5" strokeWidth={2.2} />
          </Link>
        </div>

        <div className="rounded-[24px] border border-pale-pink bg-card-white shadow-bento">
          {recentReceipts.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-muted-plum">
              Belum ada struk belanja tercatat.
            </p>
          ) : (
            <ul className="divide-y divide-pale-pink/70">
              {recentReceipts.map((receipt) => (
                <li key={receipt.id}>
                  <Link
                    href="/expenses"
                    className="flex min-h-[68px] items-center justify-between gap-3 px-4 py-3.5 transition-colors active:bg-pale-pink/20"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-burgundy-dark">
                        {receipt.storeName}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] text-muted-plum">
                          {formatDateID(receipt.purchaseDate)}
                        </span>
                        <span className="rounded-full bg-piggy-pink/55 px-2 py-0.5 text-[10px] font-semibold text-burgundy">
                          {receipt.fundingSource}
                        </span>
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-sm font-bold text-burgundy-dark tabular-nums">
                        {formatIDR(receipt.totalAmount)}
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted-plum">
                        {receipt.paymentMethod}
                      </p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section aria-label="Bahan Utama">
        <div className="mb-2.5 flex items-center justify-between px-1">
          <h2 className="font-serif text-xl font-semibold text-burgundy-dark">
            Bahan Utama
          </h2>
          <Link
            href="/materials"
            className="inline-flex min-h-[44px] items-center gap-0.5 px-1 text-xs font-semibold text-burgundy"
          >
            Katalog
            <ChevronRight className="h-3.5 w-3.5" strokeWidth={2.2} />
          </Link>
        </div>

        <div className="rounded-[24px] border border-pale-pink bg-card-white shadow-bento">
          {topMaterials.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-muted-plum">
              Belum ada data harga bahan per pcs.
            </p>
          ) : (
            <ul className="divide-y divide-pale-pink/70">
              {topMaterials.map((item) => (
                <li
                  key={item.id}
                  className="flex min-h-[66px] items-center gap-3 px-4 py-3.5"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-blush-canvas text-burgundy">
                    <Package className="h-[18px] w-[18px]" strokeWidth={1.75} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-burgundy-dark">
                      {item.name}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-muted-plum tabular-nums">
                      {item.storeName} · {item.qty ?? 0} pcs
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <span className="inline-block rounded-full bg-pale-pink/55 px-2.5 py-0.5 text-[11px] font-semibold text-burgundy tabular-nums">
                      {item.unitPrice !== null
                        ? `${formatIDR(item.unitPrice)}/pcs`
                        : "-"}
                    </span>
                    <p className="mt-0.5 text-[11px] text-muted-plum tabular-nums">
                      {formatIDR(item.totalPrice)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </AppShell>
  );
}
