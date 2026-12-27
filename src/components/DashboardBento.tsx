"use client";

import { m } from "framer-motion";
import { ChevronRight, Package } from "lucide-react";
import Link from "next/link";
import { formatDateID, formatIDR } from "@/lib/format";
import {
  formatCategoryFallbackLabel,
  formatQty,
  INVENTORY_UNIT_SHORT,
  type InventoryUnit,
} from "@/lib/inventory";
import { BloomProfitEmblem, BouquetTagEmblem } from "./BotanicalMarks";
import { SpringNumber } from "./SpringNumber";

export type BentoReceiptItem = {
  id: number;
  storeName: string;
  purchaseDate: string;
  fundingSource: string;
  paymentMethod: string;
  totalAmount: number;
};

export type BentoStockItem = {
  id: number;
  name: string;
  category: string;
  unit: InventoryUnit;
  stockQty: number;
  minStock: number;
  unitPrice: number;
};

type DashboardBentoProps = {
  totalSpent: number;
  receiptCount: number;
  orderNetProfit: number;
  doneOrderCount: number;
  totalWasteCost?: number;
  recentReceipts: BentoReceiptItem[];
  stockPreview: BentoStockItem[];
};

const SPRING_TAP = { type: "spring" as const, stiffness: 420, damping: 30 };

