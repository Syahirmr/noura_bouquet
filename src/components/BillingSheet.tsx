"use client";

import { m } from "framer-motion";
import {
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  Loader2,
  MessageCircle,
  Phone,
  Sparkles,
} from "lucide-react";
import { useMemo, useState } from "react";
import { formatIDR } from "@/lib/format";
import {
  buildBillingWhatsAppMessage,
  buildWhatsAppUrl,
  formatPickupLabel,
  getTodayWibIso,
  groupUnpaidOrdersByCustomer,
  type OrderBillingInput,
  type PickupBucket,
} from "@/lib/po-utils";
import { CenterModal } from "./CenterModal";
import { ConfirmActionModal } from "./ConfirmActionModal";

type PendingBillingMarkPaid = {
  orderId: number;
  customerName: string;
  bouquetName: string;
  dpAmount: number;
  remainingBalance: number;
};

type BillingSheetProps = {
  orders: OrderBillingInput[];
  studioName?: string;
  todayWib?: string;
  isOpen: boolean;
  onClose: () => void;
  onMarkOrderPaid: (orderId: number) => Promise<void>;
};

const SPRING_TAP = { type: "spring" as const, stiffness: 420, damping: 30 };

const BUCKET_BADGE: Partial<
  Record<PickupBucket, { label: string; className: string }>
> = {
  overdue: {
    label: "Terlewat",
    className: "bg-danger-bg text-danger-text",
  },
  today: {
    label: "Ambil Hari Ini",
    className: "bg-amber-100 text-amber-800",
  },
  tomorrow: {
    label: "Ambil Besok",
    className: "bg-pale-pink/70 text-burgundy",
  },
};

