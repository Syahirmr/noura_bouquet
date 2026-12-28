"use client";

import { AnimatePresence, m } from "framer-motion";
import {
  AlertTriangle,
  BookOpen,
  Calculator,
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  History,
  Layers,
  Loader2,
  Minus,
  Package,
  Pencil,
  Plus,
  RotateCcw,
  Scissors,
  Search,
  Settings2,
  Trash2,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  formatShortIndoDate,
  sortBatchesFifo,
  type InventoryBatchDTO,
} from "@/lib/fifo";
import { formatIDR } from "@/lib/format";
import {
  formatCategoryFallbackLabel,
  formatQty,
  inferInventoryCategory,
  inferInventoryUnit,
  INVENTORY_UNIT_SHORT,
  INVENTORY_UNITS,
  roundQty,
  type InventoryUnit,
} from "@/lib/inventory";
import {
  calculateBouquetPricing,
  type MarginHealthStatus,
} from "@/lib/pricing-utils";
import type { RecipeWithLiveCogsDTO } from "@/lib/recipes";
import { getQtyStep, isFractionalUnit } from "@/lib/unit-utils";
import { BotanicalHeroWatermark } from "./BotanicalMarks";
import { CenterModal } from "./CenterModal";
import {
  ConfirmActionModal,
  type ConfirmActionDetail,
  type ConfirmActionTone,
} from "./ConfirmActionModal";
import { MaterialWasteModal } from "./MaterialWasteModal";
import { PricingCalculatorSheet } from "./PricingCalculatorSheet";
import { SwipeToast, type SwipeToastTone } from "./SwipeToast";

export type InventoryCategoryDTO = {
  id: number;
  slug: string;
  label: string;
  sortOrder: number;
};

export type InventoryItemDTO = {
  id: number;
  name: string;
  category: string;
  unit: InventoryUnit;
  stockQty: number;
  minStock: number;
  unitPrice: number;
  lastPurchaseTotal: number;
  wastePercent: number;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  batches: InventoryBatchDTO[];
  oldestBatchDate: string | null;
};

type CategoryFilter = "all" | string;
type StatusFilterMode = "fifo" | "low" | "newest" | "most";
type PageSizeOption = 10 | 20 | 50 | "all";
type MaterialsTab = "stock" | "recipes";

type WasteLogDTO = {
  id: number;
  inventoryItemId: number | null;
  itemName: string;
  unit: string;
  qty: number;
  fifoCost: number;
  notes: string | null;
  createdAt: string;
};

type MaterialPendingAction =
  | { kind: "undoWaste"; log: WasteLogDTO }
  | { kind: "deleteItem"; item: InventoryItemDTO }
  | { kind: "deleteCategory"; cat: InventoryCategoryDTO; itemCount: number };

const RECIPE_HEALTH_META: Record<
  MarginHealthStatus,
  { label: string; className: string }
> = {
  loss: { label: "Rugi", className: "bg-danger-bg text-danger-text" },
  thin: { label: "Tipis", className: "bg-amber-100 text-amber-800" },
  healthy: { label: "Sehat", className: "bg-profit-bg text-profit-text" },
  strong: { label: "Mantap", className: "bg-profit-bg text-profit-text" },
};

function formatWasteTimestampWib(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(dt);
}

const STATUS_MODES: { id: StatusFilterMode; label: string }[] = [
  { id: "fifo", label: "Terlama (FIFO)" },
  { id: "low", label: "Habis / Menipis" },
  { id: "newest", label: "Baru Ditambah" },
  { id: "most", label: "Terbanyak" },
];

const PAGE_SIZE_OPTIONS: { value: PageSizeOption; label: string }[] = [
  { value: 10, label: "10" },
  { value: 20, label: "20" },
  { value: 50, label: "50" },
  { value: "all", label: "Semua" },
];

const PAGE_SIZE_STORAGE_KEY = "noura_stok_page_size";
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

type MaterialsClientProps = {
  items: InventoryItemDTO[];
  categories: InventoryCategoryDTO[];
  recipes: RecipeWithLiveCogsDTO[];
  defaultLaborRatePerHour: number;
  defaultOverheadPercent: number;
  todayWib: string;
};