export function DashboardBento({
  totalSpent,
  receiptCount,
  orderNetProfit,
  doneOrderCount,
  totalWasteCost = 0,
  recentReceipts,
  stockPreview,
}: DashboardBentoProps) {
  return (
    <>
      {/* 2-Column Sculpted Porcelain Bento Grid (Zero duplicate figures with Velvet Hero) */}
      <m.section
        aria-label="Metrik Utama"
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.42, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
        className="mb-6 grid grid-cols-2 gap-3"
      >
        <m.div whileTap={{ scale: 0.97 }} transition={SPRING_TAP}>
          <Link
            href="/expenses"
            className="surface-ceramic relative block h-full overflow-hidden rounded-[26px] p-4"
          >
            <div
              aria-hidden="true"
              className="absolute inset-x-5 top-0 h-[2px] rounded-full bg-gradient-to-r from-transparent via-rose-gold/60 to-transparent"
            />
            <div className="mb-3 flex items-center justify-between">
              <BouquetTagEmblem className="h-8 w-8" />
              <span className="rounded-full bg-pale-pink/65 px-2 py-0.5 text-[10px] font-semibold text-burgundy tabular-nums">
                {receiptCount} struk
              </span>
            </div>
            <p className="text-xs font-medium text-muted-plum">
              Total Belanja
            </p>
            <p className="mt-1 text-[20px] font-bold tracking-tight text-burgundy-dark">
              <SpringNumber value={totalSpent} />
            </p>
          </Link>
        </m.div>

        <m.div whileTap={{ scale: 0.97 }} transition={SPRING_TAP}>
          <Link
            href="/orders"
            className="surface-ceramic relative block h-full overflow-hidden rounded-[26px] p-4"
          >
            <div
              aria-hidden="true"
              className={`absolute inset-x-5 top-0 h-[2px] rounded-full bg-gradient-to-r from-transparent ${
                orderNetProfit < 0
                  ? "via-danger-text/45"
                  : "via-profit-text/35"
              } to-transparent`}
            />
            <div className="mb-3 flex items-center justify-between">
              <BloomProfitEmblem className="h-8 w-8" />
              <span className="rounded-full bg-profit-bg px-2 py-0.5 text-[10px] font-semibold text-profit-text tabular-nums">
                {doneOrderCount} order
              </span>
            </div>
            <p className="text-xs font-medium text-muted-plum">
              Laba Bersih
            </p>
            <p
              className={`mt-1 text-[20px] font-bold tracking-tight ${
                orderNetProfit < 0 ? "text-danger-text" : "text-profit-text"
              }`}
            >
              <SpringNumber value={orderNetProfit} />
            </p>
            {totalWasteCost > 0 && (
              <p className="mt-1 truncate text-[10px] font-medium text-muted-plum tabular-nums">
                Bahan rusak −{formatIDR(totalWasteCost)}
              </p>
            )}
          </Link>
        </m.div>
      </m.section>

      {/* Belanja Terbaru */}
      <m.section
        aria-label="Belanja Terbaru"
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.44, delay: 0.14, ease: [0.22, 1, 0.36, 1] }}
        className="mb-6"
      >
        <div className="mb-2.5 flex items-center justify-between px-1">
          <h2 className="font-serif text-[23px] font-semibold leading-none text-burgundy-dark">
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

        <div className="surface-ceramic overflow-hidden rounded-[26px]">
          {recentReceipts.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-muted-plum">
              Belum ada struk belanja tercatat.
            </p>
          ) : (
            <ul className="divide-y divide-burgundy/[0.07]">
              {recentReceipts.map((receipt) => (
                <li key={receipt.id}>
                  <Link
                    href="/expenses"
                    className="flex min-h-[70px] items-center justify-between gap-3 px-4 py-3.5 transition-colors active:bg-pale-pink/30"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-burgundy-dark">
                        {receipt.storeName}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] text-muted-plum">
                          {formatDateID(receipt.purchaseDate)}
                        </span>
                        <span className="rounded-full bg-piggy-pink/55 px-2.5 py-0.5 text-[10px] font-semibold text-burgundy">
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
      </m.section>

      {/* Stok Bahan Preview */}
      <m.section
        aria-label="Stok Bahan"
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.46, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="mb-2.5 flex items-center justify-between px-1">
          <h2 className="font-serif text-[23px] font-semibold leading-none text-burgundy-dark">
            Stok Bahan
          </h2>
          <Link
            href="/materials"
            className="inline-flex min-h-[44px] items-center gap-0.5 px-1 text-xs font-semibold text-burgundy"
          >
            Lihat stok
            <ChevronRight className="h-3.5 w-3.5" strokeWidth={2.2} />
          </Link>
        </div>

        <div className="surface-ceramic overflow-hidden rounded-[26px]">
          {stockPreview.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-muted-plum">
              Belum ada stok bahan tercatat.
            </p>
          ) : (
            <ul className="divide-y divide-burgundy/[0.07]">
              {stockPreview.map((item) => {
                const isEmpty = item.stockQty <= 0;
                const isLow = !isEmpty && item.stockQty <= item.minStock;
                const unitShort = INVENTORY_UNIT_SHORT[item.unit];
                return (
                  <li key={item.id}>
                    <Link
                      href="/materials"
                      className="flex min-h-[68px] items-center gap-3 px-4 py-3.5 transition-colors active:bg-pale-pink/25"
                    >
                      <span
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border ${
                          isEmpty
                            ? "border-danger-text/25 bg-danger-bg text-danger-text"
                            : isLow
                              ? "border-amber-500/30 bg-amber-50 text-amber-700"
                              : "border-pale-pink/80 bg-blush-canvas text-burgundy"
                        }`}
                      >
                        <Package className="h-[17px] w-[17px]" strokeWidth={1.8} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-burgundy-dark">
                          {item.name}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] text-muted-plum">
                            {formatCategoryFallbackLabel(item.category)}
                          </span>
                          {isEmpty ? (
                            <span className="rounded-full bg-danger-bg px-2 py-0.5 text-[10px] font-semibold text-danger-text">
                              Habis
                            </span>
                          ) : isLow ? (
                            <span className="rounded-full bg-amber-100/80 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                              Menipis
                            </span>
                          ) : null}
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <span
                          className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-bold tabular-nums ${
                            isEmpty
                              ? "border-danger-text/25 bg-danger-bg text-danger-text"
                              : isLow
                                ? "border-amber-500/30 bg-amber-50 text-amber-800"
                                : "border-rose-gold/30 bg-pale-pink/55 text-burgundy"
                          }`}
                        >
                          {formatQty(item.stockQty)} {unitShort}
                        </span>
                        <p className="mt-0.5 text-[11px] text-muted-plum tabular-nums">
                          {formatIDR(item.unitPrice)}/{unitShort}
                        </p>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </m.section>
    </>
  );
}
