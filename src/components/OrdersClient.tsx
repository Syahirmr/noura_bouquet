"use client";

import { AnimatePresence, m } from "framer-motion";
import {
  Calculator,
  Check,
  ChevronDown,
  ClipboardList,
  Loader2,
  Plus,
  Trash2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { formatDateID, formatIDR, getTodayWibIsoDate } from "@/lib/format";
import { BotanicalHeroWatermark } from "./BotanicalMarks";
import { CenterModal } from "./CenterModal";
import { SpringNumber } from "./SpringNumber";

export type OrderStatus = "pending" | "done" | "cancelled";

export type OrderDTO = {
  id: number;
  orderDate: string;
  customerName: string;
  bouquetName: string;
  sellingPrice: number;
  estimatedCogs: number;
  status: OrderStatus;
  notes: string | null;
};

export type HppMaterialOption = {
  id: number;
  name: string;
  unitPrice: number;
  storeName: string;
};

type OrdersClientProps = {
  orders: OrderDTO[];
  materialOptions: HppMaterialOption[];
};

type FilterStatus = "all" | OrderStatus;

type CalcLine = {
  key: string;
  materialId: number;
  name: string;
  unitPrice: number;
  qty: number;
};

const SPRING_TAP = { type: "spring" as const, stiffness: 420, damping: 30 };

const STATUS_META: Record<
  OrderStatus,
  { label: string; pillClass: string; activeBtnClass: string }
> = {
  pending: {
    label: "Pending",
    pillClass: "bg-piggy-pink/55 text-burgundy",
    activeBtnClass: "bg-burgundy text-blush-canvas shadow-sm",
  },
  done: {
    label: "Selesai",
    pillClass: "bg-profit-bg text-profit-text",
    activeBtnClass: "bg-profit-text text-card-white shadow-sm",
  },
  cancelled: {
    label: "Batal",
    pillClass: "bg-danger-bg text-danger-text",
    activeBtnClass: "bg-danger-text text-card-white shadow-sm",
  },
};

function parseNumericInput(raw: string): number {
  const digits = raw.replace(/[^\d]/g, "");
  return digits.length > 0 ? Number(digits) : 0;
}

export function OrdersClient({ orders, materialOptions }: OrdersClientProps) {
  const router = useRouter();
  const [filter, setFilter] = useState<FilterStatus>("all");
  const [busyOrderId, setBusyOrderId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Create modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [orderDate, setOrderDate] = useState(() => getTodayWibIsoDate());
  const [customerName, setCustomerName] = useState("");
  const [bouquetName, setBouquetName] = useState("");
  const [sellingPriceStr, setSellingPriceStr] = useState("");
  const [cogsStr, setCogsStr] = useState("");
  const [status, setStatus] = useState<"pending" | "done">("pending");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Collapsible HPP mini-calculator state
  const [calcOpen, setCalcOpen] = useState(false);
  const [selectedMaterialId, setSelectedMaterialId] = useState<string>(
    materialOptions[0] ? String(materialOptions[0].id) : "",
  );
  const [calcQtyStr, setCalcQtyStr] = useState("1");
  const [calcLines, setCalcLines] = useState<CalcLine[]>([]);

  const resetCreateForm = () => {
    setOrderDate(getTodayWibIsoDate());
    setCustomerName("");
    setBouquetName("");
    setSellingPriceStr("");
    setCogsStr("");
    setStatus("pending");
    setNotes("");
    setCalcOpen(false);
    setCalcLines([]);
    setCalcQtyStr("1");
    setSelectedMaterialId(
      materialOptions[0] ? String(materialOptions[0].id) : "",
    );
    setFormError(null);
  };

  useEffect(() => {
    const handleOpenEvent = () => {
      resetCreateForm();
      setCreateOpen(true);
    };
    window.addEventListener("noura:open-order", handleOpenEvent);

    const params = new URLSearchParams(window.location.search);
    if (params.get("new") === "1") {
      resetCreateForm();
      setCreateOpen(true);
      params.delete("new");
      const nextSearch = params.toString();
      const cleanUrl = nextSearch
        ? `${window.location.pathname}?${nextSearch}`
        : window.location.pathname;
      window.history.replaceState(null, "", cleanUrl);
    }

    return () => {
      window.removeEventListener("noura:open-order", handleOpenEvent);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const summary = useMemo(() => {
    let doneRevenue = 0;
    let doneCogs = 0;
    let doneCount = 0;
    let pendingCount = 0;
    let cancelledCount = 0;

    for (const order of orders) {
      if (order.status === "done") {
        doneRevenue += order.sellingPrice;
        doneCogs += order.estimatedCogs;
        doneCount += 1;
      } else if (order.status === "pending") {
        pendingCount += 1;
      } else {
        cancelledCount += 1;
      }
    }

    return {
      netProfit: doneRevenue - doneCogs,
      revenue: doneRevenue,
      cogs: doneCogs,
      doneCount,
      pendingCount,
      cancelledCount,
    };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    if (filter === "all") return orders;
    return orders.filter((o) => o.status === filter);
  }, [orders, filter]);

  const sellingNum = parseNumericInput(sellingPriceStr);
  const cogsNum = parseNumericInput(cogsStr);
  const previewProfit = sellingNum - cogsNum;

  const calcSubtotal = useMemo(
    () => calcLines.reduce((sum, line) => sum + line.unitPrice * line.qty, 0),
    [calcLines],
  );

  const handleAddCalcLine = () => {
    const matId = Number(selectedMaterialId);
    const mat = materialOptions.find((m) => m.id === matId);
    const qty = parseNumericInput(calcQtyStr);
    if (!mat || qty <= 0) return;

    setCalcLines((prev) => {
      const existing = prev.find((line) => line.materialId === mat.id);
      if (existing) {
        return prev.map((line) =>
          line.materialId === mat.id
            ? { ...line, qty: line.qty + qty }
            : line,
        );
      }
      return [
        ...prev,
        {
          key: `calc-${mat.id}-${Date.now()}`,
          materialId: mat.id,
          name: mat.name,
          unitPrice: mat.unitPrice,
          qty,
        },
      ];
    });
    setCalcQtyStr("1");
  };

  const handleApplyCalcToCogs = () => {
    setCogsStr(String(calcSubtotal));
    setCalcOpen(false);
  };

  const handleCreateSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);

    const trimmedCustomer = customerName.trim();
    const trimmedBouquet = bouquetName.trim();
    if (!trimmedCustomer) {
      setFormError("Nama pelanggan wajib diisi.");
      return;
    }
    if (!trimmedBouquet) {
      setFormError("Nama atau jenis buket wajib diisi.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderDate,
          customerName: trimmedCustomer,
          bouquetName: trimmedBouquet,
          sellingPrice: sellingNum,
          estimatedCogs: cogsNum,
          status,
          notes: notes.trim() || null,
        }),
      });

      const data = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;

      if (!res.ok) {
        setFormError(data?.error ?? "Gagal menyimpan order.");
        return;
      }

      setCreateOpen(false);
      resetCreateForm();
      router.refresh();
    } catch {
      setFormError("Koneksi terganggu. Silakan coba lagi.");
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (orderId: number, nextStatus: OrderStatus) => {
    setBusyOrderId(orderId);
    setActionError(null);
    try {
      const res = await fetch(`/api/orders/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });

      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        setActionError(data?.error ?? "Gagal memperbarui status order.");
        return;
      }

      router.refresh();
    } catch {
      setActionError("Koneksi terganggu. Silakan coba lagi.");
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleDeleteOrder = async (orderId: number) => {
    setBusyOrderId(orderId);
    setActionError(null);
    try {
      const res = await fetch(`/api/orders/${orderId}`, {
        method: "DELETE",
      });

      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        setActionError(data?.error ?? "Gagal menghapus order.");
        return;
      }

      setConfirmDeleteId(null);
      router.refresh();
    } catch {
      setActionError("Koneksi terganggu. Silakan coba lagi.");
    } finally {
      setBusyOrderId(null);
    }
  };

  const filterTabs: { id: FilterStatus; label: string; count: number }[] = [
    { id: "all", label: "Semua", count: orders.length },
    { id: "pending", label: "Pending", count: summary.pendingCount },
    { id: "done", label: "Selesai", count: summary.doneCount },
    { id: "cancelled", label: "Batal", count: summary.cancelledCount },
  ];

  return (
    <>
      {/* Velvet Profit Summary Card */}
      <section className="surface-velvet relative mb-4 overflow-hidden rounded-[28px] p-4.5 text-blush-canvas">
        <BotanicalHeroWatermark className="animate-botanical-sway pointer-events-none absolute -bottom-10 -right-8 h-44 w-44 text-piggy-pink/[0.11]" />

        <div className="relative z-10 flex items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs text-pale-pink/75">
              Laba Bersih ({summary.doneCount} order selesai)
            </p>
            <p
              className={`mt-1 text-[30px] font-bold leading-none tracking-tight ${
                summary.netProfit < 0 ? "text-[#FFB3C1]" : "text-blush-canvas"
              }`}
            >
              <SpringNumber value={summary.netProfit} />
            </p>
          </div>

          <m.button
            type="button"
            whileTap={{ scale: 0.95 }}
            transition={SPRING_TAP}
            onClick={() => {
              resetCreateForm();
              setCreateOpen(true);
            }}
            className="btn-rose-satin inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full px-4 text-xs font-bold text-burgundy-dark"
          >
            <Plus className="h-4 w-4" strokeWidth={2.3} />
            Catat Order
          </m.button>
        </div>

        <div className="relative z-10 mt-3.5 grid grid-cols-2 gap-2.5 rounded-2xl border border-pale-pink/15 bg-blush-canvas/[0.07] px-3.5 py-2.5 backdrop-blur-sm">
          <div>
            <p className="text-[10px] text-pale-pink/65">Omzet Selesai</p>
            <p className="mt-0.5 text-sm font-bold text-blush-canvas tabular-nums">
              {formatIDR(summary.revenue)}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[10px] text-pale-pink/65">Total HPP</p>
            <p className="mt-0.5 text-sm font-bold text-pale-pink tabular-nums">
              {formatIDR(summary.cogs)}
            </p>
          </div>
        </div>
      </section>

      {/* Status Filter Pills */}
      <div className="mb-3.5 flex items-center gap-2 overflow-x-auto pb-1">
        {filterTabs.map((tab) => {
          const active = filter === tab.id;
          return (
            <m.button
              key={tab.id}
              type="button"
              whileTap={{ scale: 0.95 }}
              transition={SPRING_TAP}
              onClick={() => setFilter(tab.id)}
              className={`min-h-[38px] shrink-0 rounded-full px-3.5 text-xs font-semibold tabular-nums transition-colors ${
                active
                  ? "btn-burgundy text-blush-canvas"
                  : "surface-ceramic text-muted-plum"
              }`}
            >
              {tab.label} ({tab.count})
            </m.button>
          );
        })}
      </div>

      {actionError && (
        <p className="mb-3 rounded-2xl bg-danger-bg px-3.5 py-2 text-xs font-medium text-danger-text">
          {actionError}
        </p>
      )}

      {/* Orders List */}
      {filteredOrders.length === 0 ? (
        <section className="surface-ceramic rounded-[26px] p-6 text-center">
          <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-piggy-pink/55 text-burgundy">
            <ClipboardList className="h-6 w-6" strokeWidth={1.8} />
          </span>
          <p className="font-serif text-xl font-semibold text-burgundy-dark">
            {orders.length === 0 ? "Belum ada order buket" : "Tidak ada order di status ini"}
          </p>
          <p className="mt-1 text-xs text-muted-plum">
            {orders.length === 0
              ? "Catat order pelanggan untuk melacak omzet, HPP bahan, dan laba bersih otomatis."
              : "Coba pilih filter status lainnya."}
          </p>
        </section>
      ) : (
        <div className="space-y-3">
          {filteredOrders.map((order) => {
            const netProfit = order.sellingPrice - order.estimatedCogs;
            const meta = STATUS_META[order.status];
            const isBusy = busyOrderId === order.id;

            return (
              <article
                key={order.id}
                className="surface-ceramic rounded-[24px] p-4"
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-burgundy-dark">
                      {order.customerName}
                    </p>
                    <p className="mt-0.5 truncate text-xs font-medium text-burgundy/85">
                      {order.bouquetName}
                    </p>
                    <p className="mt-1 text-[11px] text-muted-plum">
                      {formatDateID(order.orderDate)}
                    </p>
                  </div>

                  <div className="shrink-0 text-right">
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${meta.pillClass}`}
                    >
                      {meta.label}
                    </span>
                    <p
                      className={`mt-1.5 text-xs font-bold tabular-nums ${
                        order.status === "cancelled"
                          ? "text-muted-plum line-through"
                          : netProfit < 0
                            ? "text-danger-text"
                            : "text-profit-text"
                      }`}
                    >
                      Laba {netProfit >= 0 ? "+" : ""}
                      {formatIDR(netProfit)}
                    </p>
                  </div>
                </div>

                {/* Price & HPP strip */}
                <div className="mt-3 grid grid-cols-2 gap-2 rounded-2xl border border-pale-pink/75 bg-blush-canvas/70 px-3 py-2 text-xs">
                  <div>
                    <span className="text-[10px] text-muted-plum">
                      Harga Jual
                    </span>
                    <p className="font-bold text-burgundy-dark tabular-nums">
                      {formatIDR(order.sellingPrice)}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] text-muted-plum">
                      Estimasi HPP
                    </span>
                    <p className="font-semibold text-burgundy-dark tabular-nums">
                      {formatIDR(order.estimatedCogs)}
                    </p>
                  </div>
                </div>

                {order.notes && (
                  <p className="mt-2 text-xs text-muted-plum">
                    Catatan: {order.notes}
                  </p>
                )}

                {/* 1-Tap Status Switcher & Delete Confirmation */}
                <div className="mt-3 flex items-center justify-between gap-2 border-t border-burgundy/[0.07] pt-3">
                  {confirmDeleteId === order.id ? (
                    <div className="flex w-full items-center gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setConfirmDeleteId(null)}
                        className="min-h-[40px] flex-1 rounded-xl border border-pale-pink bg-card-white text-xs font-semibold text-burgundy-dark"
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleDeleteOrder(order.id)}
                        className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-danger-text text-xs font-semibold text-card-white disabled:opacity-60"
                      >
                        {isBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                        Hapus Order
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="grid flex-1 grid-cols-3 gap-1 rounded-xl border border-pale-pink/80 bg-blush-canvas p-1">
                        {(["pending", "done", "cancelled"] as const).map(
                          (st) => {
                            const active = order.status === st;
                            return (
                              <button
                                key={st}
                                type="button"
                                disabled={isBusy || active}
                                onClick={() =>
                                  void handleStatusChange(order.id, st)
                                }
                                className={`min-h-[34px] rounded-lg text-[11px] font-semibold transition-colors disabled:opacity-90 ${
                                  active
                                    ? STATUS_META[st].activeBtnClass
                                    : "text-muted-plum hover:text-burgundy-dark"
                                }`}
                              >
                                {STATUS_META[st].label}
                              </button>
                            );
                          },
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setConfirmDeleteId(order.id)}
                        aria-label={`Hapus order ${order.customerName}`}
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-danger-text/20 bg-danger-bg/60 text-danger-text active:bg-danger-bg disabled:opacity-50"
                      >
                        {isBusy ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Trash2 className="h-4 w-4" strokeWidth={1.9} />
                        )}
                      </button>
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Portaled Catat Order Modal */}
      <CenterModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Catat Order Buket"
        subtitle="Laba bersih dihitung otomatis dari Harga Jual − HPP"
      >
        <form onSubmit={handleCreateSubmit} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label
                htmlFor="ord-date"
                className="mb-1 block text-xs font-semibold text-burgundy-dark"
              >
                Tanggal Order
              </label>
              <input
                id="ord-date"
                type="date"
                required
                value={orderDate}
                onChange={(e) => setOrderDate(e.target.value)}
                className="h-11 w-full rounded-2xl border border-pale-pink bg-blush-canvas/80 px-3 text-xs font-medium text-burgundy-dark outline-none focus:border-rose-gold focus:bg-card-white"
              />
            </div>

            <div>
              <span className="mb-1 block text-xs font-semibold text-burgundy-dark">
                Status Awal
              </span>
              <div className="grid h-11 grid-cols-2 gap-1 rounded-2xl border border-pale-pink bg-blush-canvas/80 p-1">
                {(
                  [
                    { id: "pending", label: "Pending" },
                    { id: "done", label: "Selesai" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setStatus(item.id)}
                    className={`rounded-xl text-xs font-semibold transition-colors ${
                      status === item.id
                        ? item.id === "done"
                          ? "bg-profit-text text-card-white"
                          : "bg-burgundy text-blush-canvas"
                        : "text-muted-plum"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label
              htmlFor="ord-customer"
              className="mb-1 block text-xs font-semibold text-burgundy-dark"
            >
              Nama Pelanggan
            </label>
            <input
              id="ord-customer"
              type="text"
              required
              maxLength={80}
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Misal: Kak Nadya"
              className="h-11 w-full rounded-2xl border border-pale-pink bg-blush-canvas/80 px-3.5 text-sm text-burgundy-dark outline-none placeholder:text-muted-plum/60 focus:border-rose-gold focus:bg-card-white"
            />
          </div>

          <div>
            <label
              htmlFor="ord-bouquet"
              className="mb-1 block text-xs font-semibold text-burgundy-dark"
            >
              Nama / Jenis Buket
            </label>
            <input
              id="ord-bouquet"
              type="text"
              required
              maxLength={100}
              value={bouquetName}
              onChange={(e) => setBouquetName(e.target.value)}
              placeholder="Misal: Pipe Cleaner Rose Pastel 5 Tangkai"
              className="h-11 w-full rounded-2xl border border-pale-pink bg-blush-canvas/80 px-3.5 text-sm text-burgundy-dark outline-none placeholder:text-muted-plum/60 focus:border-rose-gold focus:bg-card-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label
                htmlFor="ord-price"
                className="mb-1 block text-xs font-semibold text-burgundy-dark"
              >
                Harga Jual (Rp)
              </label>
              <input
                id="ord-price"
                type="text"
                inputMode="numeric"
                required
                value={sellingPriceStr}
                onChange={(e) =>
                  setSellingPriceStr(e.target.value.replace(/[^\d]/g, ""))
                }
                placeholder="45000"
                className="h-11 w-full rounded-2xl border border-pale-pink bg-blush-canvas/80 px-3.5 text-sm font-semibold text-burgundy-dark tabular-nums outline-none placeholder:font-normal placeholder:text-muted-plum/60 focus:border-rose-gold focus:bg-card-white"
              />
            </div>

            <div>
              <label
                htmlFor="ord-cogs"
                className="mb-1 block text-xs font-semibold text-burgundy-dark"
              >
                Estimasi HPP (Rp)
              </label>
              <input
                id="ord-cogs"
                type="text"
                inputMode="numeric"
                required
                value={cogsStr}
                onChange={(e) =>
                  setCogsStr(e.target.value.replace(/[^\d]/g, ""))
                }
                placeholder="15000"
                className="h-11 w-full rounded-2xl border border-pale-pink bg-blush-canvas/80 px-3.5 text-sm font-semibold text-burgundy-dark tabular-nums outline-none placeholder:font-normal placeholder:text-muted-plum/60 focus:border-rose-gold focus:bg-card-white"
              />
            </div>
          </div>

          {/* Optional Collapsible HPP Mini-Calculator */}
          {materialOptions.length > 0 && (
            <div className="rounded-2xl border border-pale-pink/90 bg-blush-canvas/70">
              <button
                type="button"
                onClick={() => setCalcOpen((prev) => !prev)}
                aria-expanded={calcOpen}
                className="flex min-h-[44px] w-full items-center justify-between gap-2 px-3.5 text-xs font-semibold text-burgundy"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Calculator className="h-4 w-4" strokeWidth={1.9} />
                  Hitung HPP dari Bahan /pcs
                </span>
                <ChevronDown
                  className={`h-4 w-4 transition-transform duration-200 ${
                    calcOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              <AnimatePresence initial={false}>
                {calcOpen && (
                  <m.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.2 }}
                    className="overflow-hidden border-t border-pale-pink/75"
                  >
                    <div className="space-y-2.5 p-3">
                      <div className="grid grid-cols-12 gap-1.5">
                        <select
                          value={selectedMaterialId}
                          onChange={(e) =>
                            setSelectedMaterialId(e.target.value)
                          }
                          aria-label="Pilih bahan"
                          className="col-span-7 h-10 rounded-xl border border-pale-pink bg-card-white px-2.5 text-xs text-burgundy-dark outline-none focus:border-rose-gold"
                        >
                          {materialOptions.map((mat) => (
                            <option key={mat.id} value={mat.id}>
                              {mat.name} ({formatIDR(mat.unitPrice)}/pcs)
                            </option>
                          ))}
                        </select>

                        <input
                          type="text"
                          inputMode="numeric"
                          value={calcQtyStr}
                          onChange={(e) =>
                            setCalcQtyStr(e.target.value.replace(/[^\d]/g, ""))
                          }
                          aria-label="Jumlah pcs dipakai"
                          placeholder="Qty"
                          className="col-span-2 h-10 rounded-xl border border-pale-pink bg-card-white px-2 text-center text-xs font-semibold text-burgundy-dark tabular-nums outline-none focus:border-rose-gold"
                        />

                        <button
                          type="button"
                          onClick={handleAddCalcLine}
                          className="col-span-3 flex h-10 items-center justify-center rounded-xl bg-burgundy text-xs font-semibold text-blush-canvas active:scale-95"
                        >
                          Tambah
                        </button>
                      </div>

                      {calcLines.length > 0 && (
                        <ul className="space-y-1.5 rounded-xl border border-pale-pink/70 bg-card-white p-2.5 text-xs">
                          {calcLines.map((line) => (
                            <li
                              key={line.key}
                              className="flex items-center justify-between gap-2"
                            >
                              <span className="min-w-0 truncate text-burgundy-dark tabular-nums">
                                {line.qty} × {line.name}{" "}
                                <span className="text-muted-plum">
                                  @ {formatIDR(line.unitPrice)}
                                </span>
                              </span>
                              <div className="flex shrink-0 items-center gap-1.5">
                                <span className="font-semibold text-burgundy-dark tabular-nums">
                                  {formatIDR(line.unitPrice * line.qty)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setCalcLines((prev) =>
                                      prev.filter((l) => l.key !== line.key),
                                    )
                                  }
                                  aria-label={`Hapus ${line.name}`}
                                  className="text-danger-text/80"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}

                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <span className="text-xs font-semibold text-burgundy-dark tabular-nums">
                          Subtotal: {formatIDR(calcSubtotal)}
                        </span>
                        <button
                          type="button"
                          disabled={calcSubtotal === 0}
                          onClick={handleApplyCalcToCogs}
                          className="min-h-[36px] rounded-full bg-piggy-pink/75 px-3.5 text-[11px] font-bold text-burgundy disabled:opacity-40"
                        >
                          Terapkan ke HPP
                        </button>
                      </div>
                    </div>
                  </m.div>
                )}
              </AnimatePresence>
            </div>
          )}

          <div>
            <label
              htmlFor="ord-notes"
              className="mb-1 block text-xs font-semibold text-burgundy-dark"
            >
              Catatan (Opsional)
            </label>
            <input
              id="ord-notes"
              type="text"
              maxLength={200}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Request warna pita, kartu ucapan, dll."
              className="h-11 w-full rounded-2xl border border-pale-pink bg-blush-canvas/80 px-3.5 text-sm text-burgundy-dark outline-none placeholder:text-muted-plum/60 focus:border-rose-gold focus:bg-card-white"
            />
          </div>

          {/* Live Net Profit Preview */}
          <div className="flex items-center justify-between rounded-2xl border border-pale-pink/90 bg-blush-canvas px-4 py-3">
            <span className="text-xs font-medium text-muted-plum">
              Estimasi Laba Bersih
            </span>
            <span
              className={`text-base font-bold tabular-nums ${
                previewProfit < 0 ? "text-danger-text" : "text-profit-text"
              }`}
            >
              {previewProfit >= 0 ? "+" : ""}
              {formatIDR(previewProfit)}
            </span>
          </div>

          {formError && (
            <p className="rounded-2xl bg-danger-bg px-3.5 py-2 text-xs font-medium text-danger-text">
              {formError}
            </p>
          )}

          <m.button
            type="submit"
            whileTap={{ scale: 0.97 }}
            transition={SPRING_TAP}
            disabled={saving}
            className="btn-burgundy flex h-12 w-full items-center justify-center gap-2 rounded-2xl px-4 text-sm font-semibold text-card-white disabled:opacity-60"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Check className="h-4 w-4" strokeWidth={2.2} />
            )}
            Simpan Order
          </m.button>
        </form>
      </CenterModal>
    </>
  );
}
