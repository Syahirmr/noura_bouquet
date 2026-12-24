"use client";

import { m, useReducedMotion } from "framer-motion";
import {
  AlertTriangle,
  Camera,
  Check,
  ChevronRight,
  ImagePlus,
  Loader2,
  Plus,
  ReceiptText,
  ScanLine,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { formatDateID, formatIDR, getTodayWibIsoDate } from "@/lib/format";
import { compressReceiptImage } from "@/lib/image-compress";
import { BotanicalHeroWatermark } from "./BotanicalMarks";
import { CenterModal } from "./CenterModal";
import { SpringNumber } from "./SpringNumber";

export type ExpenseItemDTO = {
  id: number;
  name: string;
  category: "material" | "fee";
  totalPrice: number;
  qty: number | null;
  unitPrice: number | null;
};

export type ExpenseReceiptDTO = {
  id: number;
  purchaseDate: string;
  storeName: string;
  paymentMethod: "Transfer" | "Cash";
  fundingSource: string;
  discountAmount: number;
  totalAmount: number;
  notes: string | null;
  items: ExpenseItemDTO[];
};

type ExpensesClientProps = {
  receipts: ExpenseReceiptDTO[];
  budgetName: string;
  initialBudgetAmount: number;
  totalSpent: number;
};

type DraftItemRow = {
  key: string;
  name: string;
  category: "material" | "fee";
  totalPriceStr: string;
  qtyStr: string;
};

type ScannedReceiptResponse = {
  purchaseDate: string | null;
  storeName: string | null;
  paymentMethod: "Transfer" | "Cash" | null;
  fundingSource: string | null;
  discountAmount: number;
  printedTotal: number | null;
  items: {
    name: string;
    category: "material" | "fee";
    totalPrice: number;
    qty: number | null;
  }[];
  confidenceNote: string | null;
};

type AiReviewMeta = {
  printedTotal: number | null;
  confidenceNote: string | null;
  sizeKb: number | null;
};

const SPRING_TAP = { type: "spring" as const, stiffness: 420, damping: 30 };
const DEFAULT_FUNDING_SUGGESTIONS = ["Jago Bebe", "Dana Mpit", "Tabungan"];

function createEmptyItemRow(seed: number): DraftItemRow {
  return {
    key: `row-${seed}-${Date.now()}`,
    name: "",
    category: "material",
    totalPriceStr: "",
    qtyStr: "",
  };
}

function parseNumericInput(raw: string): number {
  const digits = raw.replace(/[^\d]/g, "");
  return digits.length > 0 ? Number(digits) : 0;
}

export function ExpensesClient({
  receipts,
  budgetName,
  initialBudgetAmount,
  totalSpent,
}: ExpensesClientProps) {
  const router = useRouter();
  const prefersReducedMotion = useReducedMotion();

  const [selectedFunding, setSelectedFunding] = useState<string>("Semua");
  const [detailReceipt, setDetailReceipt] = useState<ExpenseReceiptDTO | null>(
    null,
  );
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);

  // Scanner modal state
  const [scanOpen, setScanOpen] = useState(false);
  const [scanStage, setScanStage] = useState<"idle" | "compressing" | "scanning">("idle");
  const [scanPreviewUrl, setScanPreviewUrl] = useState<string | null>(null);
  const [scanSizeKb, setScanSizeKb] = useState<number | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  // Create/review form state
  const [purchaseDate, setPurchaseDate] = useState(() => getTodayWibIsoDate());
  const [storeName, setStoreName] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"Transfer" | "Cash">(
    "Transfer",
  );
  const [fundingSource, setFundingSource] = useState("");
  const [discountStr, setDiscountStr] = useState("");
  const [notes, setNotes] = useState("");
  const [rows, setRows] = useState<DraftItemRow[]>(() => [
    createEmptyItemRow(1),
  ]);
  const [rowCounter, setRowCounter] = useState(2);
  const [aiReviewMeta, setAiReviewMeta] = useState<AiReviewMeta | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const resetCreateForm = useCallback(() => {
    setPurchaseDate(getTodayWibIsoDate());
    setStoreName("");
    setPaymentMethod("Transfer");
    setFundingSource("");
    setDiscountStr("");
    setNotes("");
    setRows([createEmptyItemRow(1)]);
    setRowCounter(2);
    setAiReviewMeta(null);
    setFormError(null);
  }, []);

  const openScannerModal = useCallback(() => {
    setScanStage("idle");
    setScanPreviewUrl(null);
    setScanSizeKb(null);
    setScanError(null);
    setCreateOpen(false);
    setScanOpen(true);
  }, []);

  // Auto-open create or scanner modal on query param or Speed-Dial custom events
  useEffect(() => {
    const handleOpenExpense = () => {
      resetCreateForm();
      setScanOpen(false);
      setCreateOpen(true);
    };
    const handleOpenScan = () => {
      openScannerModal();
    };

    window.addEventListener("noura:open-expense", handleOpenExpense);
    window.addEventListener("noura:open-scan", handleOpenScan);

    const params = new URLSearchParams(window.location.search);
    let urlChanged = false;
    if (params.get("scan") === "1") {
      openScannerModal();
      params.delete("scan");
      urlChanged = true;
    } else if (params.get("new") === "1") {
      resetCreateForm();
      setCreateOpen(true);
      params.delete("new");
      urlChanged = true;
    }
    if (urlChanged) {
      const nextSearch = params.toString();
      const cleanUrl = nextSearch
        ? `${window.location.pathname}?${nextSearch}`
        : window.location.pathname;
      window.history.replaceState(null, "", cleanUrl);
    }

    return () => {
      window.removeEventListener("noura:open-expense", handleOpenExpense);
      window.removeEventListener("noura:open-scan", handleOpenScan);
    };
  }, [openScannerModal, resetCreateForm]);

  const fundingFilters = useMemo(() => {
    const unique = new Set<string>();
    for (const r of receipts) {
      if (r.fundingSource.trim()) {
        unique.add(r.fundingSource.trim());
      }
    }
    return ["Semua", ...Array.from(unique)];
  }, [receipts]);

  const fundingSuggestions = useMemo(() => {
    const merged = new Set<string>();
    for (const r of receipts) {
      if (r.fundingSource.trim()) merged.add(r.fundingSource.trim());
    }
    for (const fallback of DEFAULT_FUNDING_SUGGESTIONS) {
      merged.add(fallback);
    }
    return Array.from(merged).slice(0, 6);
  }, [receipts]);

  const filteredReceipts = useMemo(() => {
    if (selectedFunding === "Semua") return receipts;
    return receipts.filter((r) => r.fundingSource === selectedFunding);
  }, [receipts, selectedFunding]);

  const filteredTotal = useMemo(
    () => filteredReceipts.reduce((sum, r) => sum + r.totalAmount, 0),
    [filteredReceipts],
  );

  const remainingBudget = initialBudgetAmount - totalSpent;

  const draftSubtotal = rows.reduce(
    (sum, row) => sum + parseNumericInput(row.totalPriceStr),
    0,
  );
  const draftDiscount = parseNumericInput(discountStr);
  const draftTotal = Math.max(0, draftSubtotal - draftDiscount);

  const printedTotalDiff =
    aiReviewMeta && aiReviewMeta.printedTotal !== null
      ? aiReviewMeta.printedTotal - draftTotal
      : null;

  const handleReceiptFileSelected = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setScanError(null);
    setScanStage("compressing");

    try {
      const compressed = await compressReceiptImage(file);
      setScanPreviewUrl(compressed.previewUrl);
      setScanSizeKb(compressed.sizeKb);
      setScanStage("scanning");

      const res = await fetch("/api/receipts/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageBase64: compressed.base64,
          mimeType: compressed.mimeType,
        }),
      });

      const data = (await res.json().catch(() => null)) as {
        scan?: ScannedReceiptResponse;
        error?: string;
      } | null;

      if (!res.ok || !data?.scan) {
        setScanError(
          data?.error ?? "Gagal membaca struk dengan AI. Silakan coba lagi.",
        );
        setScanStage("idle");
        return;
      }

      const scanned = data.scan;

      // Populate review form — NEVER auto-save to database without user confirmation
      setPurchaseDate(scanned.purchaseDate ?? getTodayWibIsoDate());
      setStoreName(scanned.storeName ?? "");
      setPaymentMethod(scanned.paymentMethod ?? "Transfer");
      setFundingSource(scanned.fundingSource ?? "");
      setDiscountStr(
        scanned.discountAmount > 0 ? String(scanned.discountAmount) : "",
      );
      setNotes("");
      setFormError(null);

      if (scanned.items.length > 0) {
        const nowStamp = Date.now();
        setRows(
          scanned.items.map((item, idx) => ({
            key: `ai-${idx}-${nowStamp}`,
            name: item.name,
            category: item.category,
            totalPriceStr: String(item.totalPrice),
            qtyStr: item.qty && item.qty > 0 ? String(item.qty) : "",
          })),
        );
        setRowCounter(scanned.items.length + 2);
      } else {
        setRows([createEmptyItemRow(1)]);
        setRowCounter(2);
      }

      setAiReviewMeta({
        printedTotal: scanned.printedTotal,
        confidenceNote: scanned.confidenceNote,
        sizeKb: compressed.sizeKb,
      });

      setScanStage("idle");
      setScanOpen(false);
      setCreateOpen(true);
    } catch (err) {
      setScanError(
        err instanceof Error
          ? err.message
          : "Gagal memproses foto struk. Coba pilih foto lain.",
      );
      setScanStage("idle");
    }
  };

  const handleAddRow = () => {
    setRows((prev) => [...prev, createEmptyItemRow(rowCounter)]);
    setRowCounter((c) => c + 1);
  };

  const handleRemoveRow = (key: string) => {
    setRows((prev) =>
      prev.length > 1 ? prev.filter((r) => r.key !== key) : prev,
    );
  };

  const handleUpdateRow = (key: string, patch: Partial<DraftItemRow>) => {
    setRows((prev) =>
      prev.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    );
  };

  const handleCreateSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);

    const trimmedStore = storeName.trim();
    const trimmedFunding = fundingSource.trim();
    if (!trimmedStore) {
      setFormError("Nama toko wajib diisi.");
      return;
    }
    if (!trimmedFunding) {
      setFormError("Sumber dana wajib dipilih atau diisi.");
      return;
    }

    const preparedItems = rows.map((row) => {
      const totalPrice = parseNumericInput(row.totalPriceStr);
      const qtyDigits = row.qtyStr.replace(/[^\d]/g, "");
      const qty = qtyDigits.length > 0 ? Number(qtyDigits) : null;
      return {
        name: row.name.trim(),
        category: row.category,
        totalPrice,
        qty,
      };
    });

    if (preparedItems.some((it) => !it.name)) {
      setFormError("Semua baris item harus memiliki nama.");
      return;
    }
    if (preparedItems.some((it) => it.qty !== null && it.qty <= 0)) {
      setFormError("Qty harus minimal 1 atau dikosongkan.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/receipts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          purchaseDate,
          storeName: trimmedStore,
          paymentMethod,
          fundingSource: trimmedFunding,
          discountAmount: draftDiscount,
          notes: notes.trim() || null,
          items: preparedItems,
        }),
      });

      const data = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;

      if (!res.ok) {
        setFormError(data?.error ?? "Gagal menyimpan struk belanja.");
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

  const handleDeleteReceipt = async (receiptId: number) => {
    setDeletingId(receiptId);
    setDeleteError(null);
    try {
      const res = await fetch(`/api/receipts/${receiptId}`, {
        method: "DELETE",
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;

      if (!res.ok) {
        setDeleteError(data?.error ?? "Gagal menghapus struk.");
        return;
      }

      setDetailReceipt(null);
      setConfirmDeleteId(null);
      router.refresh();
    } catch {
      setDeleteError("Koneksi terganggu. Silakan coba lagi.");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <>
      {/* Hidden file inputs for Camera Capture & Gallery Upload */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        capture="environment"
        onChange={(e) => void handleReceiptFileSelected(e)}
        className="hidden"
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => void handleReceiptFileSelected(e)}
        className="hidden"
      />

      {/* Velvet Summary Card with Scan Struk AI + Catat Belanja CTAs */}
      <section className="surface-velvet relative mb-4 overflow-hidden rounded-[28px] p-4.5 text-blush-canvas">
        <BotanicalHeroWatermark className="animate-botanical-sway pointer-events-none absolute -bottom-10 -right-8 h-44 w-44 text-piggy-pink/[0.11]" />

        <div className="relative z-10">
          <p className="text-xs text-pale-pink/75">{budgetName}</p>
          <p className="mt-1 text-[30px] font-bold leading-none tracking-tight text-blush-canvas">
            <SpringNumber value={totalSpent} />
          </p>
          <p className="mt-1.5 text-xs text-pale-pink/78 tabular-nums">
            {receipts.length} struk · Sisa modal{" "}
            <span className="font-semibold text-blush-canvas">
              {formatIDR(remainingBudget)}
            </span>
          </p>

          <div className="mt-4 flex items-center gap-2.5">
            <m.button
              type="button"
              whileTap={{ scale: 0.96 }}
              transition={SPRING_TAP}
              onClick={openScannerModal}
              className="btn-rose-satin inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-full px-3.5 text-xs font-bold text-burgundy-dark"
            >
              <ScanLine className="h-4 w-4" strokeWidth={2.2} />
              Scan Struk AI
            </m.button>

            <m.button
              type="button"
              whileTap={{ scale: 0.96 }}
              transition={SPRING_TAP}
              onClick={() => {
                resetCreateForm();
                setCreateOpen(true);
              }}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-full border border-piggy-pink/35 bg-blush-canvas/12 px-3.5 text-xs font-semibold text-blush-canvas backdrop-blur-sm"
            >
              <Plus className="h-4 w-4" strokeWidth={2.2} />
              Catat Belanja
            </m.button>
          </div>
        </div>
      </section>

      {/* Funding-source filter pills */}
      <div className="mb-3.5 flex items-center gap-2 overflow-x-auto pb-1">
        {fundingFilters.map((source) => {
          const active = selectedFunding === source;
          return (
            <m.button
              key={source}
              type="button"
              whileTap={{ scale: 0.95 }}
              transition={SPRING_TAP}
              onClick={() => setSelectedFunding(source)}
              className={`min-h-[40px] shrink-0 rounded-full px-4 text-xs font-semibold transition-colors ${
                active
                  ? "btn-burgundy text-blush-canvas"
                  : "surface-ceramic text-muted-plum"
              }`}
            >
              {source}
            </m.button>
          );
        })}
      </div>

      {/* Filter context line */}
      {selectedFunding !== "Semua" && (
        <div className="mb-2.5 flex items-center justify-between px-1 text-xs text-muted-plum">
          <span>
            Filter:{" "}
            <strong className="text-burgundy-dark">{selectedFunding}</strong> (
            {filteredReceipts.length} struk)
          </span>
          <span className="font-semibold text-burgundy-dark tabular-nums">
            {formatIDR(filteredTotal)}
          </span>
        </div>
      )}

      {/* Receipts list */}
      {filteredReceipts.length === 0 ? (
        <section className="surface-ceramic rounded-[26px] p-6 text-center">
          <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-piggy-pink/55 text-burgundy">
            <ReceiptText className="h-6 w-6" strokeWidth={1.8} />
          </span>
          <p className="font-serif text-xl font-semibold text-burgundy-dark">
            Belum ada struk belanja
          </p>
          <p className="mt-1 text-xs text-muted-plum">
            Scan foto struk dengan AI atau catat manual untuk melacak modal dan
            harga /pcs.
          </p>
        </section>
      ) : (
        <div className="space-y-2.5">
          {filteredReceipts.map((receipt) => (
            <m.button
              key={receipt.id}
              type="button"
              whileTap={{ scale: 0.985 }}
              transition={SPRING_TAP}
              onClick={() => {
                setDetailReceipt(receipt);
                setConfirmDeleteId(null);
                setDeleteError(null);
              }}
              className="surface-ceramic flex w-full items-center justify-between gap-3 rounded-[24px] px-4 py-3.5 text-left"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="truncate text-sm font-semibold text-burgundy-dark">
                    {receipt.storeName}
                  </p>
                  <span className="shrink-0 text-[11px] text-muted-plum tabular-nums">
                    · {receipt.items.length} item
                  </span>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-muted-plum">
                    {formatDateID(receipt.purchaseDate)}
                  </span>
                  <span className="rounded-full bg-piggy-pink/55 px-2.5 py-0.5 text-[10px] font-semibold text-burgundy">
                    {receipt.fundingSource}
                  </span>
                  <span className="rounded-full border border-pale-pink bg-blush-canvas px-2 py-0.5 text-[10px] font-medium text-muted-plum">
                    {receipt.paymentMethod}
                  </span>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <div className="text-right">
                  <p className="text-sm font-bold text-burgundy-dark tabular-nums">
                    {formatIDR(receipt.totalAmount)}
                  </p>
                  {receipt.discountAmount > 0 && (
                    <p className="text-[10px] font-medium text-profit-text tabular-nums">
                      Diskon {formatIDR(receipt.discountAmount)}
                    </p>
                  )}
                </div>
                <ChevronRight
                  className="h-4 w-4 text-rose-gold"
                  strokeWidth={2}
                />
              </div>
            </m.button>
          ))}
        </div>
      )}

      {/* Portaled AI Receipt Scanner Modal */}
      <CenterModal
        open={scanOpen}
        onClose={() => {
          if (scanStage === "idle") {
            setScanOpen(false);
          }
        }}
        title="Scan Struk AI"
        subtitle="Foto struk kertas atau screenshot TikTok Shop, Shopee, & Tokopedia"
      >
        <div className="space-y-4">
          {scanStage !== "idle" ? (
            <div className="space-y-3">
              <div className="relative mx-auto flex h-56 w-full items-center justify-center overflow-hidden rounded-[22px] border border-pale-pink bg-blush-canvas">
                {scanPreviewUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={scanPreviewUrl}
                    alt="Pratinjau struk yang sedang dipindai"
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <Loader2 className="h-8 w-8 animate-spin text-burgundy" />
                )}

                {/* GPU-only rose-gold scan beam shimmer */}
                {!prefersReducedMotion && (
                  <m.div
                    aria-hidden="true"
                    initial={{ y: "-110%" }}
                    animate={{ y: "240%" }}
                    transition={{
                      repeat: Infinity,
                      repeatType: "reverse",
                      duration: 1.65,
                      ease: "easeInOut",
                    }}
                    className="pointer-events-none absolute inset-x-0 top-0 h-16 will-change-transform"
                    style={{
                      backgroundImage:
                        "linear-gradient(180deg, rgba(217,141,154,0) 0%, rgba(217,141,154,0.38) 50%, rgba(91,15,27,0.55) 52%, rgba(245,199,208,0) 100%)",
                    }}
                  />
                )}

                {scanSizeKb !== null && (
                  <span className="absolute right-2.5 top-2.5 rounded-full bg-burgundy-dark/85 px-2.5 py-1 text-[10px] font-semibold text-blush-canvas tabular-nums backdrop-blur-sm">
                    Terkompresi · {scanSizeKb} KB
                  </span>
                )}
              </div>

              <div className="flex items-center justify-center gap-2 rounded-2xl border border-pale-pink bg-blush-canvas/85 px-4 py-3 text-xs font-semibold text-burgundy">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>
                  {scanStage === "compressing"
                    ? "Mengompresi foto struk..."
                    : "Gemini AI sedang membaca item & harga..."}
                </span>
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2.5">
                <m.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  transition={SPRING_TAP}
                  onClick={() => cameraInputRef.current?.click()}
                  className="surface-velvet flex min-h-[112px] flex-col items-center justify-center gap-2 rounded-[22px] p-4 text-center text-blush-canvas"
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-blush-canvas/15 text-piggy-pink">
                    <Camera className="h-5 w-5" strokeWidth={1.9} />
                  </span>
                  <span className="text-xs font-semibold">Kamera HP</span>
                  <span className="text-[10px] text-pale-pink/75">
                    Foto struk langsung
                  </span>
                </m.button>

                <m.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  transition={SPRING_TAP}
                  onClick={() => galleryInputRef.current?.click()}
                  className="surface-ceramic flex min-h-[112px] flex-col items-center justify-center gap-2 rounded-[22px] p-4 text-center text-burgundy-dark"
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-piggy-pink/55 text-burgundy">
                    <ImagePlus className="h-5 w-5" strokeWidth={1.9} />
                  </span>
                  <span className="text-xs font-semibold">
                    Galeri / Screenshot
                  </span>
                  <span className="text-[10px] text-muted-plum">
                    JPG, PNG, atau WebP
                  </span>
                </m.button>
              </div>

              <p className="rounded-2xl border border-pale-pink/80 bg-blush-canvas/75 px-3.5 py-2.5 text-[11px] leading-relaxed text-muted-plum">
                Hasil scan akan selalu masuk ke form{" "}
                <strong className="text-burgundy-dark">Catat Belanja</strong>{" "}
                terlebih dulu agar bisa kamu cek &amp; koreksi sebelum disimpan.
              </p>

              {scanError && (
                <p className="rounded-2xl bg-danger-bg px-3.5 py-2.5 text-xs font-medium text-danger-text">
                  {scanError}
                </p>
              )}

              <button
                type="button"
                onClick={() => {
                  setScanOpen(false);
                  resetCreateForm();
                  setCreateOpen(true);
                }}
                className="min-h-[44px] w-full rounded-2xl border border-pale-pink bg-card-white text-xs font-semibold text-burgundy"
              >
                Input Manual Saja
              </button>
            </>
          )}
        </div>
      </CenterModal>

      {/* Portaled Detail Modal */}
      <CenterModal
        open={detailReceipt !== null}
        onClose={() => {
          setDetailReceipt(null);
          setConfirmDeleteId(null);
          setDeleteError(null);
        }}
        title={detailReceipt?.storeName ?? "Detail Struk"}
        subtitle={
          detailReceipt
            ? `${formatDateID(detailReceipt.purchaseDate)} · ${detailReceipt.paymentMethod} · ${detailReceipt.fundingSource}`
            : undefined
        }
      >
        {detailReceipt && (
          <div className="space-y-4">
            <ul className="divide-y divide-burgundy/[0.07] rounded-2xl border border-pale-pink/80 bg-blush-canvas/65">
              {detailReceipt.items.map((item) => (
                <li
                  key={item.id}
                  className="flex items-start justify-between gap-3 px-3.5 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-burgundy-dark">
                      {item.name}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          item.category === "fee"
                            ? "bg-danger-bg text-danger-text"
                            : "bg-piggy-pink/50 text-burgundy"
                        }`}
                      >
                        {item.category === "fee" ? "Biaya" : "Bahan"}
                      </span>
                      {item.qty && item.qty > 0 ? (
                        <span className="text-[11px] text-muted-plum tabular-nums">
                          {item.qty} pcs
                        </span>
                      ) : (
                        <span className="text-[11px] text-muted-plum">
                          Per item
                        </span>
                      )}
                      {item.unitPrice !== null && (
                        <span className="rounded-full border border-rose-gold/30 bg-card-white px-2 py-0.5 text-[10px] font-semibold text-burgundy tabular-nums">
                          {formatIDR(item.unitPrice)}/pcs
                        </span>
                      )}
                    </div>
                  </div>
                  <p className="shrink-0 text-sm font-bold text-burgundy-dark tabular-nums">
                    {formatIDR(item.totalPrice)}
                  </p>
                </li>
              ))}
            </ul>

            <div className="space-y-1.5 rounded-2xl border border-pale-pink/80 bg-blush-canvas/80 px-4 py-3 text-xs">
              {detailReceipt.discountAmount > 0 && (
                <>
                  <div className="flex items-center justify-between text-muted-plum">
                    <span>Subtotal item</span>
                    <span className="tabular-nums">
                      {formatIDR(
                        detailReceipt.items.reduce(
                          (sum, it) => sum + it.totalPrice,
                          0,
                        ),
                      )}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-profit-text">
                    <span>Diskon</span>
                    <span className="tabular-nums">
                      -{formatIDR(detailReceipt.discountAmount)}
                    </span>
                  </div>
                </>
              )}
              <div className="flex items-center justify-between text-sm font-bold text-burgundy-dark">
                <span>Total Struk</span>
                <span className="tabular-nums">
                  {formatIDR(detailReceipt.totalAmount)}
                </span>
              </div>
              {detailReceipt.notes && (
                <p className="border-t border-pale-pink/70 pt-2 text-xs text-muted-plum">
                  Catatan: {detailReceipt.notes}
                </p>
              )}
            </div>

            {deleteError && (
              <p className="rounded-2xl bg-danger-bg px-3.5 py-2 text-xs font-medium text-danger-text">
                {deleteError}
              </p>
            )}

            {confirmDeleteId === detailReceipt.id ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={deletingId !== null}
                  onClick={() => setConfirmDeleteId(null)}
                  className="min-h-[44px] flex-1 rounded-2xl border border-pale-pink bg-card-white text-xs font-semibold text-burgundy-dark"
                >
                  Batal
                </button>
                <m.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  transition={SPRING_TAP}
                  disabled={deletingId !== null}
                  onClick={() => void handleDeleteReceipt(detailReceipt.id)}
                  className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-2xl bg-danger-text text-xs font-semibold text-card-white disabled:opacity-60"
                >
                  {deletingId === detailReceipt.id ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Trash2 className="h-4 w-4" />
                  )}
                  Yakin Hapus
                </m.button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDeleteId(detailReceipt.id)}
                className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-2xl border border-danger-text/25 bg-danger-bg/65 text-xs font-semibold text-danger-text transition-colors active:bg-danger-bg"
              >
                <Trash2 className="h-4 w-4" strokeWidth={1.9} />
                Hapus Struk Belanja
              </button>
            )}
          </div>
        )}
      </CenterModal>

      {/* Portaled Catat Belanja (Manual & AI Review) Modal */}
      <CenterModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={aiReviewMeta ? "Cek Hasil Scan Struk" : "Catat Belanja"}
        subtitle="Harga satuan /pcs dihitung otomatis dari qty"
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          {/* AI Scan Shortcut or Human-in-the-Loop Review Banner */}
          {aiReviewMeta ? (
            <div className="space-y-2">
              <div className="flex items-start gap-2.5 rounded-2xl border border-rose-gold/40 bg-pale-pink/45 px-3.5 py-2.5 text-xs text-burgundy-dark">
                <Sparkles
                  className="mt-0.5 h-4 w-4 shrink-0 text-burgundy"
                  strokeWidth={2}
                />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">
                    Hasil Scan AI — cek &amp; koreksi sebelum simpan
                  </p>
                  {aiReviewMeta.confidenceNote && (
                    <p className="mt-0.5 text-[11px] text-muted-plum">
                      {aiReviewMeta.confidenceNote}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={openScannerModal}
                  className="shrink-0 rounded-full border border-rose-gold/40 bg-card-white px-2.5 py-1 text-[10px] font-semibold text-burgundy"
                >
                  Scan Ulang
                </button>
              </div>

              {printedTotalDiff !== null && printedTotalDiff !== 0 ? (
                <div className="flex items-start gap-2 rounded-2xl bg-danger-bg px-3.5 py-2.5 text-[11px] font-semibold text-danger-text tabular-nums">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    Total tercetak di struk ({formatIDR(aiReviewMeta.printedTotal ?? 0)})
                    selisih {formatIDR(Math.abs(printedTotalDiff))} dari hitungan
                    item ({formatIDR(draftTotal)}). Cek diskon atau biaya admin.
                  </span>
                </div>
              ) : printedTotalDiff === 0 ? (
                <div className="flex items-center gap-1.5 rounded-full bg-profit-bg px-3 py-1.5 text-[11px] font-semibold text-profit-text tabular-nums">
                  <Check className="h-3.5 w-3.5" strokeWidth={2.3} />
                  Total cocok dengan struk tercetak (
                  {formatIDR(aiReviewMeta.printedTotal ?? 0)})
                </div>
              ) : null}
            </div>
          ) : (
            <button
              type="button"
              onClick={openScannerModal}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl border border-rose-gold/45 bg-pale-pink/35 px-3.5 text-xs font-semibold text-burgundy transition-colors active:bg-pale-pink/55"
            >
              <ScanLine className="h-4 w-4" strokeWidth={2} />
              Scan dari Foto / Galeri dengan AI
            </button>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label
                htmlFor="exp-date"
                className="mb-1 block text-xs font-semibold text-burgundy-dark"
              >
                Tanggal
              </label>
              <input
                id="exp-date"
                type="date"
                required
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
                className="h-11 w-full rounded-2xl border border-pale-pink bg-blush-canvas/80 px-3 text-xs font-medium text-burgundy-dark outline-none focus:border-rose-gold focus:bg-card-white"
              />
            </div>

            <div>
              <span className="mb-1 block text-xs font-semibold text-burgundy-dark">
                Metode Bayar
              </span>
              <div className="grid h-11 grid-cols-2 gap-1 rounded-2xl border border-pale-pink bg-blush-canvas/80 p-1">
                {(["Transfer", "Cash"] as const).map((method) => {
                  const active = paymentMethod === method;
                  return (
                    <button
                      key={method}
                      type="button"
                      onClick={() => setPaymentMethod(method)}
                      className={`rounded-xl text-xs font-semibold transition-colors ${
                        active
                          ? "bg-burgundy text-blush-canvas shadow-sm"
                          : "text-muted-plum"
                      }`}
                    >
                      {method}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div>
            <label
              htmlFor="exp-store"
              className="mb-1 block text-xs font-semibold text-burgundy-dark"
            >
              Nama Toko / Marketplace
            </label>
            <input
              id="exp-store"
              type="text"
              required
              maxLength={80}
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
              placeholder="Misal: Anekabenang, Tiktokshop, Fokus"
              className="h-11 w-full rounded-2xl border border-pale-pink bg-blush-canvas/80 px-3.5 text-sm text-burgundy-dark outline-none placeholder:text-muted-plum/60 focus:border-rose-gold focus:bg-card-white"
            />
          </div>

          <div>
            <label
              htmlFor="exp-funding"
              className="mb-1 block text-xs font-semibold text-burgundy-dark"
            >
              Sumber Dana
            </label>
            <div className="mb-2 flex flex-wrap gap-1.5">
              {fundingSuggestions.map((src) => {
                const selected = fundingSource === src;
                return (
                  <button
                    key={src}
                    type="button"
                    onClick={() => setFundingSource(src)}
                    className={`min-h-[34px] rounded-full border px-3 text-[11px] font-semibold transition-colors ${
                      selected
                        ? "border-burgundy bg-piggy-pink/65 text-burgundy"
                        : "border-pale-pink bg-card-white text-muted-plum"
                    }`}
                  >
                    {src}
                  </button>
                );
              })}
            </div>
            <input
              id="exp-funding"
              type="text"
              required
              maxLength={60}
              value={fundingSource}
              onChange={(e) => setFundingSource(e.target.value)}
              placeholder="Atau ketik sumber dana lain..."
              className="h-11 w-full rounded-2xl border border-pale-pink bg-blush-canvas/80 px-3.5 text-sm text-burgundy-dark outline-none placeholder:text-muted-plum/60 focus:border-rose-gold focus:bg-card-white"
            />
          </div>

          {/* Dynamic Item Rows */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-burgundy-dark">
                Daftar Item ({rows.length})
              </span>
              <button
                type="button"
                onClick={handleAddRow}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-full border border-rose-gold/45 bg-card-white px-3 text-[11px] font-semibold text-burgundy"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={2.2} />
                Tambah Item
              </button>
            </div>

            <div className="space-y-2.5">
              {rows.map((row, idx) => {
                const priceNum = parseNumericInput(row.totalPriceStr);
                const qtyDigits = row.qtyStr.replace(/[^\d]/g, "");
                const qtyNum = qtyDigits.length > 0 ? Number(qtyDigits) : null;
                const unitPrice =
                  qtyNum && qtyNum > 0 ? Math.round(priceNum / qtyNum) : null;

                return (
                  <div
                    key={row.key}
                    className="rounded-2xl border border-pale-pink/90 bg-blush-canvas/70 p-3"
                  >
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-semibold text-muted-plum tabular-nums">
                          #{idx + 1}
                        </span>
                        <div className="inline-flex rounded-full border border-pale-pink bg-card-white p-0.5">
                          {(
                            [
                              { id: "material", label: "Bahan" },
                              { id: "fee", label: "Biaya" },
                            ] as const
                          ).map((cat) => (
                            <button
                              key={cat.id}
                              type="button"
                              onClick={() =>
                                handleUpdateRow(row.key, { category: cat.id })
                              }
                              className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold transition-colors ${
                                row.category === cat.id
                                  ? "bg-burgundy text-blush-canvas"
                                  : "text-muted-plum"
                              }`}
                            >
                              {cat.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {unitPrice !== null && (
                          <span className="rounded-full bg-piggy-pink/55 px-2 py-0.5 text-[10px] font-semibold text-burgundy tabular-nums">
                            {formatIDR(unitPrice)}/pcs
                          </span>
                        )}
                        {rows.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveRow(row.key)}
                            aria-label={`Hapus item ${idx + 1}`}
                            className="flex h-8 w-8 items-center justify-center rounded-full text-danger-text/80 hover:bg-danger-bg"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <input
                      type="text"
                      required
                      maxLength={100}
                      value={row.name}
                      onChange={(e) =>
                        handleUpdateRow(row.key, { name: e.target.value })
                      }
                      placeholder={
                        row.category === "fee"
                          ? "Misal: Ongkir / Biaya Admin"
                          : "Nama bahan (misal: Pipe Pink)"
                      }
                      className="mb-2 h-10 w-full rounded-xl border border-pale-pink bg-card-white px-3 text-xs text-burgundy-dark outline-none placeholder:text-muted-plum/60 focus:border-rose-gold"
                    />

                    <div className="grid grid-cols-5 gap-2">
                      <div className="col-span-3">
                        <input
                          type="text"
                          inputMode="numeric"
                          required
                          value={row.totalPriceStr}
                          onChange={(e) =>
                            handleUpdateRow(row.key, {
                              totalPriceStr: e.target.value.replace(
                                /[^\d]/g,
                                "",
                              ),
                            })
                          }
                          placeholder="Total harga (Rp)"
                          className="h-10 w-full rounded-xl border border-pale-pink bg-card-white px-3 text-xs font-semibold text-burgundy-dark tabular-nums outline-none placeholder:font-normal placeholder:text-muted-plum/60 focus:border-rose-gold"
                        />
                      </div>
                      <div className="col-span-2">
                        <input
                          type="text"
                          inputMode="numeric"
                          value={row.qtyStr}
                          onChange={(e) =>
                            handleUpdateRow(row.key, {
                              qtyStr: e.target.value.replace(/[^\d]/g, ""),
                            })
                          }
                          placeholder="Qty (opsional)"
                          className="h-10 w-full rounded-xl border border-pale-pink bg-card-white px-3 text-xs font-semibold text-burgundy-dark tabular-nums outline-none placeholder:font-normal placeholder:text-muted-plum/60 focus:border-rose-gold"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label
                htmlFor="exp-discount"
                className="mb-1 block text-xs font-semibold text-burgundy-dark"
              >
                Diskon (Opsional)
              </label>
              <input
                id="exp-discount"
                type="text"
                inputMode="numeric"
                value={discountStr}
                onChange={(e) =>
                  setDiscountStr(e.target.value.replace(/[^\d]/g, ""))
                }
                placeholder="0"
                className="h-11 w-full rounded-2xl border border-pale-pink bg-blush-canvas/80 px-3.5 text-sm font-semibold text-burgundy-dark tabular-nums outline-none placeholder:font-normal placeholder:text-muted-plum/60 focus:border-rose-gold focus:bg-card-white"
              />
            </div>
            <div>
              <label
                htmlFor="exp-notes"
                className="mb-1 block text-xs font-semibold text-burgundy-dark"
              >
                Catatan (Opsional)
              </label>
              <input
                id="exp-notes"
                type="text"
                maxLength={200}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Keterangan singkat"
                className="h-11 w-full rounded-2xl border border-pale-pink bg-blush-canvas/80 px-3.5 text-sm text-burgundy-dark outline-none placeholder:text-muted-plum/60 focus:border-rose-gold focus:bg-card-white"
              />
            </div>
          </div>

          {/* Live Total Footer */}
          <div className="flex items-center justify-between rounded-2xl border border-pale-pink/90 bg-blush-canvas px-4 py-3">
            <div>
              <p className="text-[11px] font-medium text-muted-plum">
                Total Struk
              </p>
              {draftDiscount > 0 && (
                <p className="text-[10px] text-profit-text tabular-nums">
                  Diskon -{formatIDR(draftDiscount)}
                </p>
              )}
            </div>
            <p className="text-lg font-bold text-burgundy-dark tabular-nums">
              {formatIDR(draftTotal)}
            </p>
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
            Simpan Belanja
          </m.button>
        </form>
      </CenterModal>
    </>
  );
}
