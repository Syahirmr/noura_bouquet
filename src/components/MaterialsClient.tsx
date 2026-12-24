"use client";

import { m } from "framer-motion";
import {
  AlertTriangle,
  Check,
  Loader2,
  Package,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { formatIDR } from "@/lib/format";
import {
  formatQty,
  inferInventoryCategory,
  inferInventoryUnit,
  INVENTORY_CATEGORY_LABELS,
  INVENTORY_CATEGORY_LIST,
  INVENTORY_UNIT_SHORT,
  INVENTORY_UNITS,
  roundQty,
  type InventoryCategory,
  type InventoryUnit,
} from "@/lib/inventory";
import { BotanicalHeroWatermark } from "./BotanicalMarks";
import { CenterModal } from "./CenterModal";

export type InventoryItemDTO = {
  id: number;
  name: string;
  category: InventoryCategory;
  unit: InventoryUnit;
  stockQty: number;
  minStock: number;
  unitPrice: number;
  lastPurchaseTotal: number;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
};

type CategoryFilter = "all" | InventoryCategory;
type StatusFilterMode = "all" | "low" | "newest" | "most";

const STATUS_MODES: { id: StatusFilterMode; label: string }[] = [
  { id: "all", label: "Semua" },
  { id: "low", label: "Habis / Menipis" },
  { id: "newest", label: "Baru Ditambah" },
  { id: "most", label: "Terbanyak" },
];

const QUICK_DELTAS = [-1, -0.5, 0.5, 1, 10] as const;
const SPRING_TAP = { type: "spring" as const, stiffness: 420, damping: 30 };

function parseIntInput(raw: string): number {
  const digits = raw.replace(/[^\d]/g, "");
  return digits.length > 0 ? Number(digits) : 0;
}

function parseDecimalInput(raw: string): number {
  const normalized = raw.replace(",", ".").replace(/[^0-9.]/g, "");
  const parts = normalized.split(".");
  const clean =
    parts.length > 1 ? `${parts[0]}.${parts.slice(1).join("")}` : normalized;
  const parsed = Number(clean);
  return Number.isFinite(parsed) && parsed >= 0 ? roundQty(parsed) : 0;
}

function sanitizeDecimalTyping(raw: string): string {
  const cleaned = raw.replace(",", ".").replace(/[^0-9.]/g, "");
  const dotIdx = cleaned.indexOf(".");
  if (dotIdx === -1) return cleaned;
  return (
    cleaned.slice(0, dotIdx + 1) +
    cleaned.slice(dotIdx + 1).replace(/\./g, "").slice(0, 2)
  );
}

export function MaterialsClient({ items }: { items: InventoryItemDTO[] }) {
  const router = useRouter();

  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("all");
  const [statusMode, setStatusMode] = useState<StatusFilterMode>("all");

  // Create Modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [cName, setCName] = useState("");
  const [cCategory, setCCategory] = useState<InventoryCategory>("bunga");
  const [cCategoryTouched, setCCategoryTouched] = useState(false);
  const [cUnit, setCUnit] = useState<InventoryUnit>("pcs");
  const [cUnitTouched, setCUnitTouched] = useState(false);
  const [cStockStr, setCStockStr] = useState("10");
  const [cMinStockStr, setCMinStockStr] = useState("5");
  const [cTotalStr, setCTotalStr] = useState("");
  const [cUnitPriceStr, setCUnitPriceStr] = useState("");
  const [cUnitPriceManual, setCUnitPriceManual] = useState(false);
  const [cNotes, setCNotes] = useState("");
  const [cSaving, setCSaving] = useState(false);
  const [cError, setCError] = useState<string | null>(null);

  // Manage/Edit Modal state
  const [editingItem, setEditingItem] = useState<InventoryItemDTO | null>(null);
  const [eName, setEName] = useState("");
  const [eCategory, setECategory] = useState<InventoryCategory>("lainnya");
  const [eUnit, setEUnit] = useState<InventoryUnit>("pcs");
  const [eStockStr, setEStockStr] = useState("0");
  const [eMinStockStr, setEMinStockStr] = useState("5");
  const [eTotalStr, setETotalStr] = useState("0");
  const [eUnitPriceStr, setEUnitPriceStr] = useState("0");
  const [eNotes, setENotes] = useState("");
  const [eSaving, setESaving] = useState(false);
  const [eAdjusting, setEAdjusting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [eDeleting, setEDeleting] = useState(false);
  const [eError, setEError] = useState<string | null>(null);

  const resetCreateForm = () => {
    setCName("");
    setCCategory("bunga");
    setCCategoryTouched(false);
    setCUnit("pcs");
    setCUnitTouched(false);
    setCStockStr("10");
    setCMinStockStr("5");
    setCTotalStr("");
    setCUnitPriceStr("");
    setCUnitPriceManual(false);
    setCNotes("");
    setCError(null);
  };

  const openEditModal = (item: InventoryItemDTO) => {
    setEditingItem(item);
    setEName(item.name);
    setECategory(item.category);
    setEUnit(item.unit);
    setEStockStr(String(roundQty(item.stockQty)));
    setEMinStockStr(String(roundQty(item.minStock)));
    setETotalStr(String(item.lastPurchaseTotal));
    setEUnitPriceStr(String(item.unitPrice));
    setENotes(item.notes ?? "");
    setConfirmDelete(false);
    setEError(null);
  };

  const summary = useMemo(() => {
    let emptyCount = 0;
    let lowCount = 0;
    for (const item of items) {
      if (item.stockQty <= 0) {
        emptyCount += 1;
      } else if (item.stockQty <= item.minStock) {
        lowCount += 1;
      }
    }
    return {
      totalKinds: items.length,
      emptyCount,
      lowCount,
      alertCount: emptyCount + lowCount,
    };
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = items.filter((item) => {
      if (categoryFilter !== "all" && item.category !== categoryFilter) {
        return false;
      }
      if (statusMode === "low" && item.stockQty > item.minStock) {
        return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        INVENTORY_CATEGORY_LABELS[item.category].toLowerCase().includes(q)
      );
    });

    if (statusMode === "newest") {
      return [...list].sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
    }

    if (statusMode === "most") {
      return [...list].sort((a, b) => b.stockQty - a.stockQty);
    }

    if (statusMode === "low") {
      return [...list].sort((a, b) => a.stockQty - b.stockQty);
    }

    return list;
  }, [items, query, categoryFilter, statusMode]);

  // Live auto-calculated unit price for Create modal
  const cStockNum = parseDecimalInput(cStockStr);
  const cTotalNum = parseIntInput(cTotalStr);
  const cAutoUnitPrice =
    cStockNum > 0 ? Math.round(cTotalNum / cStockNum) : 0;
  const cEffectiveUnitPrice = cUnitPriceManual
    ? parseIntInput(cUnitPriceStr)
    : cAutoUnitPrice;

  const handleCreateNameChange = (val: string) => {
    setCName(val);
    if (val.trim().length >= 2) {
      if (!cCategoryTouched) setCCategory(inferInventoryCategory(val));
      if (!cUnitTouched) setCUnit(inferInventoryUnit(val));
    }
  };

  const handleCreateSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setCError(null);

    const trimmedName = cName.trim();
    if (!trimmedName) {
      setCError("Nama bahan wajib diisi.");
      return;
    }

    setCSaving(true);
    try {
      const res = await fetch("/api/inventory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmedName,
          category: cCategory,
          unit: cUnit,
          stockQty: cStockNum,
          minStock: parseDecimalInput(cMinStockStr),
          lastPurchaseTotal: cTotalNum,
          unitPrice: cEffectiveUnitPrice,
          notes: cNotes.trim() || null,
        }),
      });

      const data = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;

      if (!res.ok) {
        setCError(data?.error ?? "Gagal menambah stok bahan.");
        return;
      }

      setCreateOpen(false);
      resetCreateForm();
      router.refresh();
    } catch {
      setCError("Koneksi terganggu. Silakan coba lagi.");
    } finally {
      setCSaving(false);
    }
  };

  const handleQuickAdjust = async (delta: number) => {
    if (!editingItem || eAdjusting || eSaving) return;
    setEAdjusting(true);
    setEError(null);
    try {
      const res = await fetch(`/api/inventory/${editingItem.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ adjustDelta: delta }),
      });

      const data = (await res.json().catch(() => null)) as {
        item?: InventoryItemDTO;
        error?: string;
      } | null;

      if (!res.ok || !data?.item) {
        setEError(data?.error ?? "Gagal mengubah jumlah stok.");
        return;
      }

      setEditingItem(data.item);
      setEStockStr(String(roundQty(data.item.stockQty)));
      router.refresh();
    } catch {
      setEError("Koneksi terganggu. Silakan coba lagi.");
    } finally {
      setEAdjusting(false);
    }
  };

  const handleEditSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editingItem) return;
    setEError(null);

    const trimmedName = eName.trim();
    if (!trimmedName) {
      setEError("Nama bahan wajib diisi.");
      return;
    }

    setESaving(true);
    try {
      const res = await fetch(`/api/inventory/${editingItem.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmedName,
          category: eCategory,
          unit: eUnit,
          stockQty: parseDecimalInput(eStockStr),
          minStock: parseDecimalInput(eMinStockStr),
          lastPurchaseTotal: parseIntInput(eTotalStr),
          unitPrice: parseIntInput(eUnitPriceStr),
          notes: eNotes.trim() || null,
        }),
      });

      const data = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;

      if (!res.ok) {
        setEError(data?.error ?? "Gagal menyimpan perubahan stok.");
        return;
      }

      setEditingItem(null);
      router.refresh();
    } catch {
      setEError("Koneksi terganggu. Silakan coba lagi.");
    } finally {
      setESaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editingItem) return;
    setEDeleting(true);
    setEError(null);
    try {
      const res = await fetch(`/api/inventory/${editingItem.id}`, {
        method: "DELETE",
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;

      if (!res.ok) {
        setEError(data?.error ?? "Gagal menghapus item stok.");
        return;
      }

      setEditingItem(null);
      setConfirmDelete(false);
      router.refresh();
    } catch {
      setEError("Koneksi terganggu. Silakan coba lagi.");
    } finally {
      setEDeleting(false);
    }
  };

  return (
    <>
      {/* Velvet Inventory Summary Bar */}
      <section className="surface-velvet relative mb-4 overflow-hidden rounded-[28px] p-4.5 text-blush-canvas">
        <BotanicalHeroWatermark className="animate-botanical-sway pointer-events-none absolute -bottom-10 -right-8 h-44 w-44 text-piggy-pink/[0.11]" />

        <div className="relative z-10 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs text-pale-pink/75">Total Inventori Studio</p>
            <p className="mt-1 text-[28px] font-bold leading-none tracking-tight text-blush-canvas tabular-nums">
              {summary.totalKinds} Jenis
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {summary.alertCount > 0 ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#FF94A8]/20 px-2.5 py-0.5 text-[11px] font-semibold text-[#FFD5DD] tabular-nums">
                  <AlertTriangle className="h-3 w-3" />
                  {summary.alertCount} menipis / habis
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#8DE0B4]/20 px-2.5 py-0.5 text-[11px] font-semibold text-[#C9F5DD]">
                  <Check className="h-3 w-3" />
                  Semua stok aman
                </span>
              )}
            </div>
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
            Tambah Stok
          </m.button>
        </div>
      </section>

      {/* Instant Search Bar */}
      <div className="surface-ceramic relative mb-3 flex items-center rounded-[22px] px-3.5">
        <Search className="h-4 w-4 shrink-0 text-rose-gold" strokeWidth={2} />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Cari nama bahan..."
          aria-label="Cari nama bahan"
          className="h-11 w-full bg-transparent px-3 text-sm text-burgundy-dark outline-none placeholder:text-muted-plum/65"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            aria-label="Hapus pencarian"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted-plum active:bg-pale-pink/40"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Category Filter Pills */}
      <div className="mb-2.5 flex items-center gap-1.5 overflow-x-auto pb-1">
        <m.button
          type="button"
          whileTap={{ scale: 0.95 }}
          transition={SPRING_TAP}
          onClick={() => setCategoryFilter("all")}
          className={`min-h-[36px] shrink-0 rounded-full px-3.5 text-xs font-semibold transition-colors ${
            categoryFilter === "all"
              ? "btn-burgundy text-blush-canvas"
              : "surface-ceramic text-muted-plum"
          }`}
        >
          Semua
        </m.button>
        {INVENTORY_CATEGORY_LIST.map((cat) => {
          const active = categoryFilter === cat;
          return (
            <m.button
              key={cat}
              type="button"
              whileTap={{ scale: 0.95 }}
              transition={SPRING_TAP}
              onClick={() => setCategoryFilter(cat)}
              className={`min-h-[36px] shrink-0 rounded-full px-3.5 text-xs font-semibold transition-colors ${
                active
                  ? "btn-burgundy text-blush-canvas"
                  : "surface-ceramic text-muted-plum"
              }`}
            >
              {INVENTORY_CATEGORY_LABELS[cat]}
            </m.button>
          );
        })}
      </div>

      {/* Stock Status / Sort Pills */}
      <div className="mb-3.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {STATUS_MODES.map((mode) => {
            const active = statusMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => setStatusMode(mode.id)}
                className={`min-h-[32px] shrink-0 rounded-full border px-3 text-[11px] font-semibold transition-colors ${
                  active
                    ? "border-burgundy bg-piggy-pink/60 text-burgundy"
                    : "border-pale-pink bg-card-white text-muted-plum"
                }`}
              >
                {mode.label}
              </button>
            );
          })}
        </div>
        <span className="shrink-0 text-[11px] font-medium text-muted-plum tabular-nums">
          {filteredItems.length} item
        </span>
      </div>

      {/* Excel-Aligned Ceramic Table */}
      {filteredItems.length === 0 ? (
        <section className="surface-ceramic rounded-[26px] p-6 text-center">
          <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-piggy-pink/55 text-burgundy">
            <Package className="h-6 w-6" strokeWidth={1.8} />
          </span>
          <p className="font-serif text-xl font-semibold text-burgundy-dark">
            Stok bahan kosong
          </p>
          <p className="mt-1 text-xs text-muted-plum">
            {items.length === 0
              ? "Tambah stok manual atau catat belanja baru untuk mengisi inventori otomatis."
              : "Tidak ada bahan yang cocok dengan filter saat ini."}
          </p>
        </section>
      ) : (
        <section
          aria-label="Tabel Stok Bahan"
          className="surface-ceramic overflow-hidden rounded-[24px]"
        >
          {/* Sticky Aligned Header Row */}
          <div className="sticky top-0 z-10 grid grid-cols-[minmax(0,1.55fr)_0.75fr_0.95fr_0.9fr] items-center gap-1.5 border-b border-burgundy/10 bg-pale-pink/45 px-3.5 py-2.5 text-[10px] font-bold tracking-wide text-burgundy-dark backdrop-blur-sm">
            <span>Bahan</span>
            <span className="text-right">Sisa</span>
            <span className="text-right">Total</span>
            <span className="text-right">/satuan</span>
          </div>

          {/* Aligned Data Rows */}
          <div className="divide-y divide-burgundy/[0.07]">
            {filteredItems.map((item) => {
              const isEmpty = item.stockQty <= 0;
              const isLow = !isEmpty && item.stockQty <= item.minStock;
              const unitShort = INVENTORY_UNIT_SHORT[item.unit];

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openEditModal(item)}
                  className="grid min-h-[58px] w-full grid-cols-[minmax(0,1.55fr)_0.75fr_0.95fr_0.9fr] items-center gap-1.5 px-3.5 py-2.5 text-left transition-colors active:bg-pale-pink/35"
                >
                  {/* Col 1: Bahan + tiny category + alert badge */}
                  <div className="min-w-0 pr-1">
                    <p className="truncate text-xs font-semibold text-burgundy-dark">
                      {item.name}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-1">
                      <span className="rounded-full bg-blush-canvas px-1.5 py-0.5 text-[9.5px] font-medium text-muted-plum">
                        {INVENTORY_CATEGORY_LABELS[item.category]}
                      </span>
                      {isEmpty ? (
                        <span className="rounded-full bg-danger-bg px-1.5 py-0.5 text-[9.5px] font-semibold text-danger-text">
                          Habis
                        </span>
                      ) : isLow ? (
                        <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[9.5px] font-semibold text-amber-800">
                          Menipis
                        </span>
                      ) : null}
                    </div>
                  </div>

                  {/* Col 2: Sisa */}
                  <div className="text-right tabular-nums">
                    <span
                      className={`text-xs font-bold ${
                        isEmpty
                          ? "text-danger-text"
                          : isLow
                            ? "text-amber-700"
                            : "text-burgundy-dark"
                      }`}
                    >
                      {formatQty(item.stockQty)}
                    </span>
                    <span className="ml-0.5 text-[10px] text-muted-plum">
                      {unitShort}
                    </span>
                  </div>

                  {/* Col 3: Total */}
                  <p className="truncate text-right text-[11px] font-medium text-muted-plum tabular-nums">
                    {formatIDR(item.lastPurchaseTotal)}
                  </p>

                  {/* Col 4: /satuan */}
                  <p className="truncate text-right text-[11px] font-bold text-burgundy tabular-nums">
                    {formatIDR(item.unitPrice)}
                  </p>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Portaled Kelola Stok Modal */}
      <CenterModal
        open={editingItem !== null}
        onClose={() => {
          setEditingItem(null);
          setConfirmDelete(false);
          setEError(null);
        }}
        title="Kelola Stok"
        subtitle={editingItem?.name}
      >
        {editingItem && (
          <div className="space-y-4">
            {/* Quick Stock Adjustment Panel */}
            <div className="rounded-2xl border border-pale-pink/90 bg-blush-canvas/85 p-3.5">
              <div className="mb-2.5 flex items-center justify-between">
                <span className="text-xs font-semibold text-muted-plum">
                  Sisa Stok Saat Ini
                </span>
                <span className="text-base font-bold text-burgundy-dark tabular-nums">
                  {formatQty(editingItem.stockQty)}{" "}
                  <span className="text-xs font-medium text-muted-plum">
                    {editingItem.unit}
                  </span>
                </span>
              </div>

              <div className="grid grid-cols-5 gap-1.5">
                {QUICK_DELTAS.map((delta) => {
                  const isNeg = delta < 0;
                  const label =
                    delta > 0 ? `+${formatQty(delta)}` : formatQty(delta);
                  return (
                    <m.button
                      key={delta}
                      type="button"
                      whileTap={{ scale: 0.93 }}
                      transition={SPRING_TAP}
                      disabled={eAdjusting || eSaving}
                      onClick={() => void handleQuickAdjust(delta)}
                      className={`min-h-[40px] rounded-xl border text-xs font-bold tabular-nums disabled:opacity-50 ${
                        isNeg
                          ? "border-danger-text/20 bg-danger-bg/70 text-danger-text"
                          : "border-rose-gold/35 bg-card-white text-burgundy shadow-sm"
                      }`}
                    >
                      {label}
                    </m.button>
                  );
                })}
              </div>
            </div>

            <form onSubmit={handleEditSubmit} className="space-y-3.5">
              <div>
                <label
                  htmlFor="edit-inv-name"
                  className="mb-1 block text-xs font-semibold text-burgundy-dark"
                >
                  Nama Bahan
                </label>
                <input
                  id="edit-inv-name"
                  type="text"
                  required
                  maxLength={100}
                  value={eName}
                  onChange={(e) => setEName(e.target.value)}
                  className="h-11 w-full rounded-2xl border border-pale-pink bg-blush-canvas/80 px-3.5 text-sm text-burgundy-dark outline-none focus:border-rose-gold focus:bg-card-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="edit-inv-cat"
                    className="mb-1 block text-xs font-semibold text-burgundy-dark"
                  >
                    Kategori
                  </label>
                  <select
                    id="edit-inv-cat"
                    value={eCategory}
                    onChange={(e) =>
                      setECategory(e.target.value as InventoryCategory)
                    }
                    className="h-11 w-full rounded-2xl border border-pale-pink bg-blush-canvas/80 px-3 text-xs font-semibold text-burgundy-dark outline-none focus:border-rose-gold focus:bg-card-white"
                  >
                    {INVENTORY_CATEGORY_LIST.map((cat) => (
                      <option key={cat} value={cat}>
                        {INVENTORY_CATEGORY_LABELS[cat]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="edit-inv-unit"
                    className="mb-1 block text-xs font-semibold text-burgundy-dark"
                  >
                    Satuan
                  </label>
                  <select
                    id="edit-inv-unit"
                    value={eUnit}
                    onChange={(e) => setEUnit(e.target.value as InventoryUnit)}
                    className="h-11 w-full rounded-2xl border border-pale-pink bg-blush-canvas/80 px-3 text-xs font-semibold text-burgundy-dark outline-none focus:border-rose-gold focus:bg-card-white"
                  >
                    {INVENTORY_UNITS.map((unit) => (
                      <option key={unit} value={unit}>
                        {unit}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <p className="rounded-xl bg-pale-pink/35 px-3 py-2 text-[11px] leading-snug text-muted-plum">
                Tips: pita bisa pakai &ldquo;meter&rdquo;, lem tembak pakai
                &ldquo;batang&rdquo; biar gampang potong ¼ atau ½.
              </p>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="edit-inv-qty"
                    className="mb-1 block text-xs font-semibold text-burgundy-dark"
                  >
                    Sisa Stok ({eUnit})
                  </label>
                  <input
                    id="edit-inv-qty"
                    type="text"
                    inputMode="decimal"
                    value={eStockStr}
                    onChange={(e) =>
                      setEStockStr(sanitizeDecimalTyping(e.target.value))
                    }
                    className="h-11 w-full rounded-2xl border border-pale-pink bg-blush-canvas/80 px-3.5 text-sm font-semibold text-burgundy-dark tabular-nums outline-none focus:border-rose-gold focus:bg-card-white"
                  />
                </div>

                <div>
                  <label
                    htmlFor="edit-inv-min"
                    className="mb-1 block text-xs font-semibold text-burgundy-dark"
                  >
                    Batas Menipis
                  </label>
                  <input
                    id="edit-inv-min"
                    type="text"
                    inputMode="decimal"
                    value={eMinStockStr}
                    onChange={(e) =>
                      setEMinStockStr(sanitizeDecimalTyping(e.target.value))
                    }
                    className="h-11 w-full rounded-2xl border border-pale-pink bg-blush-canvas/80 px-3.5 text-sm font-semibold text-burgundy-dark tabular-nums outline-none focus:border-rose-gold focus:bg-card-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="edit-inv-total"
                    className="mb-1 block text-xs font-semibold text-burgundy-dark"
                  >
                    Harga Total (Rp)
                  </label>
                  <input
                    id="edit-inv-total"
                    type="text"
                    inputMode="numeric"
                    value={eTotalStr}
                    onChange={(e) => {
                      const nextTotal = e.target.value.replace(/[^\d]/g, "");
                      setETotalStr(nextTotal);
                      const qty = parseDecimalInput(eStockStr);
                      if (qty > 0) {
                        setEUnitPriceStr(
                          String(Math.round(parseIntInput(nextTotal) / qty)),
                        );
                      }
                    }}
                    className="h-11 w-full rounded-2xl border border-pale-pink bg-blush-canvas/80 px-3.5 text-sm font-semibold text-burgundy-dark tabular-nums outline-none focus:border-rose-gold focus:bg-card-white"
                  />
                </div>

                <div>
                  <label
                    htmlFor="edit-inv-unitprice"
                    className="mb-1 block text-xs font-semibold text-burgundy-dark"
                  >
                    Harga /{INVENTORY_UNIT_SHORT[eUnit]} (Rp)
                  </label>
                  <input
                    id="edit-inv-unitprice"
                    type="text"
                    inputMode="numeric"
                    value={eUnitPriceStr}
                    onChange={(e) =>
                      setEUnitPriceStr(e.target.value.replace(/[^\d]/g, ""))
                    }
                    className="h-11 w-full rounded-2xl border border-pale-pink bg-blush-canvas/80 px-3.5 text-sm font-semibold text-burgundy-dark tabular-nums outline-none focus:border-rose-gold focus:bg-card-white"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="edit-inv-notes"
                  className="mb-1 block text-xs font-semibold text-burgundy-dark"
                >
                  Catatan (Opsional)
                </label>
                <input
                  id="edit-inv-notes"
                  type="text"
                  maxLength={200}
                  value={eNotes}
                  onChange={(e) => setENotes(e.target.value)}
                  placeholder="Warna, merek, atau supplier favorit"
                  className="h-11 w-full rounded-2xl border border-pale-pink bg-blush-canvas/80 px-3.5 text-sm text-burgundy-dark outline-none placeholder:text-muted-plum/60 focus:border-rose-gold focus:bg-card-white"
                />
              </div>

              {eError && (
                <p className="rounded-2xl bg-danger-bg px-3.5 py-2 text-xs font-medium text-danger-text">
                  {eError}
                </p>
              )}

              <m.button
                type="submit"
                whileTap={{ scale: 0.97 }}
                transition={SPRING_TAP}
                disabled={eSaving || eAdjusting || eDeleting}
                className="btn-burgundy flex h-12 w-full items-center justify-center gap-2 rounded-2xl px-4 text-sm font-semibold text-card-white disabled:opacity-60"
              >
                {eSaving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Check className="h-4 w-4" strokeWidth={2.2} />
                )}
                Simpan Perubahan
              </m.button>
            </form>

            {/* Confirmed Delete */}
            {confirmDelete ? (
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={eDeleting}
                  onClick={() => setConfirmDelete(false)}
                  className="min-h-[44px] flex-1 rounded-2xl border border-pale-pink bg-card-white text-xs font-semibold text-burgundy-dark"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={eDeleting}
                  onClick={() => void handleDelete()}
                  className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-2xl bg-danger-text text-xs font-semibold text-card-white disabled:opacity-60"
                >
                  {eDeleting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Trash2 className="h-4 w-4" />
                  )}
                  Yakin Hapus
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-2xl border border-danger-text/25 bg-danger-bg/65 text-xs font-semibold text-danger-text"
              >
                <Trash2 className="h-4 w-4" strokeWidth={1.9} />
                Hapus Item Stok
              </button>
            )}
          </div>
        )}
      </CenterModal>

      {/* Portaled + Tambah Stok Modal */}
      <CenterModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Tambah Stok Bahan"
        subtitle="Harga per satuan dihitung otomatis dari total & jumlah stok"
      >
        <form onSubmit={handleCreateSubmit} className="space-y-3.5">
          <div>
            <label
              htmlFor="add-inv-name"
              className="mb-1 block text-xs font-semibold text-burgundy-dark"
            >
              Nama Bahan
            </label>
            <input
              id="add-inv-name"
              type="text"
              required
              maxLength={100}
              value={cName}
              onChange={(e) => handleCreateNameChange(e.target.value)}
              placeholder="Misal: Pita Satin Blush, Lem Tembak, Pipe Pink"
              className="h-11 w-full rounded-2xl border border-pale-pink bg-blush-canvas/80 px-3.5 text-sm text-burgundy-dark outline-none placeholder:text-muted-plum/60 focus:border-rose-gold focus:bg-card-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label
                htmlFor="add-inv-cat"
                className="mb-1 block text-xs font-semibold text-burgundy-dark"
              >
                Kategori
              </label>
              <select
                id="add-inv-cat"
                value={cCategory}
                onChange={(e) => {
                  setCCategory(e.target.value as InventoryCategory);
                  setCCategoryTouched(true);
                }}
                className="h-11 w-full rounded-2xl border border-pale-pink bg-blush-canvas/80 px-3 text-xs font-semibold text-burgundy-dark outline-none focus:border-rose-gold focus:bg-card-white"
              >
                {INVENTORY_CATEGORY_LIST.map((cat) => (
                  <option key={cat} value={cat}>
                    {INVENTORY_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="add-inv-unit"
                className="mb-1 block text-xs font-semibold text-burgundy-dark"
              >
                Satuan
              </label>
              <select
                id="add-inv-unit"
                value={cUnit}
                onChange={(e) => {
                  setCUnit(e.target.value as InventoryUnit);
                  setCUnitTouched(true);
                }}
                className="h-11 w-full rounded-2xl border border-pale-pink bg-blush-canvas/80 px-3 text-xs font-semibold text-burgundy-dark outline-none focus:border-rose-gold focus:bg-card-white"
              >
                {INVENTORY_UNITS.map((unit) => (
                  <option key={unit} value={unit}>
                    {unit}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <p className="rounded-xl bg-pale-pink/35 px-3 py-2 text-[11px] leading-snug text-muted-plum">
            Tips: pita bisa pakai &ldquo;meter&rdquo;, lem tembak pakai
            &ldquo;batang&rdquo; biar gampang potong ¼ atau ½.
          </p>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label
                htmlFor="add-inv-qty"
                className="mb-1 block text-xs font-semibold text-burgundy-dark"
              >
                Jumlah Stok ({cUnit})
              </label>
              <input
                id="add-inv-qty"
                type="text"
                inputMode="decimal"
                required
                value={cStockStr}
                onChange={(e) =>
                  setCStockStr(sanitizeDecimalTyping(e.target.value))
                }
                placeholder="10"
                className="h-11 w-full rounded-2xl border border-pale-pink bg-blush-canvas/80 px-3.5 text-sm font-semibold text-burgundy-dark tabular-nums outline-none focus:border-rose-gold focus:bg-card-white"
              />
            </div>

            <div>
              <label
                htmlFor="add-inv-min"
                className="mb-1 block text-xs font-semibold text-burgundy-dark"
              >
                Batas Menipis
              </label>
              <input
                id="add-inv-min"
                type="text"
                inputMode="decimal"
                value={cMinStockStr}
                onChange={(e) =>
                  setCMinStockStr(sanitizeDecimalTyping(e.target.value))
                }
                placeholder="5"
                className="h-11 w-full rounded-2xl border border-pale-pink bg-blush-canvas/80 px-3.5 text-sm font-semibold text-burgundy-dark tabular-nums outline-none focus:border-rose-gold focus:bg-card-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label
                htmlFor="add-inv-total"
                className="mb-1 block text-xs font-semibold text-burgundy-dark"
              >
                Harga Total (Rp)
              </label>
              <input
                id="add-inv-total"
                type="text"
                inputMode="numeric"
                value={cTotalStr}
                onChange={(e) => {
                  setCTotalStr(e.target.value.replace(/[^\d]/g, ""));
                  setCUnitPriceManual(false);
                }}
                placeholder="15000"
                className="h-11 w-full rounded-2xl border border-pale-pink bg-blush-canvas/80 px-3.5 text-sm font-semibold text-burgundy-dark tabular-nums outline-none placeholder:font-normal placeholder:text-muted-plum/60 focus:border-rose-gold focus:bg-card-white"
              />
            </div>

            <div>
              <label
                htmlFor="add-inv-unitprice"
                className="mb-1 block text-xs font-semibold text-burgundy-dark"
              >
                Harga /{INVENTORY_UNIT_SHORT[cUnit]} (Rp)
              </label>
              <input
                id="add-inv-unitprice"
                type="text"
                inputMode="numeric"
                value={
                  cUnitPriceManual
                    ? cUnitPriceStr
                    : cAutoUnitPrice > 0
                      ? String(cAutoUnitPrice)
                      : ""
                }
                onChange={(e) => {
                  setCUnitPriceManual(true);
                  setCUnitPriceStr(e.target.value.replace(/[^\d]/g, ""));
                }}
                placeholder="Otomatis"
                className="h-11 w-full rounded-2xl border border-pale-pink bg-blush-canvas/80 px-3.5 text-sm font-semibold text-burgundy-dark tabular-nums outline-none placeholder:font-normal placeholder:text-muted-plum/60 focus:border-rose-gold focus:bg-card-white"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="add-inv-notes"
              className="mb-1 block text-xs font-semibold text-burgundy-dark"
            >
              Catatan (Opsional)
            </label>
            <input
              id="add-inv-notes"
              type="text"
              maxLength={200}
              value={cNotes}
              onChange={(e) => setCNotes(e.target.value)}
              placeholder="Keterangan singkat bahan"
              className="h-11 w-full rounded-2xl border border-pale-pink bg-blush-canvas/80 px-3.5 text-sm text-burgundy-dark outline-none placeholder:text-muted-plum/60 focus:border-rose-gold focus:bg-card-white"
            />
          </div>

          {cError && (
            <p className="rounded-2xl bg-danger-bg px-3.5 py-2 text-xs font-medium text-danger-text">
              {cError}
            </p>
          )}

          <m.button
            type="submit"
            whileTap={{ scale: 0.97 }}
            transition={SPRING_TAP}
            disabled={cSaving}
            className="btn-burgundy flex h-12 w-full items-center justify-center gap-2 rounded-2xl px-4 text-sm font-semibold text-card-white disabled:opacity-60"
          >
            {cSaving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Check className="h-4 w-4" strokeWidth={2.2} />
            )}
            Simpan ke Stok
          </m.button>
        </form>
      </CenterModal>
    </>
  );
}
