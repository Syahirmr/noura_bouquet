"use client";

import { m } from "framer-motion";
import {
  ChevronRight,
  Package,
  ReceiptText,
  TrendingUp,
} from "lucide-react";
import Link from "next/link";
import { formatDateID, formatIDR } from "@/lib/format";

export type BentoReceiptItem = {
  id: number;
  storeName: string;
  purchaseDate: string;
  fundingSource: string;
  paymentMethod: string;
  totalAmount: number;
};

export type BentoMaterialItem = {
  id: number;
  name: string;
  storeName: string;
  qty: number | null;
  unitPrice: number | null;
  totalPrice: number;
};

type DashboardBentoProps = {
  totalSpent: number;
  receiptCount: number;
  orderNetProfit: number;
  doneOrderCount: number;
  recentReceipts: BentoReceiptItem[];
  topMaterials: BentoMaterialItem[];
};

const SPRING_TAP = { type: "spring" as const, stiffness: 420, damping: 30 };

export function DashboardBento({
  totalSpent,
  receiptCount,
  orderNetProfit,
  doneOrderCount,
  recentReceipts,
  topMaterials,
}: DashboardBentoProps) {
  return (
    <>
      {/* 2-Column Bento Metric Grid (ZERO duplicate figures with Hero) */}
      <m.section
        aria-label="Metrik Utama"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.42, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
        className="mb-6 grid grid-cols-2 gap-3"
      >
        <m.div whileTap={{ scale: 0.97 }} transition={SPRING_TAP}>
          <Link
            href="/expenses"
            className="surface-card block h-full rounded-[26px] p-4"
          >
            <span className="mb-3 flex h-9 w-9 items-center justify-center rounded-2xl bg-piggy-pink/60 text-burgundy">
              <ReceiptText className="h-[18px] w-[18px]" strokeWidth={1.85} />
            </span>
            <p className="text-xs font-medium text-muted-plum">Total Belanja</p>
            <p className="mt-1 text-[19px] font-bold tracking-tight text-burgundy-dark tabular-nums">
              {formatIDR(totalSpent)}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-plum tabular-nums">
              {receiptCount} struk
            </p>
          </Link>
        </m.div>

        <m.div whileTap={{ scale: 0.97 }} transition={SPRING_TAP}>
          <Link
            href="/orders"
            className="surface-card block h-full rounded-[26px] p-4"
          >
            <span className="mb-3 flex h-9 w-9 items-center justify-center rounded-2xl bg-profit-bg text-profit-text">
              <TrendingUp className="h-[18px] w-[18px]" strokeWidth={1.85} />
            </span>
            <p className="text-xs font-medium text-muted-plum">Laba Bersih</p>
            <p
              className={`mt-1 text-[19px] font-bold tracking-tight tabular-nums ${
                orderNetProfit < 0 ? "text-danger-text" : "text-profit-text"
              }`}
            >
              {formatIDR(orderNetProfit)}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-plum tabular-nums">
              {doneOrderCount} order
            </p>
          </Link>
        </m.div>
      </m.section>

      {/* Recent Receipts */}
      <m.section
        aria-label="Belanja Terbaru"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.44, delay: 0.14, ease: [0.22, 1, 0.36, 1] }}
        className="mb-6"
      >
        <div className="mb-2.5 flex items-center justify-between px-1">
          <h2 className="font-serif text-[22px] font-semibold leading-none text-burgundy-dark">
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

        <div className="surface-card overflow-hidden rounded-[26px]">
          {recentReceipts.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-muted-plum">
              Belum ada struk belanja tercatat.
            </p>
          ) : (
            <ul className="divide-y divide-pale-pink/65">
              {recentReceipts.map((receipt) => (
                <li key={receipt.id}>
                  <Link
                    href="/expenses"
                    className="flex min-h-[68px] items-center justify-between gap-3 px-4 py-3.5 transition-colors active:bg-pale-pink/25"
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
      </m.section>

      {/* Top Materials /pcs */}
      <m.section
        aria-label="Katalog Bahan"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.46, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="mb-2.5 flex items-center justify-between px-1">
          <h2 className="font-serif text-[22px] font-semibold leading-none text-burgundy-dark">
            Katalog Bahan
          </h2>
          <Link
            href="/materials"
            className="inline-flex min-h-[44px] items-center gap-0.5 px-1 text-xs font-semibold text-burgundy"
          >
            Semua /pcs
            <ChevronRight className="h-3.5 w-3.5" strokeWidth={2.2} />
          </Link>
        </div>

        <div className="surface-card overflow-hidden rounded-[26px]">
          {topMaterials.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-muted-plum">
              Belum ada data harga bahan per pcs.
            </p>
          ) : (
            <ul className="divide-y divide-pale-pink/65">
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
                    <span className="inline-block rounded-full bg-pale-pink/60 px-2.5 py-0.5 text-[11px] font-semibold text-burgundy tabular-nums">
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
      </m.section>
    </>
  );
}