export function MaterialsClient({
  items,
  categories,
  recipes,
  defaultLaborRatePerHour,
  defaultOverheadPercent,
  todayWib,
}: MaterialsClientProps) {
  const router = useRouter();

  const [activeTab, setActiveTab] = useState<MaterialsTab>("stock");
  const [recipeList, setRecipeList] =
    useState<RecipeWithLiveCogsDTO[]>(recipes);
  const [studioLaborRate, setStudioLaborRate] = useState(
    defaultLaborRatePerHour,
  );
  const [studioOverhead, setStudioOverhead] = useState(defaultOverheadPercent);

  const [calcOpen, setCalcOpen] = useState(false);
  const [calcMode, setCalcMode] = useState<"recipe" | "quick">("quick");
  const [calcRecipeId, setCalcRecipeId] = useState<number | null>(null);

  // Material Waste Modal & Undo History state
  const [wasteTarget, setWasteTarget] = useState<InventoryItemDTO | null>(null);
  const [wasteHistoryOpen, setWasteHistoryOpen] = useState(false);
  const [wasteLogs, setWasteLogs] = useState<WasteLogDTO[]>([]);
  const [monthWasteCost, setMonthWasteCost] = useState(0);
  const [totalWasteCost, setTotalWasteCost] = useState(0);
  const [wasteLoading, setWasteLoading] = useState(false);
  const [undoingWasteId, setUndoingWasteId] = useState<number | null>(null);
  const [wasteHistoryError, setWasteHistoryError] = useState<string | null>(
    null,
  );

  const loadWasteHistory = async () => {
    setWasteLoading(true);
    setWasteHistoryError(null);
    try {
      const res = await fetch("/api/inventory/waste?limit=30", {
        cache: "no-store",
      });
      const data = (await res.json().catch(() => null)) as {
        logs?: WasteLogDTO[];
        totalWasteCost?: number;
        monthWasteCost?: number;
        error?: string;
      } | null;

      if (!res.ok || !data?.logs) {
        setWasteHistoryError(
          data?.error ?? "Gagal memuat riwayat bahan rusak.",
        );
        return;
      }
      setWasteLogs(data.logs);
      setTotalWasteCost(data.totalWasteCost ?? 0);
      setMonthWasteCost(data.monthWasteCost ?? 0);
    } catch {
      setWasteHistoryError("Koneksi terganggu. Silakan coba lagi.");
    } finally {
      setWasteLoading(false);
    }
  };

  const handleOpenWasteHistory = () => {
    setWasteHistoryOpen(true);
    void loadWasteHistory();
  };

  const handleUndoWasteLog = async (logId: number) => {
    if (undoingWasteId !== null) return;
    setUndoingWasteId(logId);
    setWasteHistoryError(null);
    try {
      const res = await fetch(`/api/inventory/waste/${logId}`, {
        method: "DELETE",
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
      } | null;

      if (!res.ok || !data?.ok) {
        setWasteHistoryError(
          data?.error ?? "Gagal membatalkan catatan bahan rusak.",
        );
        return;
      }

      await loadWasteHistory();
      router.refresh();
      setToast({
        message: "Catatan rusak dibatalkan & stok FIFO dikembalikan.",
        tone: "emerald",
      });
    } catch {
      setWasteHistoryError("Koneksi terganggu. Silakan coba lagi.");
    } finally {
      setUndoingWasteId(null);
    }
  };

  useEffect(() => {
    setRecipeList(recipes);
  }, [recipes]);

  useEffect(() => {
    setStudioLaborRate(defaultLaborRatePerHour);
  }, [defaultLaborRatePerHour]);

  useEffect(() => {
    setStudioOverhead(defaultOverheadPercent);
  }, [defaultOverheadPercent]);

  const openCalculator = (mode: "recipe" | "quick", recipeId?: number) => {
    setCalcMode(mode);
    setCalcRecipeId(recipeId ?? null);
    setCalcOpen(true);
  };

  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("all");
  const [statusMode, setStatusMode] = useState<StatusFilterMode>("fifo");

  // Pagination state (SSR-safe default 10; localStorage restored strictly inside useEffect)
  const [pageSize, setPageSize] = useState<PageSizeOption>(10);
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(PAGE_SIZE_STORAGE_KEY);
      if (saved === "10") setPageSize(10);
      else if (saved === "20") setPageSize(20);
      else if (saved === "50") setPageSize(50);
      else if (saved === "all") setPageSize("all");
    } catch {
      // Ignore storage access errors in restricted webviews
    }
  }, []);

  const handleSelectPageSize = (nextSize: PageSizeOption) => {
    setPageSize(nextSize);
    setCurrentPage(1);
    try {
      window.localStorage.setItem(PAGE_SIZE_STORAGE_KEY, String(nextSize));
    } catch {
      // Ignore storage write errors
    }
  };

  // Reset to page 1 whenever filters or query change
  useEffect(() => {
    setCurrentPage(1);
  }, [query, categoryFilter, statusMode]);

  // Dynamic category label lookup
  const categoryLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const cat of categories) {
      map.set(cat.slug, cat.label);
    }
    return map;
  }, [categories]);

  const getCategoryLabel = (slug: string): string =>
    categoryLabelMap.get(slug) ?? formatCategoryFallbackLabel(slug);

  const categoryUsageCount = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of items) {
      counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
    }
    return counts;
  }, [items]);

  // Category Manager Modal state
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [newCatLabel, setNewCatLabel] = useState("");
  const [catAdding, setCatAdding] = useState(false);
  const [renamingCatId, setRenamingCatId] = useState<number | null>(null);
  const [renameCatDraft, setRenameCatDraft] = useState("");
  const [catBusyId, setCatBusyId] = useState<number | null>(null);
  const [catError, setCatError] = useState<string | null>(null);

  // Create Stock Modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [cName, setCName] = useState("");
  const [cCategory, setCCategory] = useState<string>(
    categories[0]?.slug ?? "bunga",
  );
  const [cCategoryTouched, setCCategoryTouched] = useState(false);
  const [cUnit, setCUnit] = useState<InventoryUnit>("pcs");
  const [cUnitTouched, setCUnitTouched] = useState(false);
  const [cStockStr, setCStockStr] = useState("10");
  const [cMinStockStr, setCMinStockStr] = useState("5");
  const [cTotalStr, setCTotalStr] = useState("");
  const [cUnitPriceStr, setCUnitPriceStr] = useState("");
  const [cUnitPriceManual, setCUnitPriceManual] = useState(false);
  const [cPurchasedDate, setCPurchasedDate] = useState(todayWib);
  const [cNotes, setCNotes] = useState("");
  const [cSaving, setCSaving] = useState(false);
  const [cError, setCError] = useState<string | null>(null);

  // Manage/Edit Stock Modal state
  const [editingItem, setEditingItem] = useState<InventoryItemDTO | null>(null);
  const [eName, setEName] = useState("");
  const [eCategory, setECategory] = useState<string>("lainnya");
  const [eUnit, setEUnit] = useState<InventoryUnit>("pcs");
  const [eStockStr, setEStockStr] = useState("0");
  const [eMinStockStr, setEMinStockStr] = useState("5");
  const [eTotalStr, setETotalStr] = useState("0");
  const [eUnitPriceStr, setEUnitPriceStr] = useState("0");
  const [eNotes, setENotes] = useState("");
  const [editingBatchId, setEditingBatchId] = useState<number | null>(null);
  const [batchDateDraft, setBatchDateDraft] = useState("");
  const [batchSavingId, setBatchSavingId] = useState<number | null>(null);
  const [restockOpen, setRestockOpen] = useState(false);
  const [rDate, setRDate] = useState(todayWib);
  const [rQtyStr, setRQtyStr] = useState("");
  const [rTotalStr, setRTotalStr] = useState("");
  const [rSaving, setRSaving] = useState(false);
  const [eSaving, setESaving] = useState(false);
  const [editInfoOpen, setEditInfoOpen] = useState(false);
  const [opnameOpen, setOpnameOpen] = useState(false);
  const [opnameQtyStr, setOpnameQtyStr] = useState("0");
  const [opnameConfirm, setOpnameConfirm] = useState(false);
  const [opnameSaving, setOpnameSaving] = useState(false);
  const [pendingAction, setPendingAction] =
    useState<MaterialPendingAction | null>(null);
  const [toast, setToast] = useState<{
    message: string;
    tone: SwipeToastTone;
  } | null>(null);
  const [eDeleting, setEDeleting] = useState(false);
  const [eError, setEError] = useState<string | null>(null);

  const resetCreateForm = useCallback(() => {
    setCName("");
    setCCategory(categories[0]?.slug ?? "lainnya");
    setCCategoryTouched(false);
    setCUnit("pcs");
    setCUnitTouched(false);
    setCStockStr("10");
    setCMinStockStr("5");
    setCTotalStr("");
    setCUnitPriceStr("");
    setCUnitPriceManual(false);
    setCPurchasedDate(todayWib);
    setCNotes("");
    setCError(null);
  }, [categories, todayWib]);

  // Wire Speed Dial ?new=1 & same-route noura:open-material event
  useEffect(() => {
    const handleOpenMaterialEvent = () => {
      setActiveTab("stock");
      resetCreateForm();
      setCreateOpen(true);
    };
    window.addEventListener("noura:open-material", handleOpenMaterialEvent);

    const params = new URLSearchParams(window.location.search);
    if (params.get("new") === "1") {
      setActiveTab("stock");
      resetCreateForm();
      setCreateOpen(true);
      params.delete("new");
      const qs = params.toString();
      router.replace(qs ? `/materials?${qs}` : "/materials", { scroll: false });
    }

    return () => {
      window.removeEventListener(
        "noura:open-material",
        handleOpenMaterialEvent,
      );
    };
  }, [resetCreateForm, router]);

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
    setEditingBatchId(null);
    setBatchDateDraft("");
    setRestockOpen(false);
    setRDate(todayWib);
    setRQtyStr("");
    setRTotalStr("");
    setEditInfoOpen(false);
    setOpnameOpen(false);
    setOpnameQtyStr(String(roundQty(item.stockQty)));
    setOpnameConfirm(false);
    setEError(null);
  };

  const matchedExistingItem = useMemo(() => {
    const normalized = cName.trim().toLowerCase();
    if (!normalized) return null;
    return (
      items.find((it) => it.name.trim().toLowerCase() === normalized) ?? null
    );
  }, [cName, items]);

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
      const catLabel = (
        categoryLabelMap.get(item.category) ??
        formatCategoryFallbackLabel(item.category)
      ).toLowerCase();
      return (
        item.name.toLowerCase().includes(q) || catLabel.includes(q)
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

    // Default FIFO mode: stockQty > 0 sorted by oldestBatchDate ASC, empty items at bottom
    return [...list].sort((a, b) => {
      const aHasStock = a.stockQty > 0 ? 0 : 1;
      const bHasStock = b.stockQty > 0 ? 0 : 1;
      if (aHasStock !== bHasStock) return aHasStock - bHasStock;

      const aDate = a.oldestBatchDate ?? "9999-99-99";
      const bDate = b.oldestBatchDate ?? "9999-99-99";
      const dateCmp = aDate.localeCompare(bDate);
      if (dateCmp !== 0) return dateCmp;

      return a.name.localeCompare(b.name, "id");
    });
  }, [items, query, categoryFilter, statusMode, categoryLabelMap]);

  const totalFiltered = filteredItems.length;
  const totalPages =
    pageSize === "all" ? 1 : Math.max(1, Math.ceil(totalFiltered / pageSize));
  const safePage = Math.min(currentPage, totalPages);

  const visibleItems = useMemo(() => {
    if (pageSize === "all") return filteredItems;
    const start = (safePage - 1) * pageSize;
    return filteredItems.slice(start, start + pageSize);
  }, [filteredItems, pageSize, safePage]);

  const rangeStart =
    totalFiltered === 0
      ? 0
      : pageSize === "all"
        ? 1
        : (safePage - 1) * pageSize + 1;
  const rangeEnd =
    totalFiltered === 0
      ? 0
      : pageSize === "all"
        ? totalFiltered
        : Math.min(totalFiltered, safePage * pageSize);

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
    const trimmed = val.trim();
    const existingMatch = trimmed
      ? items.find(
          (it) => it.name.trim().toLowerCase() === trimmed.toLowerCase(),
        )
      : null;

    if (existingMatch) {
      if (!cCategoryTouched && categoryLabelMap.has(existingMatch.category)) {
        setCCategory(existingMatch.category);
      }
      if (!cUnitTouched) {
        setCUnit(existingMatch.unit);
      }
      return;
    }

    if (trimmed.length >= 2) {
      if (!cCategoryTouched) {
        const inferred = inferInventoryCategory(val);
        if (categoryLabelMap.has(inferred)) {
          setCCategory(inferred);
        }
      }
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
          purchasedDate: cPurchasedDate || todayWib,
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

  const handleSaveOpname = async () => {
    if (!editingItem || opnameSaving || eSaving) return;
    const targetStock = roundQty(parseDecimalInput(opnameQtyStr));
    const currentStock = roundQty(editingItem.stockQty);
    if (roundQty(targetStock - currentStock) === 0) {
      setOpnameConfirm(false);
      return;
    }

    setOpnameSaving(true);
    setEError(null);
    try {
      const res = await fetch(`/api/inventory/${editingItem.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stockQty: targetStock }),
      });

      const data = (await res.json().catch(() => null)) as {
        item?: InventoryItemDTO;
        error?: string;
      } | null;

      if (!res.ok || !data?.item) {
        setEError(data?.error ?? "Gagal menyimpan koreksi opname stok.");
        return;
      }

      setEditingItem(data.item);
      setEStockStr(String(roundQty(data.item.stockQty)));
      setOpnameQtyStr(String(roundQty(data.item.stockQty)));
      setEUnitPriceStr(String(data.item.unitPrice));
      setOpnameConfirm(false);
      setOpnameOpen(false);
      router.refresh();
      setToast({
        message: `Stok ${data.item.name} dikoreksi ke ${formatQty(data.item.stockQty)} ${data.item.unit}.`,
        tone: "emerald",
      });
    } catch {
      setEError("Koneksi terganggu. Silakan coba lagi.");
    } finally {
      setOpnameSaving(false);
    }
  };

  const handleSaveBatchDate = async (batchId: number) => {
    if (!editingItem || !batchDateDraft) return;
    setBatchSavingId(batchId);
    setEError(null);
    try {
      const res = await fetch(`/api/inventory/${editingItem.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          updateBatch: {
            batchId,
            purchasedDate: batchDateDraft,
          },
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        item?: InventoryItemDTO;
        error?: string;
      } | null;

      if (!res.ok || !data?.item) {
        setEError(data?.error ?? "Gagal mengubah tanggal kloter.");
        return;
      }

      setEditingItem(data.item);
      setEUnitPriceStr(String(data.item.unitPrice));
      setEditingBatchId(null);
      setBatchDateDraft("");
      router.refresh();
    } catch {
      setEError("Koneksi terganggu. Silakan coba lagi.");
    } finally {
      setBatchSavingId(null);
    }
  };

  const rQtyNum = parseDecimalInput(rQtyStr);
  const rTotalNum = parseIntInput(rTotalStr);
  const rAutoUnitPrice =
    rQtyNum > 0
      ? Math.round(rTotalNum / rQtyNum)
      : (editingItem?.unitPrice ?? 0);

  const handleSaveRestockBatch = async () => {
    if (!editingItem || rSaving) return;
    if (rQtyNum <= 0) {
      setEError("Jumlah restock harus lebih dari 0.");
      return;
    }

    setRSaving(true);
    setEError(null);
    try {
      const res = await fetch(`/api/inventory/${editingItem.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          addBatch: {
            purchasedDate: rDate || todayWib,
            qty: rQtyNum,
            totalCost: rTotalNum,
            unitPrice: rAutoUnitPrice,
          },
        }),
      });

      const data = (await res.json().catch(() => null)) as {
        item?: InventoryItemDTO;
        error?: string;
      } | null;

      if (!res.ok || !data?.item) {
        setEError(data?.error ?? "Gagal menambah kloter restock.");
        return;
      }

      setEditingItem(data.item);
      setEStockStr(String(roundQty(data.item.stockQty)));
      setOpnameQtyStr(String(roundQty(data.item.stockQty)));
      setOpnameConfirm(false);
      setEUnitPriceStr(String(data.item.unitPrice));
      setETotalStr(String(data.item.lastPurchaseTotal));
      setRestockOpen(false);
      setRDate(todayWib);
      setRQtyStr("");
      setRTotalStr("");
      router.refresh();
    } catch {
      setEError("Koneksi terganggu. Silakan coba lagi.");
    } finally {
      setRSaving(false);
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
          stockQty: roundQty(editingItem.stockQty),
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
      router.refresh();
    } catch {
      setEError("Koneksi terganggu. Silakan coba lagi.");
    } finally {
      setEDeleting(false);
    }
  };

  // Custom Category CRUD handlers
  const handleAddCategory = async (event: React.FormEvent) => {
    event.preventDefault();
    const label = newCatLabel.trim();
    if (!label) {
      setCatError("Nama kategori wajib diisi.");
      return;
    }

    setCatAdding(true);
    setCatError(null);
    try {
      const res = await fetch("/api/inventory/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label }),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;

      if (!res.ok) {
        setCatError(data?.error ?? "Gagal menambah kategori.");
        return;
      }

      setNewCatLabel("");
      router.refresh();
    } catch {
      setCatError("Koneksi terganggu. Silakan coba lagi.");
    } finally {
      setCatAdding(false);
    }
  };

  const handleRenameCategory = async (catId: number) => {
    const label = renameCatDraft.trim();
    if (!label) {
      setCatError("Nama kategori tidak boleh kosong.");
      return;
    }

    setCatBusyId(catId);
    setCatError(null);
    try {
      const res = await fetch(`/api/inventory/categories/${catId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label }),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;

      if (!res.ok) {
        setCatError(data?.error ?? "Gagal mengubah nama kategori.");
        return;
      }

      setRenamingCatId(null);
      setRenameCatDraft("");
      router.refresh();
    } catch {
      setCatError("Koneksi terganggu. Silakan coba lagi.");
    } finally {
      setCatBusyId(null);
    }
  };

  const handleDeleteCategory = async (cat: InventoryCategoryDTO) => {
    if (cat.slug === "lainnya") return;
    setCatBusyId(cat.id);
    setCatError(null);
    try {
      const res = await fetch(`/api/inventory/categories/${cat.id}`, {
        method: "DELETE",
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;

      if (!res.ok) {
        setCatError(data?.error ?? "Gagal menghapus kategori.");
        return;
      }

      if (categoryFilter === cat.slug) {
        setCategoryFilter("all");
      }
      router.refresh();
    } catch {
      setCatError("Koneksi terganggu. Silakan coba lagi.");
    } finally {
      setCatBusyId(null);
    }
  };

  return (
    <>
      {/* Velvet Inventory Summary Bar — 2-row mobile-first layout (360px+ safe) */}
      <section className="surface-velvet relative mb-4 overflow-hidden rounded-[28px] p-4 sm:p-4.5 text-blush-canvas">
        <BotanicalHeroWatermark className="animate-botanical-sway pointer-events-none absolute -bottom-10 -right-8 h-44 w-44 text-piggy-pink/[0.11]" />

        <div className="relative z-10">
          {/* Row 1: Full-Width Metric + Status Badge */}
          <div className="min-w-0">
            <p className="text-xs text-pale-pink/80">Total Inventori Studio</p>
            <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
              <p className="text-2xl font-bold leading-tight tracking-tight text-blush-canvas tabular-nums sm:text-[28px]">
                {summary.totalKinds} Jenis
              </p>
              {summary.alertCount > 0 ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#FF94A8]/20 px-2.5 py-0.5 text-[11px] font-semibold text-[#FFD5DD] tabular-nums">
                  <AlertTriangle className="h-3 w-3 shrink-0" />
                  {summary.alertCount} menipis / habis
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#8DE0B4]/20 px-2.5 py-0.5 text-[11px] font-semibold text-[#C9F5DD]">
                  <Check className="h-3 w-3 shrink-0" />
                  Semua stok aman
                </span>
              )}
            </div>
          </div>

          {/* Row 2: Balanced Action Bar */}
          <div className="mt-3.5 grid grid-cols-2 gap-2.5">
            <m.button
              type="button"
              whileTap={{ scale: 0.97 }}
              transition={SPRING_TAP}
              onClick={() => {
                resetCreateForm();
                setCreateOpen(true);
              }}
              className="btn-rose-satin inline-flex min-h-[42px] items-center justify-center gap-1 whitespace-nowrap rounded-full px-3.5 text-xs font-bold text-burgundy-dark transition-transform duration-150 active:scale-[0.97]"
            >
              <Plus className="h-4 w-4 shrink-0" strokeWidth={2.3} />
              Tambah Stok
            </m.button>

            <m.button
              type="button"
              whileTap={{ scale: 0.97 }}
              transition={SPRING_TAP}
              onClick={() =>
                openCalculator(activeTab === "recipes" ? "recipe" : "quick")
              }
              aria-label="Buka Kalkulator Harga & Margin"
              className="inline-flex min-h-[42px] items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-white/28 bg-white/14 px-3.5 text-xs font-semibold text-[var(--theme-on-primary)] backdrop-blur-xs transition-all duration-150 active:scale-[0.97] active:bg-white/24"
            >
              <Calculator className="h-3.5 w-3.5 shrink-0" strokeWidth={2.2} />
              Kalkulator
            </m.button>
          </div>
        </div>
      </section>

      {/* Clean Top View Tabs with Smooth CSS Sliding Pill: Stok Bahan | Resep Buket */}
      <div className="surface-ceramic relative mb-3 grid grid-cols-2 overflow-hidden rounded-2xl p-1">
        <span
          aria-hidden="true"
          className={`btn-burgundy pointer-events-none absolute bottom-1 left-1 top-1 w-[calc(50%-4px)] rounded-xl shadow-xs transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
            activeTab === "recipes" ? "translate-x-full" : "translate-x-0"
          }`}
        />
        {(
          [
            {
              id: "stock",
              label: `Stok Bahan (${items.length})`,
              icon: Package,
            },
            {
              id: "recipes",
              label: `Resep Buket (${recipeList.length})`,
              icon: BookOpen,
            },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.id;
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`relative z-10 flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-semibold tabular-nums transition-colors duration-150 ${
                active
                  ? "text-[var(--theme-on-primary)]"
                  : "text-muted-plum hover:text-burgundy-dark"
              }`}
            >
              <Icon className="h-3.5 w-3.5" strokeWidth={2} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === "recipes" ? (
        <section aria-label="Daftar Resep Buket" className="space-y-2.5">
          {recipeList.length === 0 ? (
            <div className="surface-ceramic rounded-[26px] p-6 text-center">
              <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-piggy-pink/55 text-burgundy">
                <BookOpen className="h-6 w-6" strokeWidth={1.8} />
              </span>
              <p className="font-serif text-xl font-semibold text-burgundy-dark">
                Belum ada resep tersimpan
              </p>
              <p className="mt-1 text-xs text-muted-plum">
                Simpan resep saat mencatat order di tab Order, atau pakai
                Simulasi Cepat untuk hitung harga buket dadakan.
              </p>
              <m.button
                type="button"
                whileTap={{ scale: 0.96 }}
                transition={SPRING_TAP}
                onClick={() => openCalculator("quick")}
                className="btn-burgundy mt-4 inline-flex min-h-[42px] items-center gap-1.5 rounded-2xl px-4 text-xs font-semibold"
              >
                <Calculator className="h-4 w-4" strokeWidth={2} />
                Buka Simulasi Cepat
              </m.button>
            </div>
          ) : (
            recipeList.map((recipe) => {
              const sim = calculateBouquetPricing({
                lines: recipe.items.map((it) => ({
                  id: it.inventoryItemId,
                  name: it.name,
                  qty: it.qtyUsed,
                  unitCost: it.unitPrice,
                  wastePercent: it.wastePercent ?? 0,
                })),
                extraCost: recipe.miscCost,
                laborMinutes: recipe.laborMinutes,
                laborRatePerHour: studioLaborRate,
                overheadPercent: recipe.overheadPercent,
                targetMarginPercent: recipe.targetMarginPercent,
                currentSellingPrice:
                  recipe.defaultSellingPrice > 0
                    ? recipe.defaultSellingPrice
                    : null,
              });
              const health = sim.currentEvaluation
                ? RECIPE_HEALTH_META[sim.currentEvaluation.health]
                : null;

              return (
                <article
                  key={recipe.id}
                  className="surface-ceramic rounded-[24px] p-4"
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h2 className="truncate text-sm font-bold text-burgundy-dark">
                          {recipe.name}
                        </h2>
                        {health && (
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${health.className}`}
                          >
                            {health.label}
                          </span>
                        )}
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-muted-plum tabular-nums">
                        <span>
                          HPP Penuh{" "}
                          <strong className="font-semibold text-burgundy-dark">
                            {formatIDR(sim.totalHpp)}
                          </strong>
                        </span>
                        {recipe.defaultSellingPrice > 0 ? (
                          <span>
                            Jual{" "}
                            <strong className="font-semibold text-burgundy">
                              {formatIDR(recipe.defaultSellingPrice)}
                            </strong>
                          </span>
                        ) : (
                          <span>
                            Saran{" "}
                            <strong className="font-semibold text-burgundy">
                              {formatIDR(sim.suggestedPrice)}
                            </strong>
                          </span>
                        )}
                      </div>
                    </div>

                    <m.button
                      type="button"
                      whileTap={{ scale: 0.95 }}
                      transition={SPRING_TAP}
                      onClick={() => openCalculator("recipe", recipe.id)}
                      className="btn-burgundy inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[11px] font-semibold"
                    >
                      <Calculator className="h-3.5 w-3.5" strokeWidth={2.1} />
                      Hitung Harga
                    </m.button>
                  </div>

                  {(recipe.items.length > 0 ||
                    recipe.miscCostItems.length > 0) && (
                    <p className="mt-2.5 border-t border-burgundy/[0.07] pt-2 text-[11px] leading-relaxed text-muted-plum tabular-nums">
                      {[
                        ...recipe.items.map(
                          (it) =>
                            `${formatQty(it.qtyUsed)} ${INVENTORY_UNIT_SHORT[it.unit]} ${it.name}`,
                        ),
                        ...recipe.miscCostItems.map(
                          (mItem) =>
                            `${mItem.label} ${formatIDR(mItem.amount)}`,
                        ),
                      ].join(" · ")}
                    </p>
                  )}
                </article>
              );
            })
          )}
        </section>
      ) : (
        <>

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

      {/* Dynamic Category Filter Pills + Manage Categories Pill */}
      <div className="scrollbar-rose scroll-fade-x mb-2 flex snap-x snap-proximity scroll-px-4 items-center gap-1.5 overflow-x-auto pb-1.5 pr-6">
        <m.button
          type="button"
          whileTap={{ scale: 0.97 }}
          transition={SPRING_TAP}
          onClick={() => setCategoryFilter("all")}
          className={`min-h-[36px] shrink-0 snap-start rounded-full px-3.5 text-xs font-semibold transition-all duration-150 active:scale-[0.97] ${
            categoryFilter === "all"
              ? "btn-burgundy text-blush-canvas"
              : "surface-ceramic text-muted-plum"
          }`}
        >
          Semua
        </m.button>

        {categories.map((cat) => {
          const active = categoryFilter === cat.slug;
          return (
            <m.button
              key={cat.id}
              type="button"
              whileTap={{ scale: 0.97 }}
              transition={SPRING_TAP}
              onClick={() => setCategoryFilter(cat.slug)}
              className={`min-h-[36px] shrink-0 snap-start rounded-full px-3.5 text-xs font-semibold transition-all duration-150 active:scale-[0.97] ${
                active
                  ? "btn-burgundy text-blush-canvas"
                  : "surface-ceramic text-muted-plum"
              }`}
            >
              {cat.label}
            </m.button>
          );
        })}

        <m.button
          type="button"
          whileTap={{ scale: 0.97 }}
          transition={SPRING_TAP}
          onClick={() => {
            setCatError(null);
            setRenamingCatId(null);
            setCatModalOpen(true);
          }}
          aria-label="Atur kategori stok"
          className="inline-flex min-h-[36px] shrink-0 snap-start items-center gap-1 rounded-full border border-dashed border-rose-gold/65 bg-pale-pink/35 px-3 text-xs font-semibold text-burgundy transition-transform duration-150 active:scale-[0.97]"
        >
          <Settings2 className="h-3.5 w-3.5" strokeWidth={2} />
          Kategori
        </m.button>

        <m.button
          type="button"
          whileTap={{ scale: 0.97 }}
          transition={SPRING_TAP}
          onClick={handleOpenWasteHistory}
          aria-label="Lihat riwayat bahan rusak"
          className="inline-flex min-h-[36px] shrink-0 snap-start items-center gap-1 rounded-full border border-danger-text/20 bg-danger-bg/65 px-3 text-xs font-semibold text-danger-text transition-transform duration-150 active:scale-[0.97]"
        >
          <History className="h-3.5 w-3.5" strokeWidth={2} />
          Riwayat Rusak
        </m.button>
      </div>

      {/* Stock Status / Sort Pills */}
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="scrollbar-rose scroll-fade-x flex snap-x snap-proximity scroll-px-4 items-center gap-1.5 overflow-x-auto pb-1.5 pr-6">
          {STATUS_MODES.map((mode) => {
            const active = statusMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => setStatusMode(mode.id)}
                className={`min-h-[32px] shrink-0 snap-start rounded-full border px-3 text-[11px] font-semibold transition-all duration-150 active:scale-[0.97] ${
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
        <span className="shrink-0 pb-1 text-[11px] font-medium text-muted-plum tabular-nums">
          {totalFiltered} item
        </span>
      </div>

      {/* Excel-Aligned Ceramic Table + Configurable Pagination Footer */}
      {totalFiltered === 0 ? (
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
            {visibleItems.map((item) => {
              const isEmpty = item.stockQty <= 0;
              const isLow = !isEmpty && item.stockQty <= item.minStock;
              const unitShort = INVENTORY_UNIT_SHORT[item.unit];
              const activeBatchCount = item.batches.filter(
                (b) => b.remainingQty > 0,
              ).length;

              return (
                <div
                  key={item.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => openEditModal(item)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      openEditModal(item);
                    }
                  }}
                  className="grid min-h-[60px] w-full cursor-pointer grid-cols-[minmax(0,1.55fr)_0.75fr_0.95fr_0.9fr] items-center gap-1.5 px-3.5 py-2.5 text-left transition-colors active:bg-pale-pink/35"
                >
                  {/* Col 1: Bahan + dynamic category label + oldest FIFO batch cue + alert badge + Catat Rusak */}
                  <div className="min-w-0 pr-1">
                    <p className="truncate text-xs font-semibold text-burgundy-dark">
                      {item.name}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-1">
                      <span className="rounded-full bg-blush-canvas px-1.5 py-0.5 text-[9.5px] font-medium text-muted-plum">
                        {getCategoryLabel(item.category)}
                      </span>
                      {item.oldestBatchDate && !isEmpty && (
                        <span className="rounded-full bg-pale-pink/55 px-1.5 py-0.5 text-[9.5px] font-medium text-burgundy/85 tabular-nums">
                          Sejak {formatShortIndoDate(item.oldestBatchDate)}
                        </span>
                      )}
                      {activeBatchCount > 1 && (
                        <span className="rounded-full border border-rose-gold/35 bg-card-white px-1.5 py-0.5 text-[9px] font-semibold text-burgundy tabular-nums">
                          {activeBatchCount} kloter
                        </span>
                      )}
                      {isEmpty ? (
                        <span className="rounded-full bg-danger-bg px-1.5 py-0.5 text-[9.5px] font-semibold text-danger-text">
                          Habis
                        </span>
                      ) : isLow ? (
                        <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[9.5px] font-semibold text-amber-800">
                          Menipis
                        </span>
                      ) : null}
                      {!isEmpty && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setWasteTarget(item);
                          }}
                          aria-label={`Catat rusak untuk ${item.name}`}
                          className="inline-flex items-center gap-0.5 rounded-full border border-danger-text/20 bg-danger-bg/65 px-1.5 py-0.5 text-[9.5px] font-semibold text-danger-text transition-colors hover:bg-danger-bg"
                        >
                          <Scissors className="h-2.5 w-2.5" strokeWidth={2.2} />
                          Rusak
                        </button>
                      )}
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
                </div>
              );
            })}
          </div>

          {/* Compact Table Footer: Row-Limit Selector + Pagination */}
          <div className="space-y-2.5 border-t border-burgundy/10 bg-blush-canvas/70 px-3.5 py-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-muted-plum">
                Baris
              </span>
              <div className="flex items-center gap-1">
                {PAGE_SIZE_OPTIONS.map((opt) => {
                  const active = pageSize === opt.value;
                  return (
                    <button
                      key={String(opt.value)}
                      type="button"
                      onClick={() => handleSelectPageSize(opt.value)}
                      className={`min-h-[30px] rounded-full px-2.5 text-[11px] font-semibold tabular-nums transition-colors ${
                        active
                          ? "bg-burgundy text-blush-canvas shadow-sm"
                          : "border border-pale-pink bg-card-white text-muted-plum"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] text-muted-plum tabular-nums">
                Menampilkan {rangeStart}–{rangeEnd} dari {totalFiltered} bahan
              </p>

              {pageSize !== "all" && totalPages > 1 && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    aria-label="Halaman sebelumnya"
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-pale-pink bg-card-white text-burgundy disabled:opacity-35"
                  >
                    <ChevronLeft className="h-4 w-4" strokeWidth={2.2} />
                  </button>
                  <span className="px-1 text-[11px] font-semibold text-burgundy-dark tabular-nums">
                    Hal {safePage} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() =>
                      setCurrentPage((p) => Math.min(totalPages, p + 1))
                    }
                    aria-label="Halaman berikutnya"
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-pale-pink bg-card-white text-burgundy disabled:opacity-35"
                  >
                    <ChevronRight className="h-4 w-4" strokeWidth={2.2} />
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>
      )}
        </>
      )}

      {/* Portaled Atur Kategori Stok Modal */}
      <CenterModal
        open={catModalOpen}
        onClose={() => {
          setCatModalOpen(false);
          setRenamingCatId(null);
          setCatError(null);
        }}
        title="Atur Kategori Stok"
        subtitle="Tambah, ubah nama, atau hapus kategori sesuai kebutuhan studio"
      >
        <div className="space-y-4">
          <form onSubmit={handleAddCategory} className="flex items-center gap-2">
            <input
              type="text"
              maxLength={32}
              value={newCatLabel}
              onChange={(e) => setNewCatLabel(e.target.value)}
              placeholder="Misal: Dried Flower, Box Kado"
              className="h-11 flex-1 rounded-2xl border border-pale-pink bg-blush-canvas/80 px-3.5 text-sm text-burgundy-dark outline-none placeholder:text-muted-plum/60 focus:border-rose-gold focus:bg-card-white"
            />
            <m.button
              type="submit"
              whileTap={{ scale: 0.95 }}
              transition={SPRING_TAP}
              disabled={catAdding}
              className="btn-burgundy inline-flex h-11 shrink-0 items-center gap-1 rounded-2xl px-4 text-xs font-semibold text-blush-canvas disabled:opacity-60"
            >
              {catAdding ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" strokeWidth={2.2} />
              )}
              Tambah
            </m.button>
          </form>

          {catError && (
            <p className="rounded-2xl bg-danger-bg px-3.5 py-2 text-xs font-medium text-danger-text">
              {catError}
            </p>
          )}

          <ul className="divide-y divide-burgundy/[0.07] rounded-2xl border border-pale-pink/80 bg-blush-canvas/65">
            {categories.map((cat) => {
              const count = categoryUsageCount.get(cat.slug) ?? 0;
              const isDefaultLainnya = cat.slug === "lainnya";
              const isRenaming = renamingCatId === cat.id;
              const isBusy = catBusyId === cat.id;

              return (
                <li
                  key={cat.id}
                  className="flex min-h-[54px] items-center justify-between gap-2 px-3.5 py-2.5"
                >
                  {isRenaming ? (
                    <div className="flex flex-1 items-center gap-1.5">
                      <input
                        type="text"
                        maxLength={32}
                        value={renameCatDraft}
                        onChange={(e) => setRenameCatDraft(e.target.value)}
                        className="h-9 flex-1 rounded-xl border border-rose-gold bg-card-white px-2.5 text-xs font-semibold text-burgundy-dark outline-none"
                      />
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleRenameCategory(cat.id)}
                        aria-label="Simpan nama kategori"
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
                        onClick={() => setRenamingCatId(null)}
                        aria-label="Batal ubah nama"
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-pale-pink bg-card-white text-muted-plum"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-sm font-semibold text-burgundy-dark">
                            {cat.label}
                          </span>
                          {isDefaultLainnya && (
                            <span className="rounded-full bg-pale-pink/70 px-2 py-0.5 text-[9.5px] font-semibold text-burgundy">
                              Bawaan
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-muted-plum tabular-nums">
                          {count} bahan
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setRenamingCatId(cat.id);
                            setRenameCatDraft(cat.label);
                            setCatError(null);
                          }}
                          aria-label={`Ubah nama kategori ${cat.label}`}
                          className="flex h-9 w-9 items-center justify-center rounded-xl border border-pale-pink bg-card-white text-burgundy"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>

                        {!isDefaultLainnya && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              setPendingAction({
                                kind: "deleteCategory",
                                cat,
                                itemCount: count,
                              })
                            }
                            aria-label={`Hapus kategori ${cat.label}`}
                            className="flex h-9 w-9 items-center justify-center rounded-xl border border-danger-text/20 bg-danger-bg/65 text-danger-text disabled:opacity-50"
                          >
                            {isBusy ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="h-3.5 w-3.5" />
                            )}
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </li>
              );
            })}
          </ul>

          <p className="text-[11px] leading-snug text-muted-plum">
            Jika sebuah kategori dihapus, bahan di dalamnya otomatis dipindah ke{" "}
            <strong className="text-burgundy-dark">Lainnya</strong> tanpa
            menghapus data stok.
          </p>
        </div>
      </CenterModal>

      {/* Portaled Kelola Stok Modal */}
      <CenterModal
        open={editingItem !== null}
        onClose={() => {
          setEditingItem(null);
          setEditInfoOpen(false);
          setOpnameOpen(false);
          setOpnameConfirm(false);
          setEError(null);
        }}
        title="Kelola Stok"
        subtitle={editingItem?.name}
      >
        {editingItem && (() => {
          const itemFractional = isFractionalUnit(editingItem.unit);
          const itemStep = getQtyStep(editingItem.unit);
          const unitShort = INVENTORY_UNIT_SHORT[editingItem.unit];
          const currentStock = roundQty(editingItem.stockQty);
          const targetOpnameQty = roundQty(parseDecimalInput(opnameQtyStr));
          const opnameDelta = roundQty(targetOpnameQty - currentStock);
          const activeBatches = sortBatchesFifo(editingItem.batches).filter(
            (b) => b.remainingQty > 0,
          );

          return (
            <div className="space-y-3.5">
              {/* Part 1: Header & Current Stock Summary */}
              <div className="rounded-2xl border border-pale-pink/90 bg-blush-canvas/85 p-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="text-[11px] font-semibold text-muted-plum">
                      Sisa Stok Saat Ini
                    </span>
                    <p className="mt-0.5 text-xl font-bold text-burgundy-dark tabular-nums">
                      {formatQty(editingItem.stockQty)}{" "}
                      <span className="text-xs font-medium text-muted-plum">
                        {editingItem.unit}
                      </span>
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="text-[11px] font-semibold text-muted-plum">
                      Harga FIFO Aktif
                    </span>
                    <p className="mt-0.5 text-sm font-bold text-burgundy tabular-nums">
                      {formatIDR(editingItem.unitPrice)}/{unitShort}
                    </p>
                  </div>
                </div>
              </div>

              {/* Part 2: Quick Correct-Door Actions */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={editingItem.stockQty <= 0}
                  onClick={() => {
                    const target = editingItem;
                    setEditingItem(null);
                    setWasteTarget(target);
                  }}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border border-danger-text/25 bg-danger-bg/70 px-3 text-xs font-semibold text-danger-text transition-transform duration-150 active:scale-[0.97] disabled:opacity-45"
                >
                  <Scissors className="h-3.5 w-3.5 shrink-0" strokeWidth={2.1} />
                  Catat Bahan Rusak
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setEditInfoOpen((prev) => !prev);
                    setEError(null);
                  }}
                  aria-expanded={editInfoOpen}
                  className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border px-3 text-xs font-semibold transition-all duration-150 active:scale-[0.97] ${
                    editInfoOpen
                      ? "border-burgundy bg-burgundy text-blush-canvas shadow-sm"
                      : "border-pale-pink bg-card-white text-burgundy-dark"
                  }`}
                >
                  <Pencil className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
                  Edit Info Bahan
                </button>
              </div>

              {/* Collapsible Metadata Edit Form (toggled by Edit Info Bahan) */}
              {editInfoOpen && (
                <form
                  onSubmit={handleEditSubmit}
                  className="space-y-3 rounded-2xl border border-pale-pink/90 bg-card-white p-3.5"
                >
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
                        onChange={(e) => setECategory(e.target.value)}
                        className="h-11 w-full rounded-2xl border border-pale-pink bg-blush-canvas/80 px-3 text-xs font-semibold text-burgundy-dark outline-none focus:border-rose-gold focus:bg-card-white"
                      >
                        {categories.map((cat) => (
                          <option key={cat.id} value={cat.slug}>
                            {cat.label}
                          </option>
                        ))}
                        {!categoryLabelMap.has(eCategory) && (
                          <option value={eCategory}>
                            {formatCategoryFallbackLabel(eCategory)}
                          </option>
                        )}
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
                        onChange={(e) =>
                          setEUnit(e.target.value as InventoryUnit)
                        }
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

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label
                        htmlFor="edit-inv-min"
                        className="mb-1 block text-xs font-semibold text-burgundy-dark"
                      >
                        Batas Menipis ({eUnit})
                      </label>
                      <input
                        id="edit-inv-min"
                        type="text"
                        inputMode={
                          isFractionalUnit(eUnit) ? "decimal" : "numeric"
                        }
                        value={eMinStockStr}
                        onChange={(e) =>
                          setEMinStockStr(sanitizeDecimalTyping(e.target.value))
                        }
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
                      htmlFor="edit-inv-total"
                      className="mb-1 block text-xs font-semibold text-burgundy-dark"
                    >
                      Harga Total Beli Terakhir (Rp)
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

                  <m.button
                    type="submit"
                    whileTap={{ scale: 0.97 }}
                    transition={SPRING_TAP}
                    disabled={eSaving || opnameSaving || eDeleting}
                    className="btn-burgundy flex h-11 w-full items-center justify-center gap-2 rounded-2xl px-4 text-xs font-semibold text-card-white transition-transform duration-150 active:scale-[0.97] disabled:opacity-60"
                  >
                    {eSaving ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Check className="h-4 w-4" strokeWidth={2.2} />
                    )}
                    Simpan Info Bahan
                  </m.button>
                </form>
              )}

              {/* Part 3: Collapsible Samakan Stok Rak (Manual) Accordion */}
              <div className="overflow-hidden rounded-2xl border border-pale-pink/90 bg-card-white">
                <button
                  type="button"
                  onClick={() => {
                    setOpnameOpen((prev) => {
                      const next = !prev;
                      if (next) {
                        setOpnameQtyStr(String(currentStock));
                        setOpnameConfirm(false);
                      }
                      return next;
                    });
                    setEError(null);
                  }}
                  aria-expanded={opnameOpen}
                  className="flex min-h-[46px] w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left"
                >
                  <span className="inline-flex items-center gap-2 text-xs font-bold text-burgundy-dark">
                    <ClipboardCheck
                      className="h-4 w-4 text-burgundy"
                      strokeWidth={2}
                    />
                    Samakan Stok Rak (Manual)
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 text-muted-plum transition-transform duration-200 ${
                      opnameOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>

                <AnimatePresence initial={false}>
                  {opnameOpen && (
                    <m.div
                      key="opname-accordion-body"
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                      className="overflow-hidden"
                    >
                      <div className="space-y-3 border-t border-pale-pink/75 bg-blush-canvas/55 px-3.5 py-3">
                    <p className="rounded-xl border border-pale-pink/80 bg-card-white/90 px-3 py-2 text-[11px] leading-snug text-muted-plum">
                      Khusus samakan stok dengan hitungan rak fisik. Untuk beli
                      baru pakai menu{" "}
                      <strong className="font-semibold text-burgundy-dark">
                        Belanja
                      </strong>
                      ; untuk bahan sobek/gagal pakai{" "}
                      <strong className="font-semibold text-danger-text">
                        Catat Rusak
                      </strong>
                      .
                    </p>

                    <div>
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <label
                          htmlFor="opname-physical-qty"
                          className="text-xs font-semibold text-burgundy-dark"
                        >
                          Stok Fisik Sebenarnya ({editingItem.unit})
                        </label>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold tabular-nums ${
                            opnameDelta === 0
                              ? "bg-pale-pink/60 text-muted-plum"
                              : opnameDelta < 0
                                ? "bg-danger-bg text-danger-text"
                                : "bg-profit-bg text-profit-text"
                          }`}
                        >
                          {opnameDelta === 0
                            ? "Sesuai sistem"
                            : `Selisih: ${opnameDelta > 0 ? "+" : "−"}${formatQty(Math.abs(opnameDelta))} ${unitShort}`}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={targetOpnameQty <= 0 || opnameSaving}
                          onClick={() => {
                            const next = roundQty(
                              Math.max(0, targetOpnameQty - itemStep),
                            );
                            setOpnameQtyStr(String(next));
                            setOpnameConfirm(false);
                          }}
                          aria-label={`Kurangi ${itemStep} ${editingItem.unit}`}
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-pale-pink bg-card-white text-burgundy-dark transition-transform duration-150 active:scale-[0.95] disabled:opacity-35"
                        >
                          <Minus className="h-4 w-4" strokeWidth={2.2} />
                        </button>

                        <input
                          id="opname-physical-qty"
                          type="text"
                          inputMode={itemFractional ? "decimal" : "numeric"}
                          value={opnameQtyStr}
                          onChange={(e) => {
                            const nextVal = itemFractional
                              ? sanitizeDecimalTyping(e.target.value)
                              : e.target.value.replace(/[^\d]/g, "");
                            setOpnameQtyStr(nextVal);
                            setOpnameConfirm(false);
                          }}
                          className="h-11 flex-1 rounded-2xl border border-pale-pink bg-card-white px-3 text-center text-sm font-bold text-burgundy-dark tabular-nums outline-none focus:border-rose-gold"
                        />

                        <button
                          type="button"
                          disabled={opnameSaving}
                          onClick={() => {
                            const next = roundQty(targetOpnameQty + itemStep);
                            setOpnameQtyStr(String(next));
                            setOpnameConfirm(false);
                          }}
                          aria-label={`Tambah ${itemStep} ${editingItem.unit}`}
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-pale-pink bg-card-white text-burgundy-dark transition-transform duration-150 active:scale-[0.95] disabled:opacity-35"
                        >
                          <Plus className="h-4 w-4" strokeWidth={2.2} />
                        </button>
                      </div>
                    </div>

                    {opnameConfirm && opnameDelta !== 0 ? (
                      <div className="space-y-2 rounded-xl border border-amber-300/75 bg-amber-50/90 p-3">
                        <p className="text-xs font-semibold text-amber-900 tabular-nums">
                          Yakin ubah stok dari{" "}
                          <strong>
                            {formatQty(currentStock)} {unitShort}
                          </strong>{" "}
                          ke{" "}
                          <strong>
                            {formatQty(targetOpnameQty)} {unitShort}
                          </strong>
                          ?
                        </p>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={opnameSaving}
                            onClick={() => setOpnameConfirm(false)}
                            className="min-h-[40px] flex-1 rounded-xl border border-pale-pink bg-card-white text-xs font-semibold text-burgundy-dark transition-transform duration-150 active:scale-[0.97]"
                          >
                            Batal
                          </button>
                          <button
                            type="button"
                            disabled={opnameSaving}
                            onClick={() => void handleSaveOpname()}
                            className="btn-burgundy flex min-h-[40px] flex-[1.4] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition-transform duration-150 active:scale-[0.97] disabled:opacity-60"
                          >
                            {opnameSaving ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Check className="h-3.5 w-3.5" strokeWidth={2.4} />
                            )}
                            Ya, Simpan Koreksi
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={opnameDelta === 0 || opnameSaving}
                        onClick={() => setOpnameConfirm(true)}
                        className="btn-burgundy flex h-11 w-full items-center justify-center gap-1.5 rounded-2xl px-4 text-xs font-semibold transition-transform duration-150 active:scale-[0.97] disabled:opacity-45"
                      >
                        <Check className="h-4 w-4" strokeWidth={2.2} />
                        Simpan Koreksi Stok
                      </button>
                    )}
                      </div>
                    </m.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Active FIFO Batches + Inline + Restock Section */}
              <div className="rounded-2xl border border-pale-pink/90 bg-card-white p-3">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Layers className="h-3.5 w-3.5 text-burgundy" />
                      <span className="text-xs font-semibold text-burgundy-dark">
                        Kloter Aktif (FIFO)
                      </span>
                      <span className="text-[10.5px] font-medium text-muted-plum tabular-nums">
                        · {activeBatches.length} kloter
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setRestockOpen((v) => !v);
                        setEError(null);
                      }}
                      className={`inline-flex min-h-[30px] shrink-0 items-center gap-1 rounded-full border px-2.5 text-[11px] font-semibold transition-colors ${
                        restockOpen
                          ? "border-burgundy bg-burgundy text-blush-canvas"
                          : "border-rose-gold/50 bg-pale-pink/40 text-burgundy"
                      }`}
                    >
                      <Plus className="h-3 w-3" strokeWidth={2.3} />
                      Restock
                    </button>
                  </div>

                  {/* Inline Restock Form */}
                  {restockOpen && (
                    <div className="mb-2.5 space-y-2 rounded-xl border border-rose-gold/45 bg-pale-pink/25 p-2.5">
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label
                            htmlFor="restock-date"
                            className="mb-1 block text-[10.5px] font-semibold text-burgundy-dark"
                          >
                            Tanggal Beli
                          </label>
                          <input
                            id="restock-date"
                            type="date"
                            value={rDate}
                            onChange={(e) => setRDate(e.target.value)}
                            className="h-9 w-full rounded-xl border border-pale-pink bg-card-white px-2.5 text-xs font-medium text-burgundy-dark outline-none focus:border-rose-gold"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="restock-qty"
                            className="mb-1 block text-[10.5px] font-semibold text-burgundy-dark"
                          >
                            Jumlah ({unitShort})
                          </label>
                          <input
                            id="restock-qty"
                            type="text"
                            inputMode={itemFractional ? "decimal" : "numeric"}
                            value={rQtyStr}
                            onChange={(e) =>
                              setRQtyStr(sanitizeDecimalTyping(e.target.value))
                            }
                            placeholder="10"
                            className="h-9 w-full rounded-xl border border-pale-pink bg-card-white px-2.5 text-xs font-semibold text-burgundy-dark tabular-nums outline-none placeholder:font-normal placeholder:text-muted-plum/60 focus:border-rose-gold"
                          />
                        </div>
                      </div>

                      <div>
                        <div className="mb-1 flex items-center justify-between gap-2">
                          <label
                            htmlFor="restock-total"
                            className="text-[10.5px] font-semibold text-burgundy-dark"
                          >
                            Total Harga (Rp)
                          </label>
                          {rQtyNum > 0 && (
                            <span className="text-[10px] font-semibold text-burgundy tabular-nums">
                              ≈ {formatIDR(rAutoUnitPrice)}/{unitShort}
                            </span>
                          )}
                        </div>
                        <input
                          id="restock-total"
                          type="text"
                          inputMode="numeric"
                          value={rTotalStr}
                          onChange={(e) =>
                            setRTotalStr(e.target.value.replace(/[^\d]/g, ""))
                          }
                          placeholder="15000"
                          className="h-9 w-full rounded-xl border border-pale-pink bg-card-white px-2.5 text-xs font-semibold text-burgundy-dark tabular-nums outline-none placeholder:font-normal placeholder:text-muted-plum/60 focus:border-rose-gold"
                        />
                      </div>

                      <div className="flex items-center gap-1.5 pt-0.5">
                        <button
                          type="button"
                          disabled={rSaving}
                          onClick={() => setRestockOpen(false)}
                          className="min-h-[36px] flex-1 rounded-xl border border-pale-pink bg-card-white text-[11px] font-semibold text-muted-plum"
                        >
                          Batal
                        </button>
                        <button
                          type="button"
                          disabled={rSaving}
                          onClick={() => void handleSaveRestockBatch()}
                          className="btn-burgundy flex min-h-[36px] flex-[1.5] items-center justify-center gap-1.5 rounded-xl px-3 text-[11px] font-semibold text-blush-canvas transition-transform duration-150 active:scale-[0.97] disabled:opacity-60"
                        >
                          {rSaving ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Check className="h-3.5 w-3.5" strokeWidth={2.2} />
                          )}
                          Simpan Restock
                        </button>
                      </div>
                    </div>
                  )}

                  {activeBatches.length === 0 ? (
                    <p className="py-1 text-[11px] text-muted-plum">
                      Belum ada kloter aktif. Klik{" "}
                      <strong className="text-burgundy">+ Restock</strong> di
                      atas untuk menambah stok masuk baru.
                    </p>
                  ) : (
                    <ul className="space-y-1.5">
                    {activeBatches.map((batch, idx) => {
                      const isEditingThis = editingBatchId === batch.id;
                      const isSavingThis = batchSavingId === batch.id;
                      return (
                        <li
                          key={batch.id}
                          className="rounded-xl border border-pale-pink/75 bg-blush-canvas/65 px-2.5 py-2 text-[11px]"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0 flex-1 tabular-nums">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`rounded-full px-1.5 py-0.5 text-[9.5px] font-bold ${
                                    idx === 0
                                      ? "bg-burgundy text-blush-canvas"
                                      : "bg-pale-pink/75 text-burgundy-dark"
                                  }`}
                                >
                                  #{idx + 1}
                                  {idx === 0 ? " Terlama" : ""}
                                </span>
                                <span className="font-semibold text-burgundy-dark">
                                  {formatShortIndoDate(batch.purchasedDate)}
                                </span>
                                <span className="text-muted-plum">·</span>
                                <span className="font-semibold text-burgundy-dark">
                                  Sisa {formatQty(batch.remainingQty)}{" "}
                                  {unitShort}
                                </span>
                                <span className="text-muted-plum">·</span>
                                <span className="font-bold text-burgundy">
                                  @{formatIDR(batch.unitPrice)}
                                </span>
                              </div>
                            </div>

                            {!isEditingThis && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingBatchId(batch.id);
                                  setBatchDateDraft(batch.purchasedDate);
                                }}
                                aria-label={`Ubah tanggal kloter ${idx + 1}`}
                                className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg border border-pale-pink bg-card-white px-2 text-[10px] font-semibold text-burgundy"
                              >
                                <Calendar className="h-3 w-3" />
                                Tgl
                              </button>
                            )}
                          </div>

                          {isEditingThis && (
                            <div className="mt-2 flex items-center gap-1.5">
                              <input
                                type="date"
                                value={batchDateDraft}
                                onChange={(e) =>
                                  setBatchDateDraft(e.target.value)
                                }
                                className="h-8 flex-1 rounded-lg border border-rose-gold bg-card-white px-2 text-xs font-medium text-burgundy-dark outline-none"
                              />
                              <button
                                type="button"
                                disabled={isSavingThis}
                                onClick={() => void handleSaveBatchDate(batch.id)}
                                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-burgundy text-blush-canvas disabled:opacity-50"
                                aria-label="Simpan tanggal kloter"
                              >
                                {isSavingThis ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Check className="h-3.5 w-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                disabled={isSavingThis}
                                onClick={() => {
                                  setEditingBatchId(null);
                                  setBatchDateDraft("");
                                }}
                                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-pale-pink bg-card-white text-muted-plum"
                                aria-label="Batal ubah tanggal kloter"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                  )}
              </div>

              {eError && (
                <p className="rounded-2xl bg-danger-bg px-3.5 py-2 text-xs font-medium text-danger-text">
                  {eError}
                </p>
              )}

              {/* Guarded Permanent Delete */}
              <button
                type="button"
                disabled={eDeleting}
                onClick={() =>
                  setPendingAction({ kind: "deleteItem", item: editingItem })
                }
                className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-2xl border border-danger-text/25 bg-danger-bg/65 text-xs font-semibold text-danger-text transition-transform duration-150 active:scale-[0.97] disabled:opacity-60"
              >
                <Trash2 className="h-4 w-4" strokeWidth={1.9} />
                Hapus Item Stok
              </button>
            </div>
          );
        })()}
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
              list="noura-existing-material-names"
              required
              maxLength={100}
              value={cName}
              onChange={(e) => handleCreateNameChange(e.target.value)}
              placeholder="Misal: Pita Satin Blush, Lem Tembak, Pipe Pink"
              className="h-11 w-full rounded-2xl border border-pale-pink bg-blush-canvas/80 px-3.5 text-sm text-burgundy-dark outline-none placeholder:text-muted-plum/60 focus:border-rose-gold focus:bg-card-white"
            />
            <datalist id="noura-existing-material-names">
              {items.map((it) => (
                <option key={it.id} value={it.name} />
              ))}
            </datalist>
            {matchedExistingItem && (
              <p className="mt-1.5 rounded-xl border border-rose-gold/40 bg-pale-pink/45 px-3 py-1.5 text-[11px] font-medium leading-snug text-burgundy">
                Bahan ini sudah ada — otomatis masuk sebagai stok masuk baru
                (kloter FIFO).
              </p>
            )}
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
                  setCCategory(e.target.value);
                  setCCategoryTouched(true);
                }}
                className="h-11 w-full rounded-2xl border border-pale-pink bg-blush-canvas/80 px-3 text-xs font-semibold text-burgundy-dark outline-none focus:border-rose-gold focus:bg-card-white"
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.slug}>
                    {cat.label}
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
              htmlFor="add-inv-date"
              className="mb-1 block text-xs font-semibold text-burgundy-dark"
            >
              Tanggal Beli
            </label>
            <input
              id="add-inv-date"
              type="date"
              required
              value={cPurchasedDate}
              onChange={(e) => setCPurchasedDate(e.target.value)}
              className="h-11 w-full rounded-2xl border border-pale-pink bg-blush-canvas/80 px-3.5 text-xs font-medium text-burgundy-dark outline-none focus:border-rose-gold focus:bg-card-white"
            />
            <p className="mt-1 text-[10.5px] leading-snug text-muted-plum">
              Ubah ke tanggal lama jika mencatat stok sisa sebelumnya (untuk
              urutan FIFO).
            </p>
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

      <PricingCalculatorSheet
        isOpen={calcOpen}
        onClose={() => setCalcOpen(false)}
        recipes={recipeList}
        materials={items}
        defaultLaborRatePerHour={studioLaborRate}
        defaultOverheadPercent={studioOverhead}
        initialRecipeId={calcRecipeId}
        initialMode={calcMode}
        onRecipeUpdated={(updated) => {
          setRecipeList((prev) =>
            prev.map((r) => (r.id === updated.id ? updated : r)),
          );
        }}
        onStudioDefaultsUpdated={(defaults) => {
          setStudioLaborRate(defaults.defaultLaborRatePerHour);
          setStudioOverhead(defaults.defaultOverheadPercent);
        }}
      />

      {/* Catat Bahan Rusak Modal */}
      <MaterialWasteModal
        open={wasteTarget !== null}
        onClose={() => setWasteTarget(null)}
        material={wasteTarget}
      />

      {/* Riwayat Bahan Rusak & 1-Tap Undo Modal */}
      <CenterModal
        open={wasteHistoryOpen}
        onClose={() => {
          setWasteHistoryOpen(false);
          setWasteHistoryError(null);
        }}
        title="Riwayat Bahan Rusak"
        subtitle="Otomatis terhitung ke Laba Bersih · bisa dibatalkan jika salah catat"
      >
        <div className="space-y-3.5">
          <div className="grid grid-cols-2 gap-2 rounded-2xl border border-danger-text/15 bg-danger-bg/60 p-3">
            <div>
              <p className="text-[10px] font-medium text-muted-plum">
                Rusak Bulan Ini
              </p>
              <p className="mt-0.5 text-sm font-bold text-danger-text tabular-nums">
                −{formatIDR(monthWasteCost)}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[10px] font-medium text-muted-plum">
                Total Akumulasi
              </p>
              <p className="mt-0.5 text-sm font-bold text-burgundy-dark tabular-nums">
                −{formatIDR(totalWasteCost)}
              </p>
            </div>
          </div>

          {wasteHistoryError && (
            <p className="rounded-2xl bg-danger-bg px-3.5 py-2 text-xs font-medium text-danger-text">
              {wasteHistoryError}
            </p>
          )}

          {wasteLoading ? (
            <ul
              aria-busy="true"
              aria-label="Memuat riwayat bahan rusak"
              className="space-y-2"
            >
              {[0, 1, 2].map((idx) => (
                <li
                  key={idx}
                  className="rounded-2xl border border-pale-pink/80 bg-blush-canvas/70 p-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 space-y-2">
                      <div className="h-3.5 w-32 animate-pulse rounded-full bg-[var(--theme-soft-bg)] motion-reduce:animate-none" />
                      <div className="h-3 w-24 animate-pulse rounded-full bg-[var(--theme-soft-bg)]/75 motion-reduce:animate-none" />
                    </div>
                    <div className="space-y-1.5 text-right">
                      <div className="ml-auto h-3.5 w-16 animate-pulse rounded-full bg-[var(--theme-soft-bg)] motion-reduce:animate-none" />
                      <div className="ml-auto h-6 w-18 animate-pulse rounded-full bg-[var(--theme-soft-bg)]/75 motion-reduce:animate-none" />
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          ) : wasteLogs.length === 0 ? (
            <div className="rounded-2xl border border-pale-pink bg-blush-canvas/70 p-6 text-center">
              <p className="font-serif text-lg font-semibold text-burgundy-dark">
                Belum ada catatan bahan rusak
              </p>
              <p className="mt-1 text-xs text-muted-plum">
                Gunakan tombol &ldquo;Rusak&rdquo; pada bahan yang sobek/patah
                agar stok dan laba tetap akurat.
              </p>
            </div>
          ) : (
            <ul className="space-y-2">
              {wasteLogs.map((log) => {
                const isUndoing = undoingWasteId === log.id;
                return (
                  <li
                    key={log.id}
                    className="rounded-2xl border border-pale-pink/85 bg-blush-canvas/75 p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold text-burgundy-dark">
                          {log.itemName}
                        </p>
                        <p className="mt-0.5 text-[11px] text-muted-plum tabular-nums">
                          {formatQty(log.qty)} {log.unit} ·{" "}
                          {formatWasteTimestampWib(log.createdAt)}
                        </p>
                        {log.notes && (
                          <p className="mt-1 text-[11px] italic text-burgundy-dark/80">
                            &ldquo;{log.notes}&rdquo;
                          </p>
                        )}
                      </div>

                      <div className="flex shrink-0 flex-col items-end gap-1.5">
                        <span className="text-xs font-bold text-danger-text tabular-nums">
                          −{formatIDR(log.fifoCost)}
                        </span>
                        <button
                          type="button"
                          disabled={undoingWasteId !== null}
                          onClick={() =>
                            setPendingAction({ kind: "undoWaste", log })
                          }
                          className="inline-flex min-h-[28px] items-center gap-1 rounded-full border border-pale-pink bg-card-white px-2.5 text-[10.5px] font-semibold text-burgundy transition-all duration-150 active:scale-[0.97] active:bg-pale-pink/40 disabled:opacity-50"
                        >
                          {isUndoing ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <RotateCcw className="h-3 w-3" strokeWidth={2.1} />
                          )}
                          Batalkan
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </CenterModal>

      {/* Unified 2-Step Verification Modal for Crucial Inventory Actions */}
      {(() => {
        if (!pendingAction) {
          return (
            <ConfirmActionModal
              isOpen={false}
              onClose={() => setPendingAction(null)}
              onConfirm={() => {}}
              title=""
              details={[]}
              confirmLabel=""
            />
          );
        }

        let title = "";
        let tone: ConfirmActionTone = "danger";
        let details: ConfirmActionDetail[] = [];
        let impactNote = "";
        let confirmLabel = "";
        let loading = false;

        if (pendingAction.kind === "undoWaste") {
          const { log } = pendingAction;
          title = "Batalkan Catatan Rusak?";
          tone = "warning";
          details = [
            { label: "Bahan", value: log.itemName },
            {
              label: "Qty Dikembalikan",
              value: `+${formatQty(log.qty)} ${log.unit}`,
              highlight: true,
            },
            {
              label: "Nilai FIFO Dikembalikan",
              value: `+${formatIDR(log.fifoCost)}`,
              highlight: true,
            },
          ];
          impactNote =
            "Stok FIFO akan dikembalikan dan Laba Bersih Beranda bertambah kembali sebesar nilai FIFO tersebut.";
          confirmLabel = "Ya, Batalkan & Kembalikan";
          loading = undoingWasteId === log.id;
        } else if (pendingAction.kind === "deleteItem") {
          const { item } = pendingAction;
          title = "Hapus Item Stok Permanen?";
          tone = "danger";
          details = [
            { label: "Nama Bahan", value: item.name },
            {
              label: "Sisa Stok Saat Ini",
              value: `${formatQty(item.stockQty)} ${item.unit}`,
              highlight: true,
            },
            {
              label: "Harga FIFO Aktif",
              value: `${formatIDR(item.unitPrice)}/${INVENTORY_UNIT_SHORT[item.unit]}`,
            },
          ];
          impactNote =
            "Item stok beserta seluruh kloter FIFO-nya akan dihapus permanen dari inventori studio.";
          confirmLabel = "Ya, Hapus Permanen";
          loading = eDeleting;
        } else {
          const { cat, itemCount } = pendingAction;
          title = "Hapus Kategori Stok?";
          tone = "danger";
          details = [
            { label: "Nama Kategori", value: cat.label },
            {
              label: "Jumlah Bahan",
              value: `${itemCount} bahan`,
              highlight: true,
            },
          ];
          impactNote =
            "Kategori akan dihapus dan bahan di dalamnya otomatis dipindah ke kategori Lainnya.";
          confirmLabel = "Ya, Hapus Kategori";
          loading = catBusyId === cat.id;
        }

        return (
          <ConfirmActionModal
            isOpen={true}
            onClose={() => setPendingAction(null)}
            onConfirm={async () => {
              const current = pendingAction;
              if (current.kind === "undoWaste") {
                await handleUndoWasteLog(current.log.id);
              } else if (current.kind === "deleteItem") {
                await handleDelete();
              } else {
                await handleDeleteCategory(current.cat);
              }
              setPendingAction(null);
            }}
            title={title}
            tone={tone}
            details={details}
            impactNote={impactNote}
            confirmLabel={confirmLabel}
            isLoading={loading}
          />
        );
      })()}
      <SwipeToast
        message={toast?.message ?? null}
        tone={toast?.tone ?? "emerald"}
        onDismiss={() => setToast(null)}
      />
    </>
  );
}