export function BillingSheet({
  orders,
  studioName = "Noura Bouquet",
  todayWib,
  isOpen,
  onClose,
  onMarkOrderPaid,
}: BillingSheetProps) {
  const effectiveToday = todayWib ?? getTodayWibIso();
  const [expandedPreviewKey, setExpandedPreviewKey] = useState<string | null>(
    null,
  );
  const [copiedGroupKey, setCopiedGroupKey] = useState<string | null>(null);
  const [markingOrderId, setMarkingOrderId] = useState<number | null>(null);
  const [pendingMarkPaid, setPendingMarkPaid] =
    useState<PendingBillingMarkPaid | null>(null);
  const [error, setError] = useState<string | null>(null);

  const groups = useMemo(
    () => groupUnpaidOrdersByCustomer(orders, effectiveToday),
    [orders, effectiveToday],
  );

  const totals = useMemo(() => {
    let remaining = 0;
    let orderCount = 0;
    for (const g of groups) {
      remaining += g.totalRemaining;
      orderCount += g.orders.length;
    }
    return {
      remaining,
      orderCount,
      customerCount: groups.length,
    };
  }, [groups]);

  const handleCopyMessage = async (groupKey: string, message: string) => {
    setError(null);
    try {
      await navigator.clipboard.writeText(message);
      setCopiedGroupKey(groupKey);
      window.setTimeout(() => {
        setCopiedGroupKey((prev) => (prev === groupKey ? null : prev));
      }, 2000);
    } catch {
      setError("Gagal menyalin teks. Cek izin clipboard browser.");
    }
  };

  const handleMarkPaid = async (orderId: number) => {
    if (markingOrderId !== null) return;
    setMarkingOrderId(orderId);
    setError(null);
    try {
      await onMarkOrderPaid(orderId);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal menandai order lunas.",
      );
    } finally {
      setMarkingOrderId(null);
    }
  };

  return (
    <>
      <CenterModal
        open={isOpen}
        onClose={onClose}
        title="Tagihan PO & WhatsApp"
        subtitle="Gabung tagihan per pelanggan dan kirim 1-tap ke WhatsApp"
      >
      <div className="space-y-4">
        {/* Top Summary Card */}
        <div className="surface-velvet relative overflow-hidden rounded-2xl p-4 text-[var(--theme-on-primary)]">
          <p className="text-[11px] font-medium text-[var(--theme-on-primary)]/80">
            Total Sisa Tagihan PO
          </p>
          <p className="mt-1 text-2xl font-bold leading-tight tracking-tight tabular-nums sm:text-[28px]">
            {formatIDR(totals.remaining)}
          </p>
          <div className="mt-2.5 flex items-center gap-3 border-t border-white/18 pt-2 text-[11px] text-[var(--theme-on-primary)]/85 tabular-nums">
            <span>
              <strong className="font-bold text-[var(--theme-on-primary)]">
                {totals.customerCount}
              </strong>{" "}
              pelanggan
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="font-bold text-[var(--theme-on-primary)]">
                {totals.orderCount}
              </strong>{" "}
              PO belum lunas
            </span>
          </div>
        </div>

        {error && (
          <p className="rounded-2xl bg-danger-bg px-3.5 py-2 text-xs font-medium text-danger-text">
            {error}
          </p>
        )}

        {/* Empty State vs Customer Billing Groups */}
        {groups.length === 0 ? (
          <div className="rounded-2xl border border-profit-text/20 bg-profit-bg/65 p-6 text-center">
            <span className="mx-auto mb-2.5 flex h-11 w-11 items-center justify-center rounded-2xl bg-card-white text-profit-text shadow-xs">
              <CheckCircle2 className="h-6 w-6" strokeWidth={2} />
            </span>
            <p className="font-serif text-xl font-semibold text-burgundy-dark">
              Semua tagihan PO sudah lunas!
            </p>
            <p className="mt-1 text-xs text-muted-plum">
              Tidak ada sisa pembayaran pelanggan yang tertunda saat ini.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {groups.map((group) => {
              const message = buildBillingWhatsAppMessage(
                group,
                studioName,
                effectiveToday,
              );
              const waUrl = buildWhatsAppUrl(message, group.customerPhone);
              const isCopied = copiedGroupKey === group.groupKey;
              const isPreviewOpen = expandedPreviewKey === group.groupKey;
              const urgencyBadge = BUCKET_BADGE[group.earliestBucket];
              const singleOrder =
                group.orders.length === 1 ? group.orders[0] : null;

              return (
                <article
                  key={group.groupKey}
                  className="rounded-2xl border border-pale-pink/90 bg-blush-canvas/75 p-3.5"
                >
                  {/* Customer Header */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="break-words text-sm font-bold text-burgundy-dark">
                          {group.customerName}
                        </h3>
                        {group.orders.length > 1 && (
                          <span className="rounded-full bg-pale-pink/75 px-2 py-0.5 text-[10px] font-bold text-burgundy tabular-nums">
                            {group.orders.length} PO digabung
                          </span>
                        )}
                        {urgencyBadge && (
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${urgencyBadge.className}`}
                          >
                            {urgencyBadge.label}
                          </span>
                        )}
                      </div>

                      {group.customerPhone && (
                        <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-muted-plum tabular-nums">
                          <Phone className="h-3 w-3" strokeWidth={2} />
                          {group.customerPhone}
                        </p>
                      )}
                    </div>

                    <div className="shrink-0 text-right">
                      <p className="text-[10px] font-medium text-muted-plum">
                        Sisa Tagihan
                      </p>
                      <p className="text-sm font-bold text-burgundy tabular-nums">
                        {formatIDR(group.totalRemaining)}
                      </p>
                    </div>
                  </div>

                  {/* Itemized Unpaid/DP Orders */}
                  <ul className="mt-2.5 space-y-1.5">
                    {group.orders.map((ord) => {
                      const isMarking = markingOrderId === ord.id;
                      return (
                        <li
                          key={ord.id}
                          className="rounded-xl border border-pale-pink/80 bg-card-white px-3 py-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-semibold text-burgundy-dark">
                                {ord.bouquetName}
                              </p>
                              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] text-muted-plum tabular-nums">
                                {ord.pickupDate && (
                                  <span className="inline-flex items-center gap-1">
                                    <Clock className="h-3 w-3" />
                                    {formatPickupLabel(
                                      ord.pickupDate,
                                      ord.pickupTime,
                                      effectiveToday,
                                    )}
                                  </span>
                                )}
                                <span>Total {formatIDR(ord.totalAmount)}</span>
                                {ord.dpAmount > 0 && (
                                  <span className="font-semibold text-amber-800">
                                    DP {formatIDR(ord.dpAmount)}
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="flex shrink-0 flex-col items-end gap-1">
                              <span className="text-xs font-bold text-danger-text tabular-nums">
                                Sisa {formatIDR(ord.remainingBalance)}
                              </span>
                              {group.orders.length > 1 && (
                                <button
                                  type="button"
                                  disabled={markingOrderId !== null}
                                  onClick={() =>
                                    setPendingMarkPaid({
                                      orderId: ord.id,
                                      customerName: group.customerName,
                                      bouquetName: ord.bouquetName,
                                      dpAmount: ord.dpAmount,
                                      remainingBalance: ord.remainingBalance,
                                    })
                                  }
                                  className="inline-flex min-h-[26px] items-center gap-1 rounded-full border border-profit-text/25 bg-profit-bg px-2.5 text-[10px] font-bold text-profit-text transition-transform duration-150 active:scale-[0.97] disabled:opacity-50"
                                >
                                  {isMarking ? (
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                  ) : (
                                    <Check className="h-3 w-3" strokeWidth={2.5} />
                                  )}
                                  Lunas
                                </button>
                              )}
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>

                  {/* Collapsible WhatsApp Message Preview */}
                  <div className="mt-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedPreviewKey(
                          isPreviewOpen ? null : group.groupKey,
                        )
                      }
                      aria-expanded={isPreviewOpen}
                      className="flex min-h-[30px] w-full items-center justify-between gap-2 rounded-xl px-2 text-[11px] font-semibold text-muted-plum hover:text-burgundy-dark"
                    >
                      <span className="inline-flex items-center gap-1">
                        <Sparkles className="h-3 w-3 text-burgundy" />
                        Pratinjau pesan WhatsApp
                      </span>
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform duration-200 ${
                          isPreviewOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>

                    {isPreviewOpen && (
                      <pre className="mt-1 whitespace-pre-wrap rounded-xl border border-pale-pink/80 bg-card-white p-3 font-sans text-[11px] leading-relaxed text-burgundy-dark">
                        {message}
                      </pre>
                    )}
                  </div>

                  {/* 3 Clean Actions per Customer */}
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-pale-pink/75 pt-2.5">
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-burgundy inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold"
                    >
                      <MessageCircle className="h-3.5 w-3.5" strokeWidth={2.1} />
                      Kirim WA
                    </a>

                    <m.button
                      type="button"
                      whileTap={{ scale: 0.96 }}
                      transition={SPRING_TAP}
                      onClick={() =>
                        void handleCopyMessage(group.groupKey, message)
                      }
                      className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-pale-pink bg-card-white px-3 text-xs font-semibold text-burgundy-dark"
                    >
                      {isCopied ? (
                        <Check
                          className="h-3.5 w-3.5 text-profit-text"
                          strokeWidth={2.4}
                        />
                      ) : (
                        <Copy className="h-3.5 w-3.5" strokeWidth={2} />
                      )}
                      {isCopied ? "Tersalin!" : "Salin Teks"}
                    </m.button>

                    {singleOrder && (
                      <m.button
                        type="button"
                        whileTap={{ scale: 0.96 }}
                        transition={SPRING_TAP}
                        disabled={markingOrderId !== null}
                        onClick={() =>
                          setPendingMarkPaid({
                            orderId: singleOrder.id,
                            customerName: group.customerName,
                            bouquetName: singleOrder.bouquetName,
                            dpAmount: singleOrder.dpAmount,
                            remainingBalance: singleOrder.remainingBalance,
                          })
                        }
                        className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1 rounded-xl border border-profit-text/25 bg-profit-bg px-3 text-xs font-bold text-profit-text transition-transform duration-150 active:scale-[0.97] disabled:opacity-55"
                      >
                        {markingOrderId === singleOrder.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Check className="h-3.5 w-3.5" strokeWidth={2.4} />
                        )}
                        Tandai Lunas
                      </m.button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </CenterModal>

      <ConfirmActionModal
        isOpen={pendingMarkPaid !== null}
        onClose={() => setPendingMarkPaid(null)}
        onConfirm={async () => {
          if (!pendingMarkPaid) return;
          await handleMarkPaid(pendingMarkPaid.orderId);
          setPendingMarkPaid(null);
        }}
        title="Tandai Tagihan PO Lunas?"
        tone="emerald"
        details={
          pendingMarkPaid
            ? [
                { label: "Pelanggan", value: pendingMarkPaid.customerName },
                { label: "Nama Buket", value: pendingMarkPaid.bouquetName },
                {
                  label: "DP Tercatat",
                  value:
                    pendingMarkPaid.dpAmount > 0
                      ? formatIDR(pendingMarkPaid.dpAmount)
                      : "Rp0",
                },
                {
                  label: "Sisa Tagihan",
                  value: formatIDR(pendingMarkPaid.remainingBalance),
                  highlight: true,
                },
              ]
            : []
        }
        impactNote="Pembayaran order ini akan dicatat Lunas dan otomatis dihapus dari daftar tagihan aktif."
        confirmLabel="Ya, Tandai Lunas"
        isLoading={
          pendingMarkPaid !== null &&
          markingOrderId === pendingMarkPaid.orderId
        }
      />
    </>
  );
}
