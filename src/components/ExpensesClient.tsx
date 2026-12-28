"use client";

import { m } from "framer-motion";
import {
  AlertTriangle,
  Check,
  ChevronRight,
  Link2,
  Loader2,
  Pencil,
  Plus,
  ReceiptText,
  ScanLine,
  Settings2,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { formatDateID, formatIDR, getTodayWibIsoDate } from "@/lib/format";
import type { FundingSourceDTO } from "@/lib/funding-sources";
import { BotanicalHeroWatermark } from "./BotanicalMarks";
import { CenterModal } from "./CenterModal";
import { ConfirmActionModal } from "./ConfirmActionModal";
import {
  ReceiptScannerModal,
  type ScannedReceiptResponse,
} from "./ReceiptScannerModal";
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

export type ExistingInventoryOption = {
  id: number;
  name: string;
  unit: string;
  category: string;
};

type ExpensesClientProps = {
  receipts: ExpenseReceiptDTO[];
  budgetName: string;
  initialBudgetAmount: number;
  totalSpent: number;
  existingInventory: ExistingInventoryOption[];
  fundingSources: FundingSourceDTO[];
};

type DraftItemRow = {
  key: string;
  name: string;
  category: "material" | "fee";
  totalPriceStr: string;
  qtyStr: string;
  inventoryItemId: number | null;
};

type AiReviewMeta = {
  printedTotal: number | null;
  confidenceNote: string | null;
  sizeKb: number | null;
};

const SPRING_TAP = { type: "spring" as const, stiffness: 420, damping: 30 };

function createEmptyItemRow(seed: number): DraftItemRow {
  return {
    key: `row-${seed}-${Date.now()}`,
    name: "",
    category: "material",
    totalPriceStr: "",
    qtyStr: "",
    inventoryItemId: null,
  };
}

const FLORIST_TOKEN_ALIASES: Record<string, string> = {
  styrofoam: "sterofoam",
  sterofom: "sterofoam",
  styroform: "sterofoam",
  gabus: "sterofoam",
  selopan: "cellophane",
  selofan: "cellophane",
  cellopane: "cellophane",
  celophane: "cellophane",
  tisu: "tissue",
  tisyu: "tissue",
  solasi: "solatip",
  selotip: "solatip",
  isolasi: "solatip",
  ribbon: "pita",
  flower: "bunga",
  flowers: "bunga",
  plastic: "plastik",
  pipa: "pipe",
  kawat: "pipe",
  bulu: "pipe",
  glue: "lem",
  gluestick: "lem",
  tembak: "tembak",
};

const MARKETPLACE_NOISE_TOKENS = new Set([
  "pcs",
  "pc",
  "pack",
  "pak",
  "lembar",
  "lbr",
  "meter",
  "mtr",
  "roll",
  "rol",
  "batang",
  "btg",
  "tangkai",
  "isi",
  "murah",
  "promo",
  "cod",
  "ready",
  "stok",
  "stock",
  "cm",
  "mm",
  "ukuran",
  "size",
  "warna",
  "motif",
  "polos",
  "premium",
  "tebal",
  "kecil",
  "besar",
  "mini",
  "jumbo",
  "dan",
  "untuk",
  "buket",
  "bouquet",
]);

function normalizeFloristTokens(raw: string): string[] {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((tok) => tok.length >= 2 && !/^\d+$/.test(tok))
    .map((tok) => FLORIST_TOKEN_ALIASES[tok] ?? tok)
    .filter((tok) => !MARKETPLACE_NOISE_TOKENS.has(tok));
  return Array.from(new Set(cleaned));
}

function editDistanceAtMost2(a: string, b: string): number {
  const lenA = a.length;
  const lenB = b.length;
  if (Math.abs(lenA - lenB) > 2) return 3;
  const prev = new Array<number>(lenB + 1);
  const curr = new Array<number>(lenB + 1);
  for (let j = 0; j <= lenB; j += 1) prev[j] = j;
  for (let i = 1; i <= lenA; i += 1) {
    curr[0] = i;
    let rowMin = curr[0];
    for (let j = 1; j <= lenB; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      if (curr[j] < rowMin) rowMin = curr[j];
    }
    if (rowMin > 2) return 3;
    for (let j = 0; j <= lenB; j += 1) prev[j] = curr[j];
  }
  return prev[lenB];
}

type InventoryMatchResult =
  | { kind: "exact"; item: ExistingInventoryOption }
  | { kind: "fuzzy"; item: ExistingInventoryOption }
  | null;

function findBestInventoryMatch(
  rawName: string,
  inventory: ExistingInventoryOption[],
): InventoryMatchResult {
  const normalized = rawName.trim().toLowerCase();
  if (!normalized || inventory.length === 0) return null;

  for (const item of inventory) {
    if (item.name.trim().toLowerCase() === normalized) {
      return { kind: "exact", item };
    }
  }

  const queryTokens = normalizeFloristTokens(normalized);
  if (queryTokens.length === 0) return null;
  const queryCanonical = queryTokens.join(" ");

  let bestItem: ExistingInventoryOption | null = null;
  let bestScore = 0;

  for (const item of inventory) {
    const itemTokens = normalizeFloristTokens(item.name);
    if (itemTokens.length === 0) continue;
    const itemCanonical = itemTokens.join(" ");

    // Strong canonical equivalence (e.g. "Styrofoam 2cm" -> "Sterofoam")
    if (queryCanonical === itemCanonical) {
      return { kind: "fuzzy", item };
    }

    let matchedCount = 0;
    for (const qt of queryTokens) {
      const hasMatch = itemTokens.some(
        (it) =>
          it === qt ||
          (qt.length >= 4 &&
            it.length >= 4 &&
            (it.includes(qt) ||
              qt.includes(it) ||
              editDistanceAtMost2(qt, it) <= 2)),
      );
      if (hasMatch) matchedCount += 1;
    }

    if (matchedCount === 0) continue;

    const minLen = Math.min(queryTokens.length, itemTokens.length);
    const maxLen = Math.max(queryTokens.length, itemTokens.length);
    const overlapRatio = matchedCount / minLen;
    const jaccard = matchedCount / (queryTokens.length + itemTokens.length - matchedCount);
    const score = overlapRatio * 0.7 + jaccard * 0.3;

    // Require strong token alignment so unrelated items don't false-trigger
    const qualifies =
      (minLen === 1 && matchedCount === 1 && maxLen <= 3) ||
      (minLen >= 2 && overlapRatio >= 0.75);

    if (qualifies && score > bestScore) {
      bestScore = score;
      bestItem = item;
    }
  }

  return bestItem && bestScore >= 0.55
    ? { kind: "fuzzy", item: bestItem }
    : null;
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
  existingInventory,
  fundingSources,
}: ExpensesClientProps) {
  const router = useRouter();

  const inventoryById = useMemo(
    () => new Map(existingInventory.map((inv) => [inv.id, inv])),
    [existingInventory],
  );

  const [selectedFunding, setSelectedFunding] = useState<string>("Semua");
  const [detailReceipt, setDetailReceipt] = useState<ExpenseReceiptDTO | null>(
    null,
  );
  const [pendingDeleteReceipt, setPendingDeleteReceipt] =
    useState<ExpenseReceiptDTO | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Funding Source Manager Modal state
  const [walletModalOpen, setWalletModalOpen] = useState(false);
  const [newWalletName, setNewWalletName] = useState("");
  const [newWalletMethod, setNewWalletMethod] = useState<"Transfer" | "Cash">(
    "Transfer",
  );
  const [walletAdding, setWalletAdding] = useState(false);
  const [editingWalletId, setEditingWalletId] = useState<number | null>(null);
  const [editWalletName, setEditWalletName] = useState("");
  const [editWalletMethod, setEditWalletMethod] = useState<"Transfer" | "Cash">(
    "Transfer",
  );
  const [walletBusyId, setWalletBusyId] = useState<number | null>(null);
  const [walletError, setWalletError] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);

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
    const seenLower = new Set<string>();
    const list: string[] = ["Semua"];
    for (const src of fundingSources) {
      const trimmed = src.name.trim();
      if (!trimmed) continue;
      const lower = trimmed.toLowerCase();
      if (!seenLower.has(lower)) {
        seenLower.add(lower);
        list.push(trimmed);
      }
    }
    // Preserve historical/deleted wallet names present on existing receipts
    for (const r of receipts) {
      const trimmed = r.fundingSource.trim();
      if (!trimmed) continue;
      const lower = trimmed.toLowerCase();
      if (!seenLower.has(lower)) {
        seenLower.add(lower);
        list.push(trimmed);
      }
    }
    return list;
  }, [fundingSources, receipts]);

  const walletUsageCount = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of receipts) {
      const key = r.fundingSource.trim().toLowerCase();
      if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return counts;
  }, [receipts]);

  const filteredReceipts = useMemo(() => {
    if (selectedFunding === "Semua") return receipts;
    const targetLower = selectedFunding.trim().toLowerCase();
    return receipts.filter(
      (r) => r.fundingSource.trim().toLowerCase() === targetLower,
    );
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

  const handleScanSuccess = useCallback(
    (scanned: ScannedReceiptResponse, sizeKb: number) => {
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
            inventoryItemId: null,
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
        sizeKb,
      });

      setScanOpen(false);
      setCreateOpen(true);
    },
    [],
  );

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
      const trimmedItemName = row.name.trim();
      const autoMatch =
        row.category === "material" && row.inventoryItemId === null
          ? findBestInventoryMatch(trimmedItemName, existingInventory)
          : null;
      const resolvedInventoryId =
        row.category === "material"
          ? (row.inventoryItemId ??
            (autoMatch?.kind === "exact" ? autoMatch.item.id : null))
          : null;
      return {
        name: trimmedItemName,
        category: row.category,
        totalPrice,
        qty,
        inventoryItemId: resolvedInventoryId,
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
      setPendingDeleteReceipt(null);
      router.refresh();
    } catch {
      setDeleteError("Koneksi terganggu. Silakan coba lagi.");
    } finally {
      setDeletingId(null);
    }
  };

  // Funding Source CRUD handlers
  const handleAddWallet = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = newWalletName.trim();
    if (!trimmed) {
      setWalletError("Nama sumber dana wajib diisi.");
      return;
    }

    setWalletAdding(true);
    setWalletError(null);
    try {
      const res = await fetch("/api/funding-sources", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmed,
          defaultPaymentMethod: newWalletMethod,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;

      if (!res.ok) {
        setWalletError(data?.error ?? "Gagal menambah sumber dana.");
        return;
      }

      setNewWalletName("");
      setNewWalletMethod("Transfer");
      router.refresh();
    } catch {
      setWalletError("Koneksi terganggu. Silakan coba lagi.");
    } finally {
      setWalletAdding(false);
    }
  };

  const handleSaveWalletEdit = async (wallet: FundingSourceDTO) => {
    const trimmed = editWalletName.trim();
    if (!trimmed) {
      setWalletError("Nama sumber dana tidak boleh kosong.");
      return;
    }

    setWalletBusyId(wallet.id);
    setWalletError(null);
    try {
      const res = await fetch(`/api/funding-sources/${wallet.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmed,
          defaultPaymentMethod: editWalletMethod,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;

      if (!res.ok) {
        setWalletError(data?.error ?? "Gagal mengubah sumber dana.");
        return;
      }

      if (
        selectedFunding.trim().toLowerCase() ===
        wallet.name.trim().toLowerCase()
      ) {
        setSelectedFunding(trimmed);
      }
      setEditingWalletId(null);
      setEditWalletName("");
      router.refresh();
    } catch {
      setWalletError("Koneksi terganggu. Silakan coba lagi.");
    } finally {
      setWalletBusyId(null);
    }
  };

  const handleDeleteWallet = async (wallet: FundingSourceDTO) => {
    if (fundingSources.length <= 1) return;
    setWalletBusyId(wallet.id);
    setWalletError(null);
    try {
      const res = await fetch(`/api/funding-sources/${wallet.id}`, {
        method: "DELETE",
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;

      if (!res.ok) {
        setWalletError(data?.error ?? "Gagal menghapus sumber dana.");
        return;
      }

      if (
        selectedFunding.trim().toLowerCase() ===
        wallet.name.trim().toLowerCase()
      ) {
        setSelectedFunding("Semua");
      }
      router.refresh();
    } catch {
      setWalletError("Koneksi terganggu. Silakan coba lagi.");
    } finally {
      setWalletBusyId(null);
    }
  };

  return (
    <>
      {/* Velvet Summary Card with Scan Struk AI + Catat Belanja CTAs */}
      <section className="surface-velvet relative mb-4 overflow-hidden rounded-[28px] p-4 sm:p-4.5 text-blush-canvas">
        <BotanicalHeroWatermark className="animate-botanical-sway pointer-events-none absolute -bottom-10 -right-8 h-44 w-44 text-piggy-pink/[0.11]" />

        <div className="relative z-10 min-w-0">
          <p className="truncate text-xs text-pale-pink/80">{budgetName}</p>
          <p className="mt-1 text-2xl font-bold leading-tight tracking-tight text-blush-canvas tabular-nums sm:text-[30px]">
            <SpringNumber value={totalSpent} />
          </p>
          <p className="mt-1.5 text-xs text-pale-pink/80 tabular-nums">
            {receipts.length} struk · Sisa modal{" "}
            <span className="font-semibold text-blush-canvas">
              {formatIDR(remainingBudget)}
            </span>
          </p>

          <div className="mt-3.5 grid grid-cols-2 gap-2.5">
            <m.button
              type="button"
              whileTap={{ scale: 0.97 }}
              transition={SPRING_TAP}
              onClick={openScannerModal}
              className="btn-rose-satin inline-flex min-h-[42px] items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-bold text-burgundy-dark transition-transform duration-150 active:scale-[0.97]"
            >
              <ScanLine className="h-4 w-4 shrink-0" strokeWidth={2.2} />
              Scan Struk AI
            </m.button>

            <m.button
              type="button"
              whileTap={{ scale: 0.97 }}
              transition={SPRING_TAP}
              onClick={() => {
                resetCreateForm();
                setCreateOpen(true);
              }}
              className="inline-flex min-h-[42px] items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-piggy-pink/35 bg-blush-canvas/12 px-3 text-xs font-semibold text-blush-canvas backdrop-blur-sm transition-transform duration-150 active:scale-[0.97]"
            >
              <Plus className="h-4 w-4 shrink-0" strokeWidth={2.2} />
              Catat Belanja
            </m.button>
          </div>
        </div>
      </section>

      {/* Dynamic Funding-Source Filter Pills + Manage Sources Pill */}
      <div className="scrollbar-rose scroll-fade-x mb-3.5 flex snap-x snap-proximity scroll-px-4 items-center gap-1.5 overflow-x-auto pb-1.5 pr-6">
        {fundingFilters.map((source) => {
          const active = selectedFunding === source;
          return (
            <m.button
              key={source}
              type="button"
              whileTap={{ scale: 0.97 }}
              transition={SPRING_TAP}
              onClick={() => setSelectedFunding(source)}
              className={`min-h-[38px] shrink-0 snap-start rounded-full px-3.5 text-xs font-semibold transition-all duration-150 active:scale-[0.97] ${
                active
                  ? "btn-burgundy text-blush-canvas"
                  : "surface-ceramic text-muted-plum"
              }`}
            >
              {source}
            </m.button>
          );
        })}

        <m.button
          type="button"
          whileTap={{ scale: 0.97 }}
          transition={SPRING_TAP}
          onClick={() => {
            setWalletError(null);
            setEditingWalletId(null);
            setWalletModalOpen(true);
          }}
          aria-label="Atur sumber dana"
          className="inline-flex min-h-[38px] shrink-0 snap-start items-center gap-1 rounded-full border border-dashed border-rose-gold/65 bg-pale-pink/35 px-3 text-xs font-semibold text-burgundy transition-transform duration-150 active:scale-[0.97]"
        >
          <Settings2 className="h-3.5 w-3.5" strokeWidth={2} />
          Sumber
        </m.button>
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
                setPendingDeleteReceipt(null);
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

      {/* Portaled Atur Sumber Dana Modal */}
      <CenterModal
        open={walletModalOpen}
        onClose={() => {
          setWalletModalOpen(false);
          setEditingWalletId(null);
          setWalletError(null);
        }}
        title="Atur Sumber Dana"
        subtitle="Tambah, ubah nama, atau atur metode default tiap dompet studio"
      >
        <div className="space-y-4">
          <form onSubmit={handleAddWallet} className="space-y-2.5">
            <div className="flex items-center gap-2">
              <input
                type="text"
                maxLength={40}
                value={newWalletName}
                onChange={(e) => setNewWalletName(e.target.value)}
                placeholder="Misal: SeaBank, ShopeePay, Kas Kecil"
                className="h-11 flex-1 rounded-2xl border border-pale-pink bg-blush-canvas/80 px-3.5 text-sm text-burgundy-dark outline-none placeholder:text-muted-plum/60 focus:border-rose-gold focus:bg-card-white"
              />
              <m.button
                type="submit"
                whileTap={{ scale: 0.95 }}
                transition={SPRING_TAP}
                disabled={walletAdding}
                className="btn-burgundy inline-flex h-11 shrink-0 items-center gap-1 rounded-2xl px-4 text-xs font-semibold text-blush-canvas disabled:opacity-60"
              >
                {walletAdding ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4" strokeWidth={2.2} />
                )}
                Tambah
              </m.button>
            </div>

            <div className="flex items-center justify-between gap-2 rounded-2xl border border-pale-pink/80 bg-blush-canvas/65 px-3 py-1.5">
              <span className="text-[11px] font-medium text-muted-plum">
                Metode default
              </span>
              <div className="inline-flex rounded-xl border border-pale-pink bg-card-white p-0.5">
                {(["Transfer", "Cash"] as const).map((method) => (
                  <button
                    key={method}
                    type="button"
                    onClick={() => setNewWalletMethod(method)}
                    className={`min-h-[28px] rounded-lg px-3 text-[11px] font-semibold transition-colors ${
                      newWalletMethod === method
                        ? "bg-burgundy text-blush-canvas"
                        : "text-muted-plum"
                    }`}
                  >
                    {method}
                  </button>
                ))}
              </div>
            </div>
          </form>

          {walletError && (
            <p className="rounded-2xl bg-danger-bg px-3.5 py-2 text-xs font-medium text-danger-text">
              {walletError}
            </p>
          )}

          <ul className="divide-y divide-burgundy/[0.07] rounded-2xl border border-pale-pink/80 bg-blush-canvas/65">
            {fundingSources.map((wallet) => {
              const count =
                walletUsageCount.get(wallet.name.trim().toLowerCase()) ?? 0;
              const isEditing = editingWalletId === wallet.id;
              const isBusy = walletBusyId === wallet.id;
              const isOnlyOne = fundingSources.length <= 1;

              return (
                <li
                  key={wallet.id}
                  className="px-3.5 py-2.5"
                >
                  {isEditing ? (
                    <div className="space-y-2">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          maxLength={40}
                          value={editWalletName}
                          onChange={(e) => setEditWalletName(e.target.value)}
                          className="h-9 flex-1 rounded-xl border border-rose-gold bg-card-white px-2.5 text-xs font-semibold text-burgundy-dark outline-none"
                        />
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleSaveWalletEdit(wallet)}
                          aria-label="Simpan perubahan sumber dana"
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-burgundy text-blush-canvas disabled:opacity-50"
                        >
                          {isBusy ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Check className="h-4 w-4" />
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setEditingWalletId(null)}
                          aria-label="Batal ubah sumber dana"
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-pale-pink bg-card-white text-muted-plum"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10.5px] text-muted-plum">
                          Default metode bayar
                        </span>
                        <div className="inline-flex rounded-lg border border-pale-pink bg-card-white p-0.5">
                          {(["Transfer", "Cash"] as const).map((method) => (
                            <button
                              key={method}
                              type="button"
                              onClick={() => setEditWalletMethod(method)}
                              className={`rounded-md px-2.5 py-0.5 text-[10.5px] font-semibold transition-colors ${
                                editWalletMethod === method
                                  ? "bg-burgundy text-blush-canvas"
                                  : "text-muted-plum"
                              }`}
                            >
                              {method}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="flex min-h-[42px] items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-sm font-semibold text-burgundy-dark">
                            {wallet.name}
                          </span>
                          <span className="shrink-0 rounded-full border border-pale-pink bg-card-white px-2 py-0.5 text-[9.5px] font-semibold text-burgundy">
                            {wallet.defaultPaymentMethod}
                          </span>
                        </div>
                        <p className="text-[11px] text-muted-plum tabular-nums">
                          {count} struk
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setEditingWalletId(wallet.id);
                            setEditWalletName(wallet.name);
                            setEditWalletMethod(wallet.defaultPaymentMethod);
                            setWalletError(null);
                          }}
                          aria-label={`Ubah sumber dana ${wallet.name}`}
                          className="flex h-9 w-9 items-center justify-center rounded-xl border border-pale-pink bg-card-white text-burgundy"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>

                        <button
                          type="button"
                          disabled={isBusy || isOnlyOne}
                          onClick={() => void handleDeleteWallet(wallet)}
                          aria-label={`Hapus sumber dana ${wallet.name}`}
                          className="flex h-9 w-9 items-center justify-center rounded-xl border border-danger-text/20 bg-danger-bg/65 text-danger-text disabled:opacity-35"
                        >
                          {isBusy ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>

          <p className="text-[11px] leading-snug text-muted-plum">
            Ubah nama otomatis memperbarui label pada riwayat belanja. Menghapus
            sumber dana tidak menghapus catatan struk lama.
          </p>
        </div>
      </CenterModal>

      {/* Portaled CamScanner-Style AI Receipt Scanner Modal */}
      <ReceiptScannerModal
        open={scanOpen}
        onClose={() => setScanOpen(false)}
        onScanSuccess={handleScanSuccess}
        onFallbackManual={() => {
          setScanOpen(false);
          resetCreateForm();
          setCreateOpen(true);
        }}
      />

      {/* Portaled Detail Modal */}
      <CenterModal
        open={detailReceipt !== null}
        onClose={() => {
          setDetailReceipt(null);
          setPendingDeleteReceipt(null);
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

            <button
              type="button"
              disabled={deletingId !== null}
              onClick={() => setPendingDeleteReceipt(detailReceipt)}
              className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-2xl border border-danger-text/25 bg-danger-bg/65 text-xs font-semibold text-danger-text transition-all duration-150 active:scale-[0.97] active:bg-danger-bg disabled:opacity-60"
            >
              <Trash2 className="h-4 w-4" strokeWidth={1.9} />
              Hapus Struk Belanja
            </button>
          </div>
        )}
      </CenterModal>

      <ConfirmActionModal
        isOpen={pendingDeleteReceipt !== null}
        onClose={() => setPendingDeleteReceipt(null)}
        onConfirm={async () => {
          if (!pendingDeleteReceipt) return;
          await handleDeleteReceipt(pendingDeleteReceipt.id);
          setPendingDeleteReceipt(null);
        }}
        title="Hapus Transaksi Belanja?"
        tone="danger"
        details={
          pendingDeleteReceipt
            ? [
                {
                  label: "Toko / Merchant",
                  value: pendingDeleteReceipt.storeName,
                },
                {
                  label: "Tanggal",
                  value: formatDateID(pendingDeleteReceipt.purchaseDate),
                },
                {
                  label: "Dompet / Bayar",
                  value: `${pendingDeleteReceipt.fundingSource} · ${pendingDeleteReceipt.paymentMethod}`,
                },
                {
                  label: "Nominal Total",
                  value: formatIDR(pendingDeleteReceipt.totalAmount),
                  highlight: true,
                },
              ]
            : []
        }
        impactNote="Transaksi belanja ini akan dihapus permanen beserta kloter stok yang belum terpakai dari struk ini."
        confirmLabel="Ya, Hapus Permanen"
        isLoading={
          pendingDeleteReceipt !== null &&
          deletingId === pendingDeleteReceipt.id
        }
      />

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
            <div className="mb-1 flex items-center justify-between gap-2">
              <label
                htmlFor="exp-funding"
                className="text-xs font-semibold text-burgundy-dark"
              >
                Sumber Dana
              </label>
              <button
                type="button"
                onClick={() => {
                  setWalletError(null);
                  setEditingWalletId(null);
                  setWalletModalOpen(true);
                }}
                className="text-[11px] font-semibold text-burgundy underline underline-offset-2"
              >
                Atur Sumber
              </button>
            </div>
            <div className="mb-2 flex flex-wrap gap-1.5">
              {fundingSources.map((src) => {
                const selected =
                  fundingSource.trim().toLowerCase() ===
                  src.name.trim().toLowerCase();
                return (
                  <button
                    key={src.id}
                    type="button"
                    onClick={() => {
                      setFundingSource(src.name);
                      setPaymentMethod(src.defaultPaymentMethod);
                    }}
                    className={`min-h-[34px] rounded-full border px-3 text-[11px] font-semibold transition-colors ${
                      selected
                        ? "border-burgundy bg-piggy-pink/65 text-burgundy"
                        : "border-pale-pink bg-card-white text-muted-plum"
                    }`}
                  >
                    {src.name}
                  </button>
                );
              })}
            </div>
            <input
              id="exp-funding"
              type="text"
              required
              maxLength={50}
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

            <datalist id="noura-expense-inventory-names">
              {existingInventory.map((inv) => (
                <option key={inv.id} value={inv.name} />
              ))}
            </datalist>

            <div className="space-y-2.5">
              {rows.map((row, idx) => {
                const priceNum = parseNumericInput(row.totalPriceStr);
                const qtyDigits = row.qtyStr.replace(/[^\d]/g, "");
                const qtyNum = qtyDigits.length > 0 ? Number(qtyDigits) : null;
                const unitPrice =
                  qtyNum && qtyNum > 0 ? Math.round(priceNum / qtyNum) : null;

                const isMaterial = row.category === "material";
                const manualLinkedItem =
                  isMaterial && row.inventoryItemId !== null
                    ? (inventoryById.get(row.inventoryItemId) ?? null)
                    : null;
                const matchResult =
                  isMaterial && manualLinkedItem === null
                    ? findBestInventoryMatch(row.name, existingInventory)
                    : null;
                const effectiveLinkedItem =
                  manualLinkedItem ??
                  (matchResult?.kind === "exact" ? matchResult.item : null);
                const fuzzySuggestion =
                  manualLinkedItem === null && matchResult?.kind === "fuzzy"
                    ? matchResult.item
                    : null;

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
                                handleUpdateRow(row.key, {
                                  category: cat.id,
                                  inventoryItemId:
                                    cat.id === "fee"
                                      ? null
                                      : row.inventoryItemId,
                                })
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
                      list={
                        isMaterial
                          ? "noura-expense-inventory-names"
                          : undefined
                      }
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

                    {/* Smart Receipt-to-FIFO Stock Link Bar (material rows only) */}
                    {isMaterial && existingInventory.length > 0 && (
                      <div className="mt-2 space-y-1.5 border-t border-pale-pink/70 pt-2">
                        {effectiveLinkedItem && (
                          <div className="flex items-center justify-between gap-2 rounded-xl bg-profit-bg/80 px-2.5 py-1.5 text-[10.5px] font-semibold text-profit-text">
                            <span className="inline-flex min-w-0 items-center gap-1 truncate">
                              <Check className="h-3 w-3 shrink-0" strokeWidth={2.5} />
                              <span className="truncate">
                                Masuk kloter FIFO: {effectiveLinkedItem.name}
                              </span>
                            </span>
                            {manualLinkedItem && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateRow(row.key, {
                                    inventoryItemId: null,
                                  })
                                }
                                aria-label="Lepas tautan stok lama"
                                className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-card-white/80 text-profit-text"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        )}

                        {fuzzySuggestion && (
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateRow(row.key, {
                                inventoryItemId: fuzzySuggestion.id,
                              })
                            }
                            className="inline-flex min-h-[30px] max-w-full items-center gap-1.5 rounded-full border border-rose-gold/55 bg-pale-pink/55 px-2.5 py-1 text-[10.5px] font-semibold text-burgundy transition-colors active:bg-piggy-pink/70"
                          >
                            <Link2 className="h-3 w-3 shrink-0" />
                            <span className="truncate">
                              Gabung ke &ldquo;{fuzzySuggestion.name}&rdquo;?
                            </span>
                          </button>
                        )}

                        <div className="flex items-center gap-1.5">
                          <Link2 className="h-3 w-3 shrink-0 text-muted-plum" />
                          <select
                            aria-label={`Tautkan item ${idx + 1} ke stok studio`}
                            value={
                              effectiveLinkedItem
                                ? String(effectiveLinkedItem.id)
                                : ""
                            }
                            onChange={(e) => {
                              const rawVal = e.target.value;
                              handleUpdateRow(row.key, {
                                inventoryItemId: rawVal ? Number(rawVal) : null,
                              });
                            }}
                            className="h-8 min-w-0 flex-1 rounded-lg border border-pale-pink/90 bg-card-white px-2 text-[10.5px] font-medium text-burgundy-dark outline-none focus:border-rose-gold"
                          >
                            <option value="">
                              Stok: Buat bahan baru
                            </option>
                            {existingInventory.map((inv) => (
                              <option key={inv.id} value={inv.id}>
                                Gabung ke: {inv.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    )}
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
