"use client";

import { m } from "framer-motion";
import { ArrowDownWideNarrow, Package, Search, X } from "lucide-react";
import { useMemo, useState } from "react";
import { formatDateID, formatIDR } from "@/lib/format";

export type MaterialCatalogDTO = {
  id: number;
  name: string;
  totalPrice: number;
  qty: number | null;
  unitPrice: number | null;
  storeName: string;
  purchaseDate: string;
};

type SortMode = "newest" | "cheapest" | "priciest";

const SORT_OPTIONS: { id: SortMode; label: string }[] = [
  { id: "newest", label: "Terbaru" },
  { id: "cheapest", label: "Termurah /pcs" },
  { id: "priciest", label: "Termahal /pcs" },
];

const SPRING_TAP = { type: "spring" as const, stiffness: 420, damping: 30 };

export function MaterialsClient({
  materials,
}: {
  materials: MaterialCatalogDTO[];
}) {
  const [query, setQuery] = useState("");
  const [selectedStore, setSelectedStore] = useState("Semua");
  const [sortMode, setSortMode] = useState<SortMode>("newest");

  const storeFilters = useMemo(() => {
    const stores = new Set<string>();
    for (const item of materials) {
      if (item.storeName.trim()) stores.add(item.storeName.trim());
    }
    return ["Semua", ...Array.from(stores)];
  }, [materials]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = materials.filter((item) => {
      if (selectedStore !== "Semua" && item.storeName !== selectedStore) {
        return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.storeName.toLowerCase().includes(q)
      );
    });

    if (sortMode === "newest") {
      return list;
    }

    return [...list].sort((a, b) => {
      if (a.unitPrice === null && b.unitPrice === null) return 0;
      if (a.unitPrice === null) return 1;
      if (b.unitPrice === null) return -1;
      return sortMode === "cheapest"
        ? a.unitPrice - b.unitPrice
        : b.unitPrice - a.unitPrice;
    });
  }, [materials, query, selectedStore, sortMode]);

  const withUnitPriceCount = useMemo(
    () => materials.filter((m) => m.unitPrice !== null).length,
    [materials],
  );

  return (
    <>
      {/* Instant Search Bar */}
      <div className="surface-ceramic relative mb-3 flex items-center rounded-[22px] px-3.5">
        <Search
          className="h-4 w-4 shrink-0 text-rose-gold"
          strokeWidth={2}
        />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Cari nama bahan atau toko..."
          aria-label="Cari bahan atau toko"
          className="h-12 w-full bg-transparent px-3 text-sm text-burgundy-dark outline-none placeholder:text-muted-plum/65"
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

      {/* Store Filter Pills */}
      <div className="mb-3 flex items-center gap-2 overflow-x-auto pb-1">
        {storeFilters.map((store) => {
          const active = selectedStore === store;
          return (
            <m.button
              key={store}
              type="button"
              whileTap={{ scale: 0.95 }}
              transition={SPRING_TAP}
              onClick={() => setSelectedStore(store)}
              className={`min-h-[38px] shrink-0 rounded-full px-3.5 text-xs font-semibold transition-colors ${
                active
                  ? "btn-burgundy text-blush-canvas"
                  : "surface-ceramic text-muted-plum"
              }`}
            >
              {store}
            </m.button>
          );
        })}
      </div>

      {/* Sort Row & Count */}
      <div className="mb-3.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          <ArrowDownWideNarrow
            className="h-3.5 w-3.5 shrink-0 text-muted-plum"
            strokeWidth={2}
          />
          {SORT_OPTIONS.map((opt) => {
            const active = sortMode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSortMode(opt.id)}
                className={`min-h-[34px] shrink-0 rounded-full border px-3 text-[11px] font-semibold transition-colors ${
                  active
                    ? "border-burgundy bg-piggy-pink/60 text-burgundy"
                    : "border-pale-pink bg-card-white text-muted-plum"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
        <span className="shrink-0 text-[11px] font-medium text-muted-plum tabular-nums">
          {filtered.length} bahan
        </span>
      </div>

      {/* Materials List */}
      {filtered.length === 0 ? (
        <section className="surface-ceramic rounded-[26px] p-6 text-center">
          <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-piggy-pink/55 text-burgundy">
            <Package className="h-6 w-6" strokeWidth={1.8} />
          </span>
          <p className="font-serif text-xl font-semibold text-burgundy-dark">
            Bahan tidak ditemukan
          </p>
          <p className="mt-1 text-xs text-muted-plum">
            {materials.length === 0
              ? "Catat belanja bahan di tab Belanja agar katalog /pcs terisi otomatis."
              : "Coba ubah kata kunci pencarian atau filter toko."}
          </p>
        </section>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((item) => (
            <article
              key={item.id}
              className="surface-ceramic flex items-center justify-between gap-3 rounded-[24px] px-4 py-3.5"
            >
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-pale-pink/80 bg-blush-canvas text-burgundy">
                  <Package className="h-[18px] w-[18px]" strokeWidth={1.8} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-burgundy-dark">
                    {item.name}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-plum">
                    <span className="font-medium text-burgundy/90">
                      {item.storeName}
                    </span>
                    <span>·</span>
                    <span>{formatDateID(item.purchaseDate)}</span>
                  </div>
                </div>
              </div>

              <div className="shrink-0 text-right">
                {item.unitPrice !== null && item.qty && item.qty > 0 ? (
                  <>
                    <span className="inline-block rounded-full border border-rose-gold/35 bg-piggy-pink/55 px-2.5 py-0.5 text-xs font-bold text-burgundy tabular-nums">
                      {formatIDR(item.unitPrice)}/pcs
                    </span>
                    <p className="mt-1 text-[11px] text-muted-plum tabular-nums">
                      {formatIDR(item.totalPrice)} · {item.qty} pcs
                    </p>
                  </>
                ) : (
                  <>
                    <span className="inline-block rounded-full border border-pale-pink bg-blush-canvas px-2.5 py-0.5 text-[10px] font-semibold text-muted-plum">
                      Per item · tanpa qty
                    </span>
                    <p className="mt-1 text-xs font-bold text-burgundy-dark tabular-nums">
                      {formatIDR(item.totalPrice)}
                    </p>
                  </>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {materials.length > 0 && (
        <p className="mt-4 text-center text-[11px] text-muted-plum tabular-nums">
          {withUnitPriceCount} dari {materials.length} bahan memiliki harga
          satuan /pcs untuk kalkulator HPP
        </p>
      )}
    </>
  );
}
