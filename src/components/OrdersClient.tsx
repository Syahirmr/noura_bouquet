"use client";

import { AnimatePresence, m } from "framer-motion";
import {
  AlertTriangle,
  BookOpen,
  Calculator,
  Calendar,
  Check,
  ChevronDown,
  ClipboardList,
  Copy,
  Loader2,
  MessageSquareQuote,
  Minus,
  PackageCheck,
  Pencil,
  Plus,
  Receipt,
  RotateCcw,
  Sparkles,
  Tag,
  Trash2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { MiscCostItem } from "@/db/schema";
import {
  formatShortIndoDate,
  simulateFifoCost,
  type InventoryBatchDTO,
} from "@/lib/fifo";
import { formatDateID, formatIDR } from "@/lib/format";
import {
  formatQty,
  INVENTORY_UNIT_SHORT,
  roundQty,
  type InventoryUnit,
} from "@/lib/inventory";
import {
  classifyPickupBucket,
  formatPickupLabel,
  getRemainingBalance,
  resolvePaymentStatus,
  type OrderPaymentStatus,
  type PickupBucket,
} from "@/lib/po-utils";
import type { RecipeWithLiveCogsDTO } from "@/lib/recipes";
import {
  getQtyStep,
  getQuickQtyPresets,
  isFractionalUnit,
} from "@/lib/unit-utils";
import { BillingSheet } from "./BillingSheet";
import { BotanicalHeroWatermark } from "./BotanicalMarks";
import { CenterModal } from "./CenterModal";
import {
  ConfirmActionModal,
  type ConfirmActionDetail,
  type ConfirmActionTone,
} from "./ConfirmActionModal";
import {
  PricingCalculatorSheet,
  QUICK_ORDER_DRAFT_KEY,
  type QuickOrderDraft,
} from "./PricingCalculatorSheet";
import { SwipeToast, type SwipeToastTone } from "./SwipeToast";
import { SpringNumber } from "./SpringNumber";

export type OrderStatus = "pending" | "done" | "cancelled";

export type OrderUsageDTO = {
  id: number;
  inventoryItemId: number | null;
  batchId: number | null;
  batchDateSnapshot: string | null;
  materialName: string;
  unit: string;
  qtyUsed: number;
  unitPriceSnapshot: number;
  stockDeducted: boolean;
};

export type OrderDTO = {
  id: number;
  orderDate: string;
  customerName: string;
  customerPhone: string | null;
  bouquetName: string;
  sellingPrice: number;
  estimatedCogs: number;
  recipeId: number | null;
  miscCost: number;
  miscCostItems: MiscCostItem[];
  status: OrderStatus;
  pickupDate: string | null;
  pickupTime: string | null;
  cardMessage: string | null;
  dpAmount: number;
  paymentStatus: OrderPaymentStatus | null;
  eventTag: string | null;
  notes: string | null;
  usages: OrderUsageDTO[];
};

export type InventoryOptionDTO = {
  id: number;
  name: string;
  unit: InventoryUnit;
  stockQty: number;
  unitPrice: number;
  wastePercent: number;
  batches: InventoryBatchDTO[];
  oldestBatchDate: string | null;
};

type OrdersClientProps = {
  orders: OrderDTO[];
  inventoryOptions: InventoryOptionDTO[];
  recipes: RecipeWithLiveCogsDTO[];
  defaultLaborRatePerHour: number;
  defaultOverheadPercent: number;
  todayWib: string;
};

type FilterStatus = "all" | "schedule" | "unpaid" | OrderStatus;

type OrderPendingAction =
  | { kind: "complete"; order: OrderDTO; markPaid: boolean }
  | { kind: "cancel"; order: OrderDTO }
  | { kind: "markPaid"; order: OrderDTO }
  | { kind: "deleteOrder"; order: OrderDTO }
  | { kind: "deleteRecipe"; recipe: RecipeWithLiveCogsDTO };

const EVENT_TAG_CHIPS = ["Wisuda", "Ultah", "Anniv", "Valentine"] as const;

const PICKUP_BUCKET_PILL: Record<PickupBucket, string> = {
  overdue: "bg-danger-bg text-danger-text border border-danger-text/20",
  today: "bg-amber-100 text-amber-800 border border-amber-300/60",
  tomorrow: "bg-pale-pink/70 text-burgundy border border-rose-gold/35",
  upcoming_7d: "bg-pale-pink/55 text-burgundy border border-pale-pink",
  later: "bg-blush-canvas text-muted-plum border border-pale-pink",
  unscheduled: "bg-blush-canvas text-muted-plum border border-pale-pink",
};

function addDaysIso(baseIso: string, days: number): string {
  const parts = baseIso.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return baseIso;
  }
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + days));
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

type SelectedMaterialLine = {
  inventoryItemId: number;
  name: string;
  unit: InventoryUnit;
  unitPrice: number;
  stockQty: number;
  qtyStr: string;
};

type DraftMiscCostRow = {
  key: string;
  label: string;
  amountStr: string;
};

const SPRING_TAP = { type: "spring" as const, stiffness: 420, damping: 30 };

const QUICK_MISC_CHIPS: { chipLabel: string; label: string; amount: number }[] =
  [
    { chipLabel: "+ Lem Rp500", label: "Lem", amount: 500 },
    { chipLabel: "+ Pita Rp1.000", label: "Pita", amount: 1000 },
    { chipLabel: "+ Kartu Rp2.000", label: "Kartu", amount: 2000 },
  ];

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

function parseIntInput(raw: string): number {
  const digits = raw.replace(/[^\d]/g, "");
  return digits.length > 0 ? Number(digits) : 0;
}

function parseDecimalQty(raw: string): number {
  const normalized = raw.replace(",", ".").replace(/[^0-9.]/g, "");
  const parts = normalized.split(".");
  const clean =
    parts.length > 1 ? `${parts[0]}.${parts.slice(1).join("")}` : normalized;
  const num = Number(clean);
  return Number.isFinite(num) && num > 0 ? roundQty(num) : 0;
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

export function OrdersClient({
  orders,
  inventoryOptions,
  recipes,
  defaultLaborRatePerHour,
  defaultOverheadPercent,
  todayWib,
}: OrdersClientProps) {
  const router = useRouter();
  const [orderList, setOrderList] = useState<OrderDTO[]>(orders);
  const [billingOpen, setBillingOpen] = useState(false);
  const [copiedCardOrderId, setCopiedCardOrderId] = useState<number | null>(
    null,
  );
  const [pricingOpen, setPricingOpen] = useState(false);
  const [pricingMode, setPricingMode] = useState<"recipe" | "quick">("quick");
  const [pricingRecipeId, setPricingRecipeId] = useState<number | null>(null);
  const [studioLaborRate, setStudioLaborRate] = useState(
    defaultLaborRatePerHour,
  );
  const [studioOverhead, setStudioOverhead] = useState(defaultOverheadPercent);

  useEffect(() => {
    setOrderList(orders);
  }, [orders]);

  useEffect(() => {
    setStudioLaborRate(defaultLaborRatePerHour);
  }, [defaultLaborRatePerHour]);

  useEffect(() => {
    setStudioOverhead(defaultOverheadPercent);
  }, [defaultOverheadPercent]);
  const [filter, setFilter] = useState<FilterStatus>("all");
  const [busyOrderId, setBusyOrderId] = useState<number | null>(null);
  const [pendingAction, setPendingAction] =
    useState<OrderPendingAction | null>(null);
  const [toast, setToast] = useState<{
    message: string;
    tone: SwipeToastTone;
  } | null>(null);
  const [expandedUsageOrderId, setExpandedUsageOrderId] = useState<
    number | null
  >(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Recipe manager modal state
  const [recipesModalOpen, setRecipesModalOpen] = useState(false);
  const [deletingRecipeId, setDeletingRecipeId] = useState<number | null>(null);
  const [recipeError, setRecipeError] = useState<string | null>(null);

  // Sort selectable inventory options by FIFO: stockQty > 0 & oldestBatchDate ASC first, empty at bottom
  const sortedInventoryOptions = useMemo(
    () =>
      [...inventoryOptions].sort((a, b) => {
        const aHasStock = a.stockQty > 0 ? 0 : 1;
        const bHasStock = b.stockQty > 0 ? 0 : 1;
        if (aHasStock !== bHasStock) return aHasStock - bHasStock;

        const aDate = a.oldestBatchDate ?? "9999-99-99";
        const bDate = b.oldestBatchDate ?? "9999-99-99";
        const dateCmp = aDate.localeCompare(bDate);
        if (dateCmp !== 0) return dateCmp;

        return a.name.localeCompare(b.name, "id");
      }),
    [inventoryOptions],
  );

  // Create order modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [orderDate, setOrderDate] = useState(todayWib);
  const [customerName, setCustomerName] = useState("");
  const [bouquetName, setBouquetName] = useState("");
  const [sellingPriceStr, setSellingPriceStr] = useState("");
  const [selectedRecipeId, setSelectedRecipeId] = useState<number | null>(null);
  const [materialLines, setMaterialLines] = useState<SelectedMaterialLine[]>(
    [],
  );
  const [pickerMaterialId, setPickerMaterialId] = useState<string>(
    sortedInventoryOptions[0] ? String(sortedInventoryOptions[0].id) : "",
  );
  const [miscCostRows, setMiscCostRows] = useState<DraftMiscCostRow[]>([]);
  const [miscRowCounter, setMiscRowCounter] = useState(1);
  const [manualCogsStr, setManualCogsStr] = useState("");
  const [cogsManuallyEdited, setCogsManuallyEdited] = useState(false);
  const [saveAsRecipe, setSaveAsRecipe] = useState(false);
  const [saveAsRecipeTouched, setSaveAsRecipeTouched] = useState(false);
  const [status, setStatus] = useState<"pending" | "done">("pending");
  const [notes, setNotes] = useState("");
  // Create modal: optional PO & payment details
  const [poSectionOpen, setPoSectionOpen] = useState(true);
  const [pickupDate, setPickupDate] = useState("");
  const [pickupTime, setPickupTime] = useState("");
  const [dpAmountStr, setDpAmountStr] = useState("");
  const [paymentStatusChoice, setPaymentStatusChoice] =
    useState<OrderPaymentStatus>("unpaid");
  const [cardMessage, setCardMessage] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [eventTag, setEventTag] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Edit PO & payment details modal state (existing order)
  const [editingPoOrder, setEditingPoOrder] = useState<OrderDTO | null>(null);
  const [epPickupDate, setEpPickupDate] = useState("");
  const [epPickupTime, setEpPickupTime] = useState("");
  const [epDpStr, setEpDpStr] = useState("");
  const [epPaymentStatus, setEpPaymentStatus] =
    useState<OrderPaymentStatus>("unpaid");
  const [epCardMessage, setEpCardMessage] = useState("");
  const [epCustomerPhone, setEpCustomerPhone] = useState("");
  const [epEventTag, setEpEventTag] = useState("");
  const [epNotes, setEpNotes] = useState("");
  const [epSaving, setEpSaving] = useState(false);
  const [epError, setEpError] = useState<string | null>(null);

  const tomorrowWib = useMemo(() => addDaysIso(todayWib, 1), [todayWib]);
  const lusaWib = useMemo(() => addDaysIso(todayWib, 2), [todayWib]);

  const inventoryById = useMemo(
    () => new Map(inventoryOptions.map((item) => [item.id, item])),
    [inventoryOptions],
  );

  const resetCreateForm = useCallback(() => {
    setOrderDate(todayWib);
    setCustomerName("");
    setBouquetName("");
    setSellingPriceStr("");
    setSelectedRecipeId(null);
    setMaterialLines([]);
    setPickerMaterialId(
      sortedInventoryOptions[0] ? String(sortedInventoryOptions[0].id) : "",
    );
    setMiscCostRows([]);
    setMiscRowCounter(1);
    setManualCogsStr("");
    setCogsManuallyEdited(false);
    setSaveAsRecipe(false);
    setSaveAsRecipeTouched(false);
    setStatus("pending");
    setNotes("");
    setPoSectionOpen(true);
    setPickupDate("");
    setPickupTime("");
    setDpAmountStr("");
    setPaymentStatusChoice("unpaid");
    setCardMessage("");
    setCustomerPhone("");
    setEventTag("");
    setFormError(null);
  }, [sortedInventoryOptions, todayWib]);

  const openEditPoModal = (order: OrderDTO) => {
    const resolvedPay = resolvePaymentStatus({
      status: order.status,
      paymentStatus: order.paymentStatus,
      dpAmount: order.dpAmount,
      totalAmount: order.sellingPrice,
    });
    setEditingPoOrder(order);
    setEpPickupDate(order.pickupDate ?? "");
    setEpPickupTime(order.pickupTime ?? "");
    setEpDpStr(order.dpAmount > 0 ? String(order.dpAmount) : "");
    setEpPaymentStatus(resolvedPay);
    setEpCardMessage(order.cardMessage ?? "");
    setEpCustomerPhone(order.customerPhone ?? "");
    setEpEventTag(order.eventTag ?? "");
    setEpNotes(order.notes ?? "");
    setEpError(null);
  };

  const applyRecipeToForm = useCallback(
    (recipe: RecipeWithLiveCogsDTO) => {
      setSelectedRecipeId(recipe.id);
      setBouquetName(recipe.name);
      if (recipe.defaultSellingPrice > 0) {
        setSellingPriceStr(String(recipe.defaultSellingPrice));
      }
      const nowStamp = Date.now();
      setMiscCostRows(
        recipe.miscCostItems.map((item, idx) => ({
          key: `recipe-misc-${idx}-${nowStamp}`,
          label: item.label,
          amountStr: String(item.amount),
        })),
      );
      setMiscRowCounter(recipe.miscCostItems.length + 1);
      setMaterialLines(
        recipe.items.map((item) => {
          const liveInv = inventoryById.get(item.inventoryItemId);
          return {
            inventoryItemId: item.inventoryItemId,
            name: liveInv?.name ?? item.name,
            unit: liveInv?.unit ?? item.unit,
            unitPrice: liveInv?.unitPrice ?? item.unitPrice,
            stockQty: liveInv?.stockQty ?? item.stockQty,
            qtyStr: String(roundQty(item.qtyUsed)),
          };
        }),
      );
      setCogsManuallyEdited(false);
      setManualCogsStr("");
      setSaveAsRecipe(false);
      setSaveAsRecipeTouched(true);
      setFormError(null);
    },
    [inventoryById],
  );

  const openOrderWithRecipe = (recipe: RecipeWithLiveCogsDTO) => {
    resetCreateForm();
    applyRecipeToForm(recipe);
    setRecipesModalOpen(false);
    setCreateOpen(true);
  };

  const openOrderWithCalcDraft = useCallback(
    (draft: QuickOrderDraft) => {
      resetCreateForm();
      if (draft.sellingPrice > 0) {
        setSellingPriceStr(String(Math.round(draft.sellingPrice)));
      }
      if (draft.extraCost > 0) {
        setMiscCostRows([
          {
            key: `calc-extra-${Date.now()}`,
            label: "Biaya Ekstra",
            amountStr: String(Math.round(draft.extraCost)),
          },
        ]);
        setMiscRowCounter(2);
      }
      if (Array.isArray(draft.items) && draft.items.length > 0) {
        const mappedLines: SelectedMaterialLine[] = [];
        for (const entry of draft.items) {
          const liveInv = inventoryById.get(entry.inventoryItemId);
          if (!liveInv || entry.qty <= 0) continue;
          mappedLines.push({
            inventoryItemId: liveInv.id,
            name: liveInv.name,
            unit: liveInv.unit,
            unitPrice: liveInv.unitPrice,
            stockQty: liveInv.stockQty,
            qtyStr: String(roundQty(entry.qty)),
          });
        }
        setMaterialLines(mappedLines);
      }
      setCogsManuallyEdited(false);
      setManualCogsStr("");
      setCreateOpen(true);
    },
    [inventoryById, resetCreateForm],
  );

  useEffect(() => {
    const handleOpenEvent = () => {
      resetCreateForm();
      setCreateOpen(true);
    };
    const handleOpenCalcEvent = () => {
      setPricingMode("quick");
      setPricingRecipeId(null);
      setPricingOpen(true);
    };
    window.addEventListener("noura:open-order", handleOpenEvent);
    window.addEventListener("noura:open-calc", handleOpenCalcEvent);

    const params = new URLSearchParams(window.location.search);
    let urlDirty = false;
    if (params.get("new") === "1") {
      resetCreateForm();
      setCreateOpen(true);
      params.delete("new");
      urlDirty = true;
    }
    if (params.get("calc") === "1") {
      setPricingMode("quick");
      setPricingRecipeId(null);
      setPricingOpen(true);
      params.delete("calc");
      urlDirty = true;
    }
    if (params.get("view") === "billing") {
      setBillingOpen(true);
      params.delete("view");
      urlDirty = true;
    }
    const filterParam = params.get("filter");
    if (filterParam === "unpaid" || filterParam === "schedule") {
      setFilter(filterParam);
      params.delete("filter");
      urlDirty = true;
    }
    if (params.get("fromCalc") === "1") {
      try {
        const raw = window.sessionStorage.getItem(QUICK_ORDER_DRAFT_KEY);
        window.sessionStorage.removeItem(QUICK_ORDER_DRAFT_KEY);
        if (raw) {
          const parsedDraft = JSON.parse(raw) as Partial<QuickOrderDraft>;
          openOrderWithCalcDraft({
            sellingPrice: Number(parsedDraft.sellingPrice) || 0,
            extraCost: Number(parsedDraft.extraCost) || 0,
            items: Array.isArray(parsedDraft.items) ? parsedDraft.items : [],
          });
        }
      } catch {
        // Ignore malformed sessionStorage payload
      }
      router.replace("/orders", { scroll: false });
      return () => {
        window.removeEventListener("noura:open-order", handleOpenEvent);
        window.removeEventListener("noura:open-calc", handleOpenCalcEvent);
      };
    }
    if (urlDirty) {
      const nextSearch = params.toString();
      router.replace(nextSearch ? `/orders?${nextSearch}` : "/orders", {
        scroll: false,
      });
    }

    return () => {
      window.removeEventListener("noura:open-order", handleOpenEvent);
      window.removeEventListener("noura:open-calc", handleOpenCalcEvent);
    };
  }, [resetCreateForm, openOrderWithCalcDraft, router]);

  const summary = useMemo(() => {
    let doneRevenue = 0;
    let doneCogs = 0;
    let doneCount = 0;
    let pendingCount = 0;
    let cancelledCount = 0;
    let unpaidCount = 0;

    for (const order of orderList) {
      if (order.status === "done") {
        doneRevenue += order.sellingPrice;
        doneCogs += order.estimatedCogs;
        doneCount += 1;
      } else if (order.status === "pending") {
        pendingCount += 1;
      } else {
        cancelledCount += 1;
      }

      if (
        order.status !== "cancelled" &&
        getRemainingBalance({
          status: order.status,
          paymentStatus: order.paymentStatus,
          dpAmount: order.dpAmount,
          totalAmount: order.sellingPrice,
        }) > 0
      ) {
        unpaidCount += 1;
      }
    }

    return {
      netProfit: doneRevenue - doneCogs,
      revenue: doneRevenue,
      cogs: doneCogs,
      doneCount,
      pendingCount,
      cancelledCount,
      unpaidCount,
    };
  }, [orderList]);

  const filteredOrders = useMemo(() => {
    if (filter === "all") return orderList;
    if (filter === "schedule") {
      return orderList
        .filter((o) => o.status === "pending")
        .sort((a, b) => {
          const dateA = a.pickupDate ?? "9999-99-99";
          const dateB = b.pickupDate ?? "9999-99-99";
          if (dateA !== dateB) return dateA.localeCompare(dateB);
          const timeA = a.pickupTime ?? "99:99";
          const timeB = b.pickupTime ?? "99:99";
          if (timeA !== timeB) return timeA.localeCompare(timeB);
          return a.orderDate.localeCompare(b.orderDate);
        });
    }
    if (filter === "unpaid") {
      return orderList
        .filter(
          (o) =>
            o.status !== "cancelled" &&
            getRemainingBalance({
              status: o.status,
              paymentStatus: o.paymentStatus,
              dpAmount: o.dpAmount,
              totalAmount: o.sellingPrice,
            }) > 0,
        )
        .sort((a, b) => {
          const dateA = a.pickupDate ?? "9999-99-99";
          const dateB = b.pickupDate ?? "9999-99-99";
          if (dateA !== dateB) return dateA.localeCompare(dateB);
          return b.id - a.id;
        });
    }
    return orderList.filter((o) => o.status === filter);
  }, [orderList, filter]);

  const materialFifoSims = useMemo(() => {
    const map = new Map<number, ReturnType<typeof simulateFifoCost>>();
    for (const line of materialLines) {
      const liveInv = inventoryById.get(line.inventoryItemId);
      const qtyNum = parseDecimalQty(line.qtyStr);
      const sim = simulateFifoCost(
        liveInv?.batches ?? [],
        qtyNum,
        liveInv?.unitPrice ?? line.unitPrice,
      );
      map.set(line.inventoryItemId, sim);
    }
    return map;
  }, [materialLines, inventoryById]);

  const materialsSubtotal = useMemo(
    () =>
      materialLines.reduce((sum, line) => {
        const sim = materialFifoSims.get(line.inventoryItemId);
        return sum + (sim?.totalCogs ?? 0);
      }, 0),
    [materialLines, materialFifoSims],
  );

  const miscCostTotal = useMemo(
    () =>
      miscCostRows.reduce(
        (sum, row) => sum + parseIntInput(row.amountStr),
        0,
      ),
    [miscCostRows],
  );
  const autoComputedCogs = materialsSubtotal + miscCostTotal;
  const hasAutoCogsSource = materialLines.length > 0 || miscCostTotal > 0;
  const effectiveCogs =
    hasAutoCogsSource && !cogsManuallyEdited
      ? autoComputedCogs
      : parseIntInput(manualCogsStr);

  const sellingNum = parseIntInput(sellingPriceStr);
  const previewProfit = sellingNum - effectiveCogs;

  const handleAddMiscCostRow = () => {
    setMiscCostRows((prev) => [
      ...prev,
      {
        key: `misc-${miscRowCounter}-${Date.now()}`,
        label: "",
        amountStr: "",
      },
    ]);
    setMiscRowCounter((c) => c + 1);
    setCogsManuallyEdited(false);
  };

  const handleQuickAddMiscChip = (label: string, amount: number) => {
    setMiscCostRows((prev) => {
      const targetLower = label.trim().toLowerCase();
      const matchIndex = prev.findIndex(
        (row) => row.label.trim().toLowerCase() === targetLower,
      );
      if (matchIndex !== -1) {
        return prev.map((row, idx) => {
          if (idx !== matchIndex) return row;
          const nextAmount = parseIntInput(row.amountStr) + amount;
          return { ...row, amountStr: String(nextAmount) };
        });
      }
      return [
        ...prev,
        {
          key: `misc-chip-${Date.now()}-${prev.length + 1}`,
          label,
          amountStr: String(amount),
        },
      ];
    });
    setMiscRowCounter((c) => c + 1);
    setCogsManuallyEdited(false);
  };

  const handleUpdateMiscCostRow = (
    key: string,
    patch: Partial<DraftMiscCostRow>,
  ) => {
    setMiscCostRows((prev) =>
      prev.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    );
    setCogsManuallyEdited(false);
  };

  const handleRemoveMiscCostRow = (key: string) => {
    setMiscCostRows((prev) => prev.filter((row) => row.key !== key));
    setCogsManuallyEdited(false);
  };

  const handleAddMaterialLine = () => {
    const invId = Number(pickerMaterialId);
    const inv = inventoryById.get(invId);
    if (!inv) return;

    setMaterialLines((prev) => {
      const existing = prev.find((l) => l.inventoryItemId === inv.id);
      if (existing) {
        const nextQty = roundQty(parseDecimalQty(existing.qtyStr) + 1);
        return prev.map((l) =>
          l.inventoryItemId === inv.id ? { ...l, qtyStr: String(nextQty) } : l,
        );
      }
      return [
        ...prev,
        {
          inventoryItemId: inv.id,
          name: inv.name,
          unit: inv.unit,
          unitPrice: inv.unitPrice,
          stockQty: inv.stockQty,
          qtyStr: "1",
        },
      ];
    });

    setCogsManuallyEdited(false);
    if (!saveAsRecipeTouched && selectedRecipeId === null) {
      setSaveAsRecipe(true);
    }
  };

  const handleSetLineQty = (inventoryItemId: number, nextQtyStr: string) => {
    setMaterialLines((prev) =>
      prev.map((line) =>
        line.inventoryItemId === inventoryItemId
          ? { ...line, qtyStr: nextQtyStr }
          : line,
      ),
    );
    setCogsManuallyEdited(false);
  };

  const handleBumpLineQty = (inventoryItemId: number, direction: -1 | 1) => {
    setMaterialLines((prev) =>
      prev.map((line) => {
        if (line.inventoryItemId !== inventoryItemId) return line;
        const step = getQtyStep(line.unit);
        const next = Math.max(
          step,
          roundQty(parseDecimalQty(line.qtyStr) + direction * step),
        );
        return { ...line, qtyStr: String(next) };
      }),
    );
    setCogsManuallyEdited(false);
  };

  const handleRemoveMaterialLine = (inventoryItemId: number) => {
    setMaterialLines((prev) => {
      const next = prev.filter((l) => l.inventoryItemId !== inventoryItemId);
      if (next.length === 0 && !saveAsRecipeTouched) {
        setSaveAsRecipe(false);
      }
      return next;
    });
    setCogsManuallyEdited(false);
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

    const preparedMaterials = materialLines
      .map((line) => ({
        inventoryItemId: line.inventoryItemId,
        qtyUsed: parseDecimalQty(line.qtyStr),
      }))
      .filter((line) => line.qtyUsed > 0);

    if (materialLines.length > 0 && preparedMaterials.length !== materialLines.length) {
      setFormError("Jumlah bahan yang dipilih harus lebih dari 0.");
      return;
    }

    const preparedMiscCostItems: MiscCostItem[] = [];
    for (const row of miscCostRows) {
      const trimmedLabel = row.label.trim();
      const amount = parseIntInput(row.amountStr);
      if (!trimmedLabel && amount === 0) {
        continue;
      }
      if (!trimmedLabel && amount > 0) {
        setFormError("Isi nama biaya untuk setiap baris biaya pendukung.");
        return;
      }
      if (amount > 0) {
        preparedMiscCostItems.push({
          label: trimmedLabel.slice(0, 60),
          amount,
        });
      }
    }
    const preparedMiscCostTotal = preparedMiscCostItems.reduce(
      (sum, item) => sum + item.amount,
      0,
    );

    const dpNum = parseIntInput(dpAmountStr);
    if (dpNum > sellingNum) {
      setFormError("Nominal DP tidak boleh melebihi harga jual.");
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
          customerPhone: customerPhone.trim() || null,
          bouquetName: trimmedBouquet,
          sellingPrice: sellingNum,
          estimatedCogs: effectiveCogs,
          recipeId: selectedRecipeId,
          miscCost: preparedMiscCostTotal,
          miscCostItems: preparedMiscCostItems,
          saveAsRecipe: saveAsRecipe && preparedMaterials.length > 0,
          materials: preparedMaterials,
          status,
          pickupDate: pickupDate || null,
          pickupTime: pickupTime || null,
          cardMessage: cardMessage.trim() || null,
          dpAmount: dpNum,
          paymentStatus:
            status === "done" && paymentStatusChoice === "unpaid" && dpNum === 0
              ? "paid"
              : paymentStatusChoice,
          eventTag: eventTag.trim() || null,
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

  const handleStatusChange = async (
    orderId: number,
    nextStatus: OrderStatus,
    options?: { markPaid?: boolean },
  ) => {
    setBusyOrderId(orderId);
    setActionError(null);
    try {
      const res = await fetch(`/api/orders/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: nextStatus,
          ...(options?.markPaid ? { markPaid: true } : {}),
        }),
      });

      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        setActionError(data?.error ?? "Gagal memperbarui status order.");
        return;
      }

      setOrderList((prev) =>
        prev.map((o) =>
          o.id === orderId
            ? {
                ...o,
                status: nextStatus,
                ...(options?.markPaid
                  ? { paymentStatus: "paid" as OrderPaymentStatus }
                  : {}),
              }
            : o,
        ),
      );
      router.refresh();
      setToast({
        message:
          nextStatus === "done"
            ? options?.markPaid
              ? "Order ditandai selesai & lunas."
              : "Order ditandai selesai."
            : nextStatus === "cancelled"
              ? "Order dibatalkan & stok FIFO dikembalikan."
              : "Status order diubah ke Pending.",
        tone: nextStatus === "cancelled" ? "warning" : "emerald",
      });
    } catch {
      setActionError("Koneksi terganggu. Silakan coba lagi.");
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleMarkOrderPaid = async (orderId: number) => {
    setBusyOrderId(orderId);
    setActionError(null);
    try {
      const res = await fetch(`/api/orders/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markPaid: true }),
      });

      const data = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;

      if (!res.ok) {
        const msg = data?.error ?? "Gagal menandai order lunas.";
        setActionError(msg);
        throw new Error(msg);
      }

      setOrderList((prev) =>
        prev.map((o) =>
          o.id === orderId ? { ...o, paymentStatus: "paid" } : o,
        ),
      );
      router.refresh();
      setToast({
        message: "Pembayaran order ditandai Lunas.",
        tone: "emerald",
      });
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleSaveEditPo = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editingPoOrder || epSaving) return;
    setEpError(null);

    const dpNum = parseIntInput(epDpStr);
    if (dpNum > editingPoOrder.sellingPrice) {
      setEpError("Nominal DP tidak boleh melebihi harga jual.");
      return;
    }

    setEpSaving(true);
    try {
      const res = await fetch(`/api/orders/${editingPoOrder.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pickupDate: epPickupDate || null,
          pickupTime: epPickupTime || null,
          dpAmount: dpNum,
          paymentStatus: epPaymentStatus,
          cardMessage: epCardMessage.trim() || null,
          customerPhone: epCustomerPhone.trim() || null,
          eventTag: epEventTag.trim() || null,
          notes: epNotes.trim() || null,
        }),
      });

      const data = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;

      if (!res.ok) {
        setEpError(data?.error ?? "Gagal menyimpan detail PO.");
        return;
      }

      setOrderList((prev) =>
        prev.map((o) =>
          o.id === editingPoOrder.id
            ? {
                ...o,
                pickupDate: epPickupDate || null,
                pickupTime: epPickupTime || null,
                dpAmount: dpNum,
                paymentStatus: epPaymentStatus,
                cardMessage: epCardMessage.trim() || null,
                customerPhone: epCustomerPhone.trim() || null,
                eventTag: epEventTag.trim() || null,
                notes: epNotes.trim() || null,
              }
            : o,
        ),
      );
      setEditingPoOrder(null);
      router.refresh();
    } catch {
      setEpError("Koneksi terganggu. Silakan coba lagi.");
    } finally {
      setEpSaving(false);
    }
  };

  const handleCopyCardMessage = async (orderId: number, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCardOrderId(orderId);
      window.setTimeout(() => {
        setCopiedCardOrderId((prev) => (prev === orderId ? null : prev));
      }, 2000);
    } catch {
      setActionError("Tidak dapat menyalin teks ucapan.");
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

      router.refresh();
      setToast({
        message: "Order dihapus & stok FIFO dikembalikan.",
        tone: "warning",
      });
    } catch {
      setActionError("Koneksi terganggu. Silakan coba lagi.");
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleDeleteRecipe = async (recipeId: number) => {
    setDeletingRecipeId(recipeId);
    setRecipeError(null);
    try {
      const res = await fetch(`/api/recipes/${recipeId}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        setRecipeError(data?.error ?? "Gagal menghapus resep.");
        return;
      }
      router.refresh();
    } catch {
      setRecipeError("Koneksi terganggu. Silakan coba lagi.");
    } finally {
      setDeletingRecipeId(null);
    }
  };

  const filterTabs: { id: FilterStatus; label: string; count: number }[] = [
    { id: "all", label: "Semua", count: orderList.length },
    { id: "schedule", label: "Jadwal Terdekat", count: summary.pendingCount },
    { id: "unpaid", label: "Belum Lunas", count: summary.unpaidCount },
    { id: "pending", label: "Pending", count: summary.pendingCount },
    { id: "done", label: "Selesai", count: summary.doneCount },
    { id: "cancelled", label: "Batal", count: summary.cancelledCount },
  ];

  return (
    <>
      {/* Velvet Profit Summary Card — 2-row mobile-first layout (360px+ safe) */}
      <section className="surface-velvet relative mb-4 overflow-hidden rounded-[28px] p-4 sm:p-4.5 text-blush-canvas">
        <BotanicalHeroWatermark className="animate-botanical-sway pointer-events-none absolute -bottom-10 -right-8 h-44 w-44 text-piggy-pink/[0.11]" />

        <div className="relative z-10">
          {/* Row 1: Full-Width Metric */}
          <div className="min-w-0">
            <p className="text-xs text-pale-pink/80">
              Laba Bersih ({summary.doneCount} order selesai)
            </p>
            <p
              className={`mt-1 text-2xl font-bold leading-tight tracking-tight tabular-nums sm:text-[30px] ${
                summary.netProfit < 0 ? "text-[#FFB3C1]" : "text-blush-canvas"
              }`}
            >
              <SpringNumber value={summary.netProfit} />
            </p>
          </div>

          {/* Row 2: Balanced Action Bar */}
          <div className="mt-3.5 flex flex-wrap items-center gap-2">
            <m.button
              type="button"
              whileTap={{ scale: 0.95 }}
              transition={SPRING_TAP}
              onClick={() => {
                resetCreateForm();
                setCreateOpen(true);
              }}
              className="btn-rose-satin inline-flex min-h-[40px] flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-full px-3.5 text-xs font-bold text-burgundy-dark sm:flex-none"
            >
              <Plus className="h-4 w-4 shrink-0" strokeWidth={2.3} />
              Order
            </m.button>

            <m.button
              type="button"
              whileTap={{ scale: 0.95 }}
              transition={SPRING_TAP}
              onClick={() => setBillingOpen(true)}
              aria-label="Buka tagihan PO dan WhatsApp"
              className="relative inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-white/28 bg-white/14 px-3 text-xs font-semibold text-[var(--theme-on-primary)] backdrop-blur-xs transition-colors active:bg-white/24 sm:flex-none"
            >
              <Receipt className="h-3.5 w-3.5 shrink-0" strokeWidth={2.2} />
              Tagihan
              {summary.unpaidCount > 0 && (
                <span className="inline-flex h-4.5 min-w-[18px] items-center justify-center rounded-full bg-amber-300 px-1 text-[10px] font-bold text-burgundy-dark tabular-nums">
                  {summary.unpaidCount}
                </span>
              )}
            </m.button>

            <m.button
              type="button"
              whileTap={{ scale: 0.95 }}
              transition={SPRING_TAP}
              onClick={() => {
                setPricingMode("quick");
                setPricingRecipeId(null);
                setPricingOpen(true);
              }}
              aria-label="Buka Kalkulator Harga"
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-white/28 bg-white/14 px-3 text-xs font-semibold text-[var(--theme-on-primary)] backdrop-blur-xs transition-colors active:bg-white/24"
            >
              <Calculator className="h-3.5 w-3.5 shrink-0" strokeWidth={2.1} />
              Kalkulator
            </m.button>
          </div>
        </div>

        <div className="relative z-10 mt-3.5 grid grid-cols-2 gap-2.5 rounded-2xl border border-pale-pink/15 bg-blush-canvas/[0.07] px-3.5 py-2.5 backdrop-blur-sm">
          <div className="min-w-0">
            <p className="text-[10px] text-pale-pink/65">Omzet Selesai</p>
            <p className="mt-0.5 truncate text-sm font-bold text-blush-canvas tabular-nums">
              {formatIDR(summary.revenue)}
            </p>
          </div>
          <div className="min-w-0 text-right">
            <p className="text-[10px] text-pale-pink/65">Total HPP</p>
            <p className="mt-0.5 truncate text-sm font-bold text-pale-pink tabular-nums">
              {formatIDR(summary.cogs)}
            </p>
          </div>
        </div>
      </section>

      {/* Saved Bouquet Recipes Quick Strip */}
      {recipes.length > 0 && (
        <section aria-label="Resep Buket Tersimpan" className="mb-3.5">
          <div className="mb-1.5 flex items-center justify-between px-1">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-burgundy-dark">
              <BookOpen className="h-3.5 w-3.5 text-burgundy" strokeWidth={2} />
              Resep Buket Tersimpan
            </span>
            <button
              type="button"
              onClick={() => {
                setRecipeError(null);
                setRecipesModalOpen(true);
              }}
              className="text-[11px] font-semibold text-burgundy"
            >
              Atur ({recipes.length})
            </button>
          </div>

          <div className="scrollbar-rose flex snap-x snap-proximity scroll-px-4 items-center gap-2 overflow-x-auto pb-1.5">
            {recipes.map((recipe) => (
              <m.button
                key={recipe.id}
                type="button"
                whileTap={{ scale: 0.96 }}
                transition={SPRING_TAP}
                onClick={() => openOrderWithRecipe(recipe)}
                className="surface-ceramic inline-flex min-h-[40px] shrink-0 snap-start items-center gap-2 rounded-2xl px-3.5 py-1.5 text-left"
              >
                <span className="text-xs font-semibold text-burgundy-dark">
                  {recipe.name}
                </span>
                <span className="rounded-full bg-piggy-pink/55 px-2 py-0.5 text-[10px] font-bold text-burgundy tabular-nums">
                  HPP {formatIDR(recipe.estimatedCogs)}
                </span>
              </m.button>
            ))}
          </div>
        </section>
      )}

      {/* Status Filter Pills */}
      <div className="scrollbar-rose mb-3.5 flex snap-x snap-proximity scroll-px-4 items-center gap-2 overflow-x-auto pb-1.5">
        {filterTabs.map((tab) => {
          const active = filter === tab.id;
          return (
            <m.button
              key={tab.id}
              type="button"
              whileTap={{ scale: 0.95 }}
              transition={SPRING_TAP}
              onClick={() => setFilter(tab.id)}
              className={`min-h-[38px] shrink-0 snap-start rounded-full px-3.5 text-xs font-semibold tabular-nums transition-colors ${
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
            {orders.length === 0
              ? "Belum ada order buket"
              : "Tidak ada order di status ini"}
          </p>
          <p className="mt-1 text-xs text-muted-plum">
            {orders.length === 0
              ? "Catat order pelanggan, pilih komposisi bahan, dan biarkan stok terpotong otomatis."
              : "Coba pilih filter status lainnya."}
          </p>
        </section>
      ) : (
        <div className="space-y-3">
          {filteredOrders.map((order) => {
            const netProfit = order.sellingPrice - order.estimatedCogs;
            const meta = STATUS_META[order.status];
            const isBusy = busyOrderId === order.id;
            const hasUsages = order.usages.length > 0;
            const hasMiscItems = order.miscCostItems.length > 0;
            const hasBreakdown = hasUsages || hasMiscItems;
            const anyDeducted = order.usages.some((u) => u.stockDeducted);
            const isExpanded = expandedUsageOrderId === order.id;

            const paymentStatus = resolvePaymentStatus({
              status: order.status,
              paymentStatus: order.paymentStatus,
              dpAmount: order.dpAmount,
              totalAmount: order.sellingPrice,
            });
            const remainingBalance = getRemainingBalance({
              status: order.status,
              paymentStatus,
              dpAmount: order.dpAmount,
              totalAmount: order.sellingPrice,
            });
            const pickupBucket = classifyPickupBucket(
              order.pickupDate,
              todayWib,
            );
            const showPoPills =
              Boolean(order.pickupDate) ||
              order.status !== "cancelled" ||
              Boolean(order.eventTag);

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

                {/* Scannable PO Schedule, Payment & Event Pills */}
                {showPoPills && (
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    {order.pickupDate && (
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold tabular-nums ${
                          order.status === "pending"
                            ? PICKUP_BUCKET_PILL[pickupBucket]
                            : "border border-pale-pink bg-blush-canvas text-muted-plum"
                        }`}
                      >
                        <Calendar className="h-3 w-3" strokeWidth={2} />
                        {formatPickupLabel(
                          order.pickupDate,
                          order.pickupTime,
                          todayWib,
                        )}
                      </span>
                    )}

                    {order.status !== "cancelled" &&
                      (paymentStatus === "paid" ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-profit-bg px-2.5 py-0.5 text-[10.5px] font-bold text-profit-text">
                          <Check className="h-3 w-3" strokeWidth={2.5} />
                          Lunas
                        </span>
                      ) : paymentStatus === "dp" ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[10.5px] font-bold text-amber-800 tabular-nums">
                          DP {formatIDR(order.dpAmount)} · Sisa{" "}
                          {formatIDR(remainingBalance)}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-danger-bg px-2.5 py-0.5 text-[10.5px] font-bold text-danger-text">
                          Belum Bayar
                        </span>
                      ))}

                    {order.eventTag && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-pale-pink bg-blush-canvas px-2 py-0.5 text-[10px] font-semibold text-muted-plum">
                        <Tag className="h-2.5 w-2.5" strokeWidth={2} />
                        {order.eventTag}
                      </span>
                    )}
                  </div>
                )}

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

                {/* Expandable Stock & Supporting Cost Breakdown Pill */}
                {hasBreakdown && (
                  <div className="mt-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedUsageOrderId(isExpanded ? null : order.id)
                      }
                      className={`inline-flex min-h-[32px] w-full items-center justify-between gap-2 rounded-xl border px-3 py-1.5 text-[11px] font-semibold transition-colors ${
                        hasUsages && anyDeducted
                          ? "border-profit-text/20 bg-profit-bg/75 text-profit-text"
                          : "border-pale-pink bg-blush-canvas text-muted-plum"
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5 tabular-nums">
                        {hasUsages ? (
                          anyDeducted ? (
                            <PackageCheck className="h-3.5 w-3.5" />
                          ) : (
                            <RotateCcw className="h-3.5 w-3.5" />
                          )
                        ) : (
                          <Sparkles className="h-3.5 w-3.5 text-burgundy" />
                        )}
                        {hasUsages ? (
                          <>
                            {order.usages.length} bahan
                            {hasMiscItems
                              ? ` + ${order.miscCostItems.length} pendukung`
                              : ""}{" "}
                            ·{" "}
                            {anyDeducted
                              ? "Stok terpotong"
                              : "Stok dikembalikan"}
                          </>
                        ) : (
                          <>
                            {order.miscCostItems.length} biaya pendukung ·
                            Rincian HPP
                          </>
                        )}
                      </span>
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform duration-200 ${
                          isExpanded ? "rotate-180" : ""
                        }`}
                      />
                    </button>

                    <AnimatePresence initial={false}>
                      {isExpanded && (
                        <m.ul
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: "auto" }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.18 }}
                          className="mt-1.5 space-y-1 overflow-hidden rounded-xl border border-pale-pink/70 bg-blush-canvas/60 px-3 py-2 text-[11px]"
                        >
                          {order.usages.map((u) => {
                            const unitShort =
                              INVENTORY_UNIT_SHORT[u.unit as InventoryUnit] ??
                              u.unit;
                            return (
                              <li
                                key={u.id}
                                className="flex items-center justify-between gap-2 text-burgundy-dark"
                              >
                                <span className="min-w-0 truncate tabular-nums">
                                  {u.materialName} · {formatQty(u.qtyUsed)}{" "}
                                  {unitShort} @{formatIDR(u.unitPriceSnapshot)}
                                  {u.batchId === null ? (
                                    <span className="ml-1 font-semibold text-amber-700">
                                      (stok kurang · est.)
                                    </span>
                                  ) : u.batchDateSnapshot ? (
                                    ` (${formatShortIndoDate(u.batchDateSnapshot)})`
                                  ) : null}
                                </span>
                                <span className="shrink-0 font-semibold tabular-nums">
                                  {formatIDR(
                                    Math.round(u.qtyUsed * u.unitPriceSnapshot),
                                  )}
                                </span>
                              </li>
                            );
                          })}
                          {order.miscCostItems.map((item, idx) => (
                            <li
                              key={`${item.label}-${idx}`}
                              className={`flex items-center justify-between gap-2 text-muted-plum ${
                                idx === 0 && hasUsages
                                  ? "border-t border-pale-pink/60 pt-1"
                                  : ""
                              }`}
                            >
                              <span className="min-w-0 truncate">
                                {item.label}
                              </span>
                              <span className="shrink-0 font-semibold tabular-nums">
                                {formatIDR(item.amount)}
                              </span>
                            </li>
                          ))}
                        </m.ul>
                      )}
                    </AnimatePresence>
                  </div>
                )}

                {order.cardMessage && (
                  <div className="mt-2.5 rounded-2xl border border-pale-pink/85 bg-blush-canvas/75 px-3 py-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-burgundy">
                        <MessageSquareQuote
                          className="h-3 w-3"
                          strokeWidth={2}
                        />
                        Ucapan Kartu
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopyCardMessage(
                            order.id,
                            order.cardMessage ?? "",
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-full border border-pale-pink bg-card-white px-2 py-0.5 text-[10px] font-semibold text-burgundy-dark"
                      >
                        {copiedCardOrderId === order.id ? (
                          <Check
                            className="h-2.5 w-2.5 text-profit-text"
                            strokeWidth={2.5}
                          />
                        ) : (
                          <Copy className="h-2.5 w-2.5" strokeWidth={2} />
                        )}
                        {copiedCardOrderId === order.id
                          ? "Tersalin!"
                          : "Salin Ucapan"}
                      </button>
                    </div>
                    <p className="mt-1 whitespace-pre-line text-xs italic leading-relaxed text-burgundy-dark">
                      &ldquo;{order.cardMessage}&rdquo;
                    </p>
                  </div>
                )}

                {order.notes && (
                  <p className="mt-2 text-xs text-muted-plum">
                    Catatan: {order.notes}
                  </p>
                )}

                {/* Smart Payment + Completion Actions for Pending Unpaid/DP Orders */}
                {order.status === "pending" && remainingBalance > 0 && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-burgundy/[0.07] pt-3">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        setPendingAction({
                          kind: "complete",
                          order,
                          markPaid: true,
                        })
                      }
                      className="inline-flex min-h-[38px] min-w-[140px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-profit-text px-3 text-xs font-semibold text-card-white shadow-xs transition-transform duration-150 active:scale-[0.97] disabled:opacity-60"
                    >
                      {isBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={2.4} />
                      )}
                      Selesai &amp; Lunas
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        setPendingAction({ kind: "markPaid", order })
                      }
                      className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-profit-text/25 bg-profit-bg px-3 text-xs font-bold text-profit-text transition-transform duration-150 active:scale-[0.97] disabled:opacity-60"
                    >
                      Tandai Lunas
                    </button>
                  </div>
                )}

                {/* Status Switcher, Edit PO & Delete */}
                <div
                  className={`${
                    order.status === "pending" && remainingBalance > 0
                      ? "mt-2"
                      : "mt-3 border-t border-burgundy/[0.07] pt-3"
                  } flex items-center justify-between gap-2`}
                >
                  <div className="grid flex-1 grid-cols-3 gap-1 rounded-xl border border-pale-pink/80 bg-blush-canvas p-1">
                    {(["pending", "done", "cancelled"] as const).map((st) => {
                      const active = order.status === st;
                      return (
                        <button
                          key={st}
                          type="button"
                          disabled={isBusy || active}
                          onClick={() => {
                            if (st === "done") {
                              setPendingAction({
                                kind: "complete",
                                order,
                                markPaid: false,
                              });
                            } else if (st === "cancelled") {
                              setPendingAction({ kind: "cancel", order });
                            } else {
                              void handleStatusChange(order.id, st);
                            }
                          }}
                          className={`min-h-[34px] rounded-lg text-[11px] font-semibold transition-colors disabled:opacity-90 ${
                            active
                              ? STATUS_META[st].activeBtnClass
                              : "text-muted-plum hover:text-burgundy-dark"
                          }`}
                        >
                          {STATUS_META[st].label}
                        </button>
                      );
                    })}
                  </div>

                  {order.status !== "cancelled" && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => openEditPoModal(order)}
                      aria-label={`Edit detail PO ${order.customerName}`}
                      title="Edit Detail PO & Pembayaran"
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-pale-pink bg-card-white text-burgundy active:bg-pale-pink/40 disabled:opacity-50"
                    >
                      <Pencil className="h-4 w-4" strokeWidth={1.9} />
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() =>
                      setPendingAction({ kind: "deleteOrder", order })
                    }
                    aria-label={`Hapus order ${order.customerName}`}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-danger-text/20 bg-danger-bg/60 text-danger-text active:bg-danger-bg disabled:opacity-50"
                  >
                    {isBusy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Trash2 className="h-4 w-4" strokeWidth={1.9} />
                    )}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Portaled Manage Saved Recipes Modal */}
      <CenterModal
        open={recipesModalOpen}
        onClose={() => {
          setRecipesModalOpen(false);
          setRecipeError(null);
        }}
        title="Resep Buket Tersimpan"
        subtitle="HPP resep selalu mengikuti harga stok bahan terbaru"
      >
        <div className="space-y-3">
          {recipeError && (
            <p className="rounded-2xl bg-danger-bg px-3.5 py-2 text-xs font-medium text-danger-text">
              {recipeError}
            </p>
          )}

          {recipes.length === 0 ? (
            <p className="py-4 text-center text-xs text-muted-plum">
              Belum ada resep tersimpan. Centang &ldquo;Simpan sebagai Resep
              Buket&rdquo; saat mencatat order.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {recipes.map((recipe) => {
                const isDeleting = deletingRecipeId === recipe.id;
                return (
                  <li
                    key={recipe.id}
                    className="rounded-2xl border border-pale-pink/85 bg-blush-canvas/75 p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-burgundy-dark">
                          {recipe.name}
                        </p>
                        <p className="mt-0.5 text-[11px] text-muted-plum tabular-nums">
                          HPP {formatIDR(recipe.estimatedCogs)}
                          {recipe.defaultSellingPrice > 0
                            ? ` · Jual ${formatIDR(recipe.defaultSellingPrice)}`
                            : ""}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setRecipesModalOpen(false);
                            setPricingMode("recipe");
                            setPricingRecipeId(recipe.id);
                            setPricingOpen(true);
                          }}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-full border border-rose-gold/55 bg-card-white px-2.5 text-[11px] font-semibold text-burgundy"
                        >
                          <Calculator className="h-3 w-3" strokeWidth={2.1} />
                          Hitung
                        </button>
                        <button
                          type="button"
                          onClick={() => openOrderWithRecipe(recipe)}
                          className="min-h-[34px] rounded-full bg-burgundy px-3 text-[11px] font-semibold text-blush-canvas"
                        >
                          Pakai
                        </button>
                        <button
                          type="button"
                          disabled={isDeleting}
                          onClick={() =>
                            setPendingAction({ kind: "deleteRecipe", recipe })
                          }
                          aria-label={`Hapus resep ${recipe.name}`}
                          className="flex h-9 w-9 items-center justify-center rounded-xl border border-danger-text/20 bg-danger-bg/65 text-danger-text disabled:opacity-50"
                        >
                          {isDeleting ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </div>

                    {(recipe.items.length > 0 ||
                      recipe.miscCostItems.length > 0) && (
                      <p className="mt-2 text-[11px] leading-relaxed text-muted-plum tabular-nums">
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
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </CenterModal>

      {/* Portaled Catat Order Modal (Recipes + Fraction Chips + Auto-Deduct) */}
      <CenterModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Catat Order Buket"
        subtitle="Pilih resep atau bahan — stok otomatis terpotong"
      >
        <form onSubmit={handleCreateSubmit} className="space-y-3.5">
          {/* 1-Tap Pilih Resep Buket */}
          {recipes.length > 0 && (
            <div className="rounded-2xl border border-pale-pink/90 bg-blush-canvas/80 p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-burgundy">
                  <Sparkles className="h-3.5 w-3.5" />
                  1-Tap Pilih Resep Buket
                </span>
                {selectedRecipeId !== null && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRecipeId(null);
                      setMaterialLines([]);
                      setMiscCostRows([]);
                      setCogsManuallyEdited(false);
                    }}
                    className="text-[11px] font-semibold text-muted-plum underline"
                  >
                    Reset
                  </button>
                )}
              </div>
              <div className="scrollbar-rose flex items-center gap-1.5 overflow-x-auto pb-1">
                {recipes.map((recipe) => {
                  const active = selectedRecipeId === recipe.id;
                  return (
                    <button
                      key={recipe.id}
                      type="button"
                      onClick={() => applyRecipeToForm(recipe)}
                      className={`min-h-[34px] shrink-0 rounded-full border px-3 text-[11px] font-semibold tabular-nums transition-colors ${
                        active
                          ? "border-burgundy bg-burgundy text-blush-canvas"
                          : "border-pale-pink bg-card-white text-burgundy-dark"
                      }`}
                    >
                      {recipe.name} · {formatIDR(recipe.estimatedCogs)}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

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
                    onClick={() => {
                      setStatus(item.id);
                      if (item.id === "pending") {
                        setPoSectionOpen(true);
                      } else {
                        setPaymentStatusChoice("paid");
                      }
                    }}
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

          <div className="grid grid-cols-5 gap-2">
            <div className="col-span-3">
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
                placeholder="Misal: Buket Single"
                className="h-11 w-full rounded-2xl border border-pale-pink bg-blush-canvas/80 px-3.5 text-sm text-burgundy-dark outline-none placeholder:text-muted-plum/60 focus:border-rose-gold focus:bg-card-white"
              />
            </div>

            <div className="col-span-2">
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
                className="h-11 w-full rounded-2xl border border-pale-pink bg-blush-canvas/80 px-3 text-sm font-semibold text-burgundy-dark tabular-nums outline-none placeholder:font-normal placeholder:text-muted-plum/60 focus:border-rose-gold focus:bg-card-white"
              />
            </div>
          </div>

          {/* Komposisi Bahan & Auto-Potong Stok */}
          <div className="space-y-2.5 rounded-2xl border border-pale-pink/90 bg-blush-canvas/75 p-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-burgundy-dark">
                Komposisi Bahan &amp; Potong Stok
              </span>
              {materialLines.length > 0 && (
                <span className="text-[11px] font-semibold text-burgundy tabular-nums">
                  {formatIDR(materialsSubtotal)}
                </span>
              )}
            </div>

            {sortedInventoryOptions.length > 0 ? (
              <div className="flex items-center gap-1.5">
                <select
                  value={pickerMaterialId}
                  onChange={(e) => setPickerMaterialId(e.target.value)}
                  aria-label="Pilih bahan dari stok"
                  className="h-10 min-w-0 flex-1 rounded-xl border border-pale-pink bg-card-white px-2.5 text-xs text-burgundy-dark outline-none focus:border-rose-gold"
                >
                  {sortedInventoryOptions.map((inv) => {
                    const unitShort = INVENTORY_UNIT_SHORT[inv.unit];
                    const fifoLabel = inv.oldestBatchDate
                      ? `FIFO ${formatShortIndoDate(inv.oldestBatchDate)} · `
                      : "";
                    return (
                      <option key={inv.id} value={inv.id}>
                        {inv.name} — {fifoLabel}@{formatIDR(inv.unitPrice)}/
                        {unitShort} (Sisa {formatQty(inv.stockQty)} {unitShort})
                      </option>
                    );
                  })}
                </select>
                <button
                  type="button"
                  onClick={handleAddMaterialLine}
                  className="inline-flex h-10 shrink-0 items-center gap-1 rounded-xl bg-burgundy px-3 text-xs font-semibold text-blush-canvas active:scale-95"
                >
                  <Plus className="h-3.5 w-3.5" strokeWidth={2.3} />
                  Pilih
                </button>
              </div>
            ) : (
              <p className="text-[11px] text-muted-plum">
                Belum ada stok bahan. Tambahkan stok di tab Stok untuk potong
                stok otomatis.
              </p>
            )}

            {/* Selected material lines with Live Multi-Batch Auto-FIFO Preview & Fraction Quick-Chips */}
            {materialLines.length > 0 && (
              <div className="space-y-2">
                {materialLines.map((line) => {
                  const qtyNum = parseDecimalQty(line.qtyStr);
                  const liveInv = inventoryById.get(line.inventoryItemId);
                  const sim = materialFifoSims.get(line.inventoryItemId);
                  const lineCost = sim?.totalCogs ?? 0;
                  const slices = sim?.slices ?? [];
                  const firstSlice = slices[0] ?? null;
                  const oldestDate =
                    firstSlice?.purchasedDate ?? liveInv?.oldestBatchDate ?? null;
                  const unitShort = INVENTORY_UNIT_SHORT[line.unit];
                  const exceedsStock = qtyNum > line.stockQty;

                  return (
                    <div
                      key={line.inventoryItemId}
                      className="rounded-xl border border-pale-pink/80 bg-card-white p-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold text-burgundy-dark">
                            {line.name}
                          </p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-muted-plum tabular-nums">
                            <span>
                              @
                              {formatIDR(
                                firstSlice?.unitPrice ?? line.unitPrice,
                              )}
                              /{unitShort}
                            </span>
                            {oldestDate && (
                              <>
                                <span>·</span>
                                <span className="font-semibold text-burgundy/85">
                                  FIFO {formatShortIndoDate(oldestDate)}
                                </span>
                              </>
                            )}
                            <span>·</span>
                            <span>
                              Sisa {formatQty(line.stockQty)} {unitShort}
                            </span>
                            {exceedsStock && (
                              <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-1.5 py-0.5 font-semibold text-amber-800">
                                <AlertTriangle className="h-2.5 w-2.5" />
                                Melebihi stok
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <span className="text-xs font-bold text-burgundy tabular-nums">
                            {formatIDR(lineCost)}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              handleRemoveMaterialLine(line.inventoryItemId)
                            }
                            aria-label={`Hapus ${line.name}`}
                            className="flex h-7 w-7 items-center justify-center rounded-full text-danger-text/80 hover:bg-danger-bg"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Multi-Batch / Shortfall Auto-FIFO Breakdown Pill */}
                      {(slices.length > 1 || sim?.hasShortfall) && (
                        <div className="mt-1.5 rounded-lg border border-rose-gold/30 bg-pale-pink/35 px-2 py-1 text-[10px] leading-snug text-burgundy-dark tabular-nums">
                          <span className="font-bold text-burgundy">
                            Auto-FIFO:{" "}
                          </span>
                          {slices.map((s, idx) => (
                            <span key={`${s.batchId ?? "shortfall"}-${idx}`}>
                              {idx > 0 ? " + " : ""}
                              {formatQty(s.qtyUsed)} {unitShort} @
                              {formatIDR(s.unitPrice)}
                              {s.batchId === null ? (
                                <span className="font-semibold text-amber-800">
                                  {" "}
                                  (stok kurang · est.)
                                </span>
                              ) : s.purchasedDate ? (
                                ` (${formatShortIndoDate(s.purchasedDate)})`
                              ) : null}
                            </span>
                          ))}{" "}
                          = <strong className="font-bold">{formatIDR(lineCost)}</strong>
                        </div>
                      )}

                      {/* Unit-Aware Quick-Chips + Stepper Qty Input */}
                      {(() => {
                        const linePresets = getQuickQtyPresets(line.unit);
                        const lineFractional = isFractionalUnit(line.unit);
                        return (
                          <div className="mt-2 flex flex-wrap items-center gap-1">
                            {linePresets.map((chip) => {
                              const isSelected = qtyNum === chip.value;
                              return (
                                <button
                                  key={chip.label}
                                  type="button"
                                  onClick={() =>
                                    handleSetLineQty(
                                      line.inventoryItemId,
                                      String(chip.value),
                                    )
                                  }
                                  className={`min-h-[30px] min-w-[30px] rounded-lg border px-2 text-[11px] font-bold transition-colors ${
                                    isSelected
                                      ? "border-burgundy bg-piggy-pink/65 text-burgundy"
                                      : "border-pale-pink bg-blush-canvas text-burgundy-dark"
                                  }`}
                                >
                                  {chip.label}
                                </button>
                              );
                            })}

                            <div className="ml-auto flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  handleBumpLineQty(line.inventoryItemId, -1)
                                }
                                aria-label={`Kurangi jumlah ${line.name}`}
                                className="flex h-[30px] w-[30px] items-center justify-center rounded-lg border border-pale-pink bg-blush-canvas text-burgundy-dark"
                              >
                                <Minus className="h-3 w-3" />
                              </button>
                              <input
                                type="text"
                                inputMode={
                                  lineFractional ? "decimal" : "numeric"
                                }
                                value={line.qtyStr}
                                onChange={(e) =>
                                  handleSetLineQty(
                                    line.inventoryItemId,
                                    lineFractional
                                      ? sanitizeDecimalTyping(e.target.value)
                                      : e.target.value.replace(/[^\d]/g, ""),
                                  )
                                }
                                aria-label={`Jumlah ${line.name}`}
                                className="h-[30px] w-14 rounded-lg border border-pale-pink bg-blush-canvas/80 px-1.5 text-center text-xs font-bold text-burgundy-dark tabular-nums outline-none focus:border-rose-gold focus:bg-card-white"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  handleBumpLineQty(line.inventoryItemId, 1)
                                }
                                aria-label={`Tambah jumlah ${line.name}`}
                                className="flex h-[30px] w-[30px] items-center justify-center rounded-lg border border-pale-pink bg-blush-canvas text-burgundy-dark"
                              >
                                <Plus className="h-3 w-3" />
                              </button>
                              <span className="text-[10px] font-medium text-muted-plum">
                                {unitShort}
                              </span>
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  );
                })}
              </div>
            )}

            <p className="text-[10.5px] leading-snug text-muted-plum">
              Untuk lem tembak/pita, tinggal klik ¼ atau ½ — atau catat rincian
              Biaya Pendukung di bawah.
            </p>

            {/* Multi-Item Biaya Pendukung / HPP Manual */}
            <div className="space-y-2 border-t border-pale-pink/70 pt-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="block text-[11px] font-semibold text-burgundy-dark">
                    Biaya Pendukung / HPP Manual
                  </span>
                  {miscCostTotal > 0 && (
                    <span className="text-[10.5px] font-semibold text-burgundy tabular-nums">
                      Total Pendukung: {formatIDR(miscCostTotal)}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleAddMiscCostRow}
                  className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-full border border-rose-gold/45 bg-card-white px-2.5 text-[11px] font-semibold text-burgundy active:scale-95"
                >
                  <Plus className="h-3 w-3" strokeWidth={2.3} />
                  Tambah Biaya
                </button>
              </div>

              {/* 1-Tap Quick-Add Labeled Chips */}
              <div className="scrollbar-rose flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {QUICK_MISC_CHIPS.map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={() =>
                      handleQuickAddMiscChip(chip.label, chip.amount)
                    }
                    className="min-h-[30px] shrink-0 rounded-full border border-pale-pink bg-card-white px-2.5 text-[10.5px] font-semibold text-burgundy-dark tabular-nums transition-colors active:border-burgundy active:bg-piggy-pink/55"
                  >
                    {chip.chipLabel}
                  </button>
                ))}
              </div>

              {/* Dynamic Labeled Manual Cost Rows */}
              {miscCostRows.length > 0 && (
                <div className="space-y-1.5">
                  {miscCostRows.map((row, idx) => (
                    <div
                      key={row.key}
                      className="flex items-center gap-1.5 rounded-xl border border-pale-pink/80 bg-card-white p-1.5"
                    >
                      <input
                        type="text"
                        maxLength={60}
                        value={row.label}
                        onChange={(e) =>
                          handleUpdateMiscCostRow(row.key, {
                            label: e.target.value,
                          })
                        }
                        aria-label={`Nama biaya pendukung ${idx + 1}`}
                        placeholder="Lem tembak / Boneka / Kartu"
                        className="h-9 min-w-0 flex-1 rounded-lg border border-pale-pink/70 bg-blush-canvas/70 px-2.5 text-xs text-burgundy-dark outline-none placeholder:text-muted-plum/60 focus:border-rose-gold focus:bg-card-white"
                      />
                      <input
                        type="text"
                        inputMode="numeric"
                        value={row.amountStr}
                        onChange={(e) =>
                          handleUpdateMiscCostRow(row.key, {
                            amountStr: e.target.value.replace(/[^\d]/g, ""),
                          })
                        }
                        aria-label={`Nominal biaya pendukung ${idx + 1}`}
                        placeholder="Rp"
                        className="h-9 w-24 shrink-0 rounded-lg border border-pale-pink/70 bg-blush-canvas/70 px-2.5 text-right text-xs font-semibold text-burgundy-dark tabular-nums outline-none placeholder:font-normal placeholder:text-muted-plum/60 focus:border-rose-gold focus:bg-card-white"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveMiscCostRow(row.key)}
                        aria-label={`Hapus biaya ${row.label || idx + 1}`}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-danger-text/80 hover:bg-danger-bg"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Save as Recipe toggle */}
            {materialLines.length > 0 && (
              <label className="flex min-h-[38px] cursor-pointer items-center gap-2.5 rounded-xl border border-pale-pink/80 bg-card-white px-3 py-2 text-xs font-medium text-burgundy-dark">
                <input
                  type="checkbox"
                  checked={saveAsRecipe}
                  onChange={(e) => {
                    setSaveAsRecipe(e.target.checked);
                    setSaveAsRecipeTouched(true);
                  }}
                  className="h-4 w-4 rounded accent-[var(--theme-primary)]"
                />
                <span>
                  Simpan sebagai <strong className="font-semibold">Resep Buket</strong>{" "}
                  untuk 1-tap order berikutnya
                </span>
              </label>
            )}
          </div>

          {/* Estimasi HPP (Auto-Synced or Manual Override) & Catatan — spacious mobile stacking */}
          <div className="space-y-3">
            <div>
              <label
                htmlFor="ord-cogs"
                className="mb-1.5 flex items-center justify-between gap-2 text-xs font-semibold text-burgundy-dark"
              >
                <span>Estimasi HPP (Rp)</span>
                {hasAutoCogsSource && !cogsManuallyEdited && (
                  <span className="rounded-full bg-profit-bg px-2 py-0.5 text-[10px] font-semibold text-profit-text">
                    Otomatis
                  </span>
                )}
              </label>
              <input
                id="ord-cogs"
                type="text"
                inputMode="numeric"
                value={
                  hasAutoCogsSource && !cogsManuallyEdited
                    ? String(autoComputedCogs)
                    : manualCogsStr
                }
                onChange={(e) => {
                  setCogsManuallyEdited(true);
                  setManualCogsStr(e.target.value.replace(/[^\d]/g, ""));
                }}
                placeholder="15000"
                className="h-11 w-full rounded-2xl border border-pale-pink bg-blush-canvas/80 px-3.5 text-sm font-semibold text-burgundy-dark tabular-nums outline-none placeholder:font-normal placeholder:text-muted-plum/60 focus:border-rose-gold focus:bg-card-white"
              />
            </div>

            <div>
              <label
                htmlFor="ord-notes"
                className="mb-1.5 block text-xs font-semibold text-burgundy-dark"
              >
                Catatan (Opsional)
              </label>
              <input
                id="ord-notes"
                type="text"
                maxLength={200}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Warna pita, request khusus"
                className="h-11 w-full rounded-2xl border border-pale-pink bg-blush-canvas/80 px-3.5 text-sm text-burgundy-dark outline-none placeholder:text-muted-plum/60 focus:border-rose-gold focus:bg-card-white"
              />
            </div>
          </div>

          {/* Optional Collapsible Detail PO & Pembayaran Section */}
          <div className="overflow-hidden rounded-2xl border border-pale-pink/90 bg-blush-canvas/65">
            <button
              type="button"
              onClick={() => setPoSectionOpen((prev) => !prev)}
              aria-expanded={poSectionOpen}
              className="flex min-h-[42px] w-full items-center justify-between gap-2 px-3.5 py-2 text-left text-xs font-bold text-burgundy-dark"
            >
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-burgundy" />
                Detail PO &amp; Pembayaran (Opsional)
              </span>
              <ChevronDown
                className={`h-4 w-4 text-muted-plum transition-transform duration-200 ${
                  poSectionOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {poSectionOpen && (
              <div className="space-y-3 border-t border-pale-pink/75 px-3.5 py-3">
                {/* Tanggal & Jam Ambil + Quick WIB Chips */}
                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-burgundy-dark">
                      Jadwal Ambil
                    </span>
                    <div className="flex items-center gap-1">
                      {(
                        [
                          { label: "Hari ini", iso: todayWib },
                          { label: "Besok", iso: tomorrowWib },
                          { label: "Lusa", iso: lusaWib },
                        ] as const
                      ).map((chip) => (
                        <button
                          key={chip.label}
                          type="button"
                          onClick={() => setPickupDate(chip.iso)}
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                            pickupDate === chip.iso
                              ? "border-burgundy bg-pale-pink/65 text-burgundy"
                              : "border-pale-pink bg-card-white text-muted-plum"
                          }`}
                        >
                          {chip.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-[1.35fr_1fr] gap-2">
                    <input
                      type="date"
                      aria-label="Tanggal ambil"
                      value={pickupDate}
                      onChange={(e) => setPickupDate(e.target.value)}
                      className="h-10 w-full rounded-xl border border-pale-pink bg-card-white px-3 text-xs font-medium text-burgundy-dark outline-none focus:border-rose-gold"
                    />
                    <input
                      type="time"
                      aria-label="Jam ambil"
                      value={pickupTime}
                      onChange={(e) => setPickupTime(e.target.value)}
                      className="h-10 w-full rounded-xl border border-pale-pink bg-card-white px-3 text-xs font-medium text-burgundy-dark outline-none focus:border-rose-gold"
                    />
                  </div>
                </div>

                {/* Pembayaran & DP + Quick Chips */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-burgundy-dark">
                      Pembayaran &amp; DP
                    </span>
                    <span className="text-[11px] font-bold text-burgundy tabular-nums">
                      Sisa:{" "}
                      {formatIDR(
                        paymentStatusChoice === "paid"
                          ? 0
                          : Math.max(0, sellingNum - parseIntInput(dpAmountStr)),
                      )}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: "unpaid", label: "Belum Bayar" },
                        { id: "dp", label: "DP 50%" },
                        { id: "paid", label: "Lunas" },
                      ] as const
                    ).map((chip) => {
                      const active = paymentStatusChoice === chip.id;
                      return (
                        <button
                          key={chip.id}
                          type="button"
                          onClick={() => {
                            setPaymentStatusChoice(chip.id);
                            if (chip.id === "unpaid") {
                              setDpAmountStr("");
                            } else if (chip.id === "dp") {
                              const half =
                                sellingNum > 0
                                  ? Math.round(sellingNum / 2)
                                  : 0;
                              setDpAmountStr(half > 0 ? String(half) : "");
                            } else {
                              setDpAmountStr(
                                sellingNum > 0 ? String(sellingNum) : "",
                              );
                            }
                          }}
                          className={`min-h-[34px] rounded-xl border text-[11px] font-semibold transition-colors ${
                            active
                              ? chip.id === "paid"
                                ? "border-profit-text/30 bg-profit-bg text-profit-text"
                                : chip.id === "dp"
                                  ? "border-amber-300 bg-amber-100 text-amber-800"
                                  : "border-danger-text/30 bg-danger-bg text-danger-text"
                              : "border-pale-pink bg-card-white text-muted-plum"
                          }`}
                        >
                          {chip.label}
                        </button>
                      );
                    })}
                  </div>

                  <div>
                    <label
                      htmlFor="ord-dp"
                      className="mb-1 block text-[10.5px] font-medium text-muted-plum"
                    >
                      Nominal DP Masuk (Rp)
                    </label>
                    <input
                      id="ord-dp"
                      type="text"
                      inputMode="numeric"
                      value={dpAmountStr}
                      onChange={(e) => {
                        const clean = e.target.value.replace(/[^\d]/g, "");
                        setDpAmountStr(clean);
                        const num = parseIntInput(clean);
                        if (num <= 0) {
                          setPaymentStatusChoice("unpaid");
                        } else if (sellingNum > 0 && num >= sellingNum) {
                          setPaymentStatusChoice("paid");
                        } else {
                          setPaymentStatusChoice("dp");
                        }
                      }}
                      placeholder="0"
                      className="h-10 w-full rounded-xl border border-pale-pink bg-card-white px-3 text-xs font-semibold text-burgundy-dark tabular-nums outline-none placeholder:font-normal placeholder:text-muted-plum/60 focus:border-rose-gold"
                    />
                  </div>
                </div>

                {/* No. WA Pelanggan & Tag Event */}
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label
                      htmlFor="ord-phone"
                      className="mb-1 block text-[11px] font-semibold text-burgundy-dark"
                    >
                      No. WA Pelanggan
                    </label>
                    <input
                      id="ord-phone"
                      type="tel"
                      maxLength={24}
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="0812..."
                      className="h-10 w-full rounded-xl border border-pale-pink bg-card-white px-3 text-xs text-burgundy-dark tabular-nums outline-none placeholder:text-muted-plum/60 focus:border-rose-gold"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="ord-event"
                      className="mb-1 block text-[11px] font-semibold text-burgundy-dark"
                    >
                      Tag Event
                    </label>
                    <input
                      id="ord-event"
                      type="text"
                      maxLength={40}
                      value={eventTag}
                      onChange={(e) => setEventTag(e.target.value)}
                      placeholder="Wisuda / Ultah"
                      className="h-10 w-full rounded-xl border border-pale-pink bg-card-white px-3 text-xs text-burgundy-dark outline-none placeholder:text-muted-plum/60 focus:border-rose-gold"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {EVENT_TAG_CHIPS.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() =>
                        setEventTag((prev) => (prev === tag ? "" : tag))
                      }
                      className={`rounded-full border px-2.5 py-0.5 text-[10.5px] font-semibold transition-colors ${
                        eventTag === tag
                          ? "border-burgundy bg-pale-pink/65 text-burgundy"
                          : "border-pale-pink bg-card-white text-muted-plum"
                      }`}
                    >
                      {tag}
                    </button>
                  ))}
                </div>

                {/* Ucapan Kartu */}
                <div>
                  <div className="mb-1 flex items-center justify-between text-[11px]">
                    <label
                      htmlFor="ord-card-msg"
                      className="font-semibold text-burgundy-dark"
                    >
                      Ucapan Kartu
                    </label>
                    <span className="text-[10px] text-muted-plum tabular-nums">
                      {cardMessage.length}/500
                    </span>
                  </div>
                  <textarea
                    id="ord-card-msg"
                    rows={2}
                    maxLength={500}
                    value={cardMessage}
                    onChange={(e) => setCardMessage(e.target.value.slice(0, 500))}
                    placeholder="Selamat wisuda ya! Semoga sukses selalu..."
                    className="w-full resize-none rounded-xl border border-pale-pink bg-card-white px-3 py-2 text-xs text-burgundy-dark outline-none placeholder:text-muted-plum/60 focus:border-rose-gold"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Live Net Profit Preview */}
          <div className="flex items-center justify-between rounded-2xl border border-pale-pink/90 bg-blush-canvas px-4 py-3">
            <div>
              <p className="text-xs font-medium text-muted-plum">
                Estimasi Laba Bersih
              </p>
              <p className="text-[10.5px] text-muted-plum tabular-nums">
                Jual {formatIDR(sellingNum)} − HPP {formatIDR(effectiveCogs)}
              </p>
            </div>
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

      <PricingCalculatorSheet
        isOpen={pricingOpen}
        onClose={() => setPricingOpen(false)}
        recipes={recipes}
        materials={inventoryOptions}
        defaultLaborRatePerHour={studioLaborRate}
        defaultOverheadPercent={studioOverhead}
        initialRecipeId={pricingRecipeId}
        initialMode={pricingMode}
        onStudioDefaultsUpdated={(defaults) => {
          setStudioLaborRate(defaults.defaultLaborRatePerHour);
          setStudioOverhead(defaults.defaultOverheadPercent);
        }}
        onStartCustomOrder={openOrderWithCalcDraft}
      />

      {/* 1-Tap WhatsApp Billing Sheet */}
      <BillingSheet
        orders={orderList}
        todayWib={todayWib}
        isOpen={billingOpen}
        onClose={() => setBillingOpen(false)}
        onMarkOrderPaid={handleMarkOrderPaid}
      />

      {/* Edit Existing Order PO & Payment Details Modal (zero impact on FIFO stock) */}
      <CenterModal
        open={editingPoOrder !== null}
        onClose={() => {
          setEditingPoOrder(null);
          setEpError(null);
        }}
        title="Edit Detail PO & Pembayaran"
        subtitle={
          editingPoOrder
            ? `${editingPoOrder.customerName} · ${editingPoOrder.bouquetName}`
            : undefined
        }
      >
        {editingPoOrder && (
          <form onSubmit={handleSaveEditPo} className="space-y-3.5">
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-burgundy-dark">
                  Jadwal Ambil
                </span>
                <div className="flex items-center gap-1">
                  {(
                    [
                      { label: "Hari ini", iso: todayWib },
                      { label: "Besok", iso: tomorrowWib },
                      { label: "Lusa", iso: lusaWib },
                    ] as const
                  ).map((chip) => (
                    <button
                      key={chip.label}
                      type="button"
                      onClick={() => setEpPickupDate(chip.iso)}
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                        epPickupDate === chip.iso
                          ? "border-burgundy bg-pale-pink/65 text-burgundy"
                          : "border-pale-pink bg-card-white text-muted-plum"
                      }`}
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-[1.35fr_1fr] gap-2">
                <input
                  type="date"
                  aria-label="Tanggal ambil"
                  value={epPickupDate}
                  onChange={(e) => setEpPickupDate(e.target.value)}
                  className="h-11 w-full rounded-2xl border border-pale-pink bg-blush-canvas/80 px-3 text-xs font-medium text-burgundy-dark outline-none focus:border-rose-gold focus:bg-card-white"
                />
                <input
                  type="time"
                  aria-label="Jam ambil"
                  value={epPickupTime}
                  onChange={(e) => setEpPickupTime(e.target.value)}
                  className="h-11 w-full rounded-2xl border border-pale-pink bg-blush-canvas/80 px-3 text-xs font-medium text-burgundy-dark outline-none focus:border-rose-gold focus:bg-card-white"
                />
              </div>
            </div>

            <div className="space-y-2 rounded-2xl border border-pale-pink/85 bg-blush-canvas/65 p-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-burgundy-dark">
                  Pembayaran &amp; DP
                </span>
                <span className="text-xs font-bold text-burgundy tabular-nums">
                  Sisa:{" "}
                  {formatIDR(
                    epPaymentStatus === "paid"
                      ? 0
                      : Math.max(
                          0,
                          editingPoOrder.sellingPrice - parseIntInput(epDpStr),
                        ),
                  )}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: "unpaid", label: "Belum Bayar" },
                    { id: "dp", label: "DP 50%" },
                    { id: "paid", label: "Lunas" },
                  ] as const
                ).map((chip) => {
                  const active = epPaymentStatus === chip.id;
                  return (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => {
                        setEpPaymentStatus(chip.id);
                        if (chip.id === "unpaid") {
                          setEpDpStr("");
                        } else if (chip.id === "dp") {
                          const half = Math.round(
                            editingPoOrder.sellingPrice / 2,
                          );
                          setEpDpStr(half > 0 ? String(half) : "");
                        } else if (!epDpStr) {
                          setEpDpStr(String(editingPoOrder.sellingPrice));
                        }
                      }}
                      className={`min-h-[36px] rounded-xl border text-[11px] font-semibold transition-colors ${
                        active
                          ? chip.id === "paid"
                            ? "border-profit-text/30 bg-profit-bg text-profit-text"
                            : chip.id === "dp"
                              ? "border-amber-300 bg-amber-100 text-amber-800"
                              : "border-danger-text/30 bg-danger-bg text-danger-text"
                          : "border-pale-pink bg-card-white text-muted-plum"
                      }`}
                    >
                      {chip.label}
                    </button>
                  );
                })}
              </div>

              <div>
                <label
                  htmlFor="edit-po-dp"
                  className="mb-1 block text-[11px] font-medium text-muted-plum"
                >
                  Nominal DP Masuk (Rp · Harga jual{" "}
                  {formatIDR(editingPoOrder.sellingPrice)})
                </label>
                <input
                  id="edit-po-dp"
                  type="text"
                  inputMode="numeric"
                  value={epDpStr}
                  onChange={(e) => {
                    const clean = e.target.value.replace(/[^\d]/g, "");
                    setEpDpStr(clean);
                    const num = parseIntInput(clean);
                    if (num <= 0) {
                      setEpPaymentStatus("unpaid");
                    } else if (
                      editingPoOrder.sellingPrice > 0 &&
                      num >= editingPoOrder.sellingPrice
                    ) {
                      setEpPaymentStatus("paid");
                    } else {
                      setEpPaymentStatus("dp");
                    }
                  }}
                  placeholder="0"
                  className="h-10 w-full rounded-xl border border-pale-pink bg-card-white px-3 text-xs font-semibold text-burgundy-dark tabular-nums outline-none focus:border-rose-gold"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label
                  htmlFor="edit-po-phone"
                  className="mb-1 block text-xs font-semibold text-burgundy-dark"
                >
                  No. WA Pelanggan
                </label>
                <input
                  id="edit-po-phone"
                  type="tel"
                  maxLength={24}
                  value={epCustomerPhone}
                  onChange={(e) => setEpCustomerPhone(e.target.value)}
                  placeholder="0812..."
                  className="h-10 w-full rounded-xl border border-pale-pink bg-blush-canvas/80 px-3 text-xs text-burgundy-dark tabular-nums outline-none focus:border-rose-gold focus:bg-card-white"
                />
              </div>
              <div>
                <label
                  htmlFor="edit-po-event"
                  className="mb-1 block text-xs font-semibold text-burgundy-dark"
                >
                  Tag Event
                </label>
                <input
                  id="edit-po-event"
                  type="text"
                  maxLength={40}
                  value={epEventTag}
                  onChange={(e) => setEpEventTag(e.target.value)}
                  placeholder="Wisuda / Ultah"
                  className="h-10 w-full rounded-xl border border-pale-pink bg-blush-canvas/80 px-3 text-xs text-burgundy-dark outline-none focus:border-rose-gold focus:bg-card-white"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {EVENT_TAG_CHIPS.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() =>
                    setEpEventTag((prev) => (prev === tag ? "" : tag))
                  }
                  className={`rounded-full border px-2.5 py-0.5 text-[10.5px] font-semibold transition-colors ${
                    epEventTag === tag
                      ? "border-burgundy bg-pale-pink/65 text-burgundy"
                      : "border-pale-pink bg-card-white text-muted-plum"
                  }`}
                >
                  {tag}
                </button>
              ))}
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between text-xs">
                <label
                  htmlFor="edit-po-card"
                  className="font-semibold text-burgundy-dark"
                >
                  Ucapan Kartu
                </label>
                <span className="text-[10.5px] text-muted-plum tabular-nums">
                  {epCardMessage.length}/500
                </span>
              </div>
              <textarea
                id="edit-po-card"
                rows={2}
                maxLength={500}
                value={epCardMessage}
                onChange={(e) => setEpCardMessage(e.target.value.slice(0, 500))}
                placeholder="Pesan kartu ucapan untuk pelanggan"
                className="w-full resize-none rounded-2xl border border-pale-pink bg-blush-canvas/80 px-3.5 py-2.5 text-xs text-burgundy-dark outline-none focus:border-rose-gold focus:bg-card-white"
              />
            </div>

            <div>
              <label
                htmlFor="edit-po-notes"
                className="mb-1 block text-xs font-semibold text-burgundy-dark"
              >
                Catatan
              </label>
              <input
                id="edit-po-notes"
                type="text"
                maxLength={200}
                value={epNotes}
                onChange={(e) => setEpNotes(e.target.value)}
                placeholder="Catatan internal"
                className="h-10 w-full rounded-xl border border-pale-pink bg-blush-canvas/80 px-3 text-xs text-burgundy-dark outline-none focus:border-rose-gold focus:bg-card-white"
              />
            </div>

            {epError && (
              <p className="rounded-2xl bg-danger-bg px-3.5 py-2 text-xs font-medium text-danger-text">
                {epError}
              </p>
            )}

            <m.button
              type="submit"
              whileTap={{ scale: 0.97 }}
              transition={SPRING_TAP}
              disabled={epSaving}
              className="btn-burgundy flex h-12 w-full items-center justify-center gap-2 rounded-2xl px-4 text-sm font-semibold disabled:opacity-60"
            >
              {epSaving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Check className="h-4 w-4" strokeWidth={2.2} />
              )}
              Simpan Detail PO
            </m.button>
          </form>
        )}
      </CenterModal>

      {/* Unified 2-Step Verification Modal for Crucial Order & Recipe Actions */}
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

        if (pendingAction.kind === "complete") {
          const { order, markPaid } = pendingAction;
          const remaining = getRemainingBalance({
            status: order.status,
            paymentStatus: order.paymentStatus,
            dpAmount: order.dpAmount,
            totalAmount: order.sellingPrice,
          });
          title = markPaid
            ? "Selesaikan & Lunaskan Pesanan?"
            : "Selesaikan Pesanan Ini?";
          tone = "emerald";
          details = [
            { label: "Pelanggan", value: order.customerName },
            { label: "Nama Buket", value: order.bouquetName },
            {
              label: "Harga Jual",
              value: formatIDR(order.sellingPrice),
              highlight: true,
            },
            {
              label: "Pembayaran",
              value:
                markPaid || remaining <= 0
                  ? "Menjadi Lunas"
                  : `Sisa ${formatIDR(remaining)}`,
            },
          ];
          impactNote =
            "Omzet & Laba Bersih bertambah, dan order akan disinkronkan ke Google Sheets.";
          confirmLabel = markPaid
            ? "Ya, Selesaikan & Lunaskan"
            : "Ya, Selesaikan Pesanan";
        } else if (pendingAction.kind === "cancel") {
          const { order } = pendingAction;
          title = "Batalkan Pesanan Ini?";
          tone = "danger";
          details = [
            { label: "Pelanggan", value: order.customerName },
            { label: "Nama Buket", value: order.bouquetName },
            {
              label: "Nominal",
              value: formatIDR(order.sellingPrice),
              highlight: true,
            },
          ];
          impactNote =
            "Pesanan dibatalkan, dihapus dari tagihan aktif, dan stok FIFO yang terpakai akan dikembalikan.";
          confirmLabel = "Ya, Batalkan Pesanan";
        } else if (pendingAction.kind === "markPaid") {
          const { order } = pendingAction;
          const remaining = getRemainingBalance({
            status: order.status,
            paymentStatus: order.paymentStatus,
            dpAmount: order.dpAmount,
            totalAmount: order.sellingPrice,
          });
          title = "Tandai Pesanan Lunas?";
          tone = "emerald";
          details = [
            { label: "Pelanggan", value: order.customerName },
            { label: "Nama Buket", value: order.bouquetName },
            {
              label: "DP Tercatat",
              value: order.dpAmount > 0 ? formatIDR(order.dpAmount) : "Rp0",
            },
            {
              label: "Sisa Pelunasan",
              value: formatIDR(remaining),
              highlight: true,
            },
          ];
          impactNote =
            "Status pembayaran akan ditandai Lunas dan dikeluarkan dari daftar tagihan aktif.";
          confirmLabel = "Ya, Tandai Lunas";
        } else if (pendingAction.kind === "deleteOrder") {
          const { order } = pendingAction;
          title = "Hapus Pesanan Permanen?";
          tone = "danger";
          details = [
            { label: "Pelanggan", value: order.customerName },
            { label: "Nama Buket", value: order.bouquetName },
            {
              label: "Harga Jual",
              value: formatIDR(order.sellingPrice),
              highlight: true,
            },
            { label: "Status", value: STATUS_META[order.status].label },
          ];
          impactNote =
            "Pesanan akan dihapus permanen. Jika pesanan masih aktif, stok FIFO yang terpakai akan dikembalikan.";
          confirmLabel = "Ya, Hapus Permanen";
        } else {
          const { recipe } = pendingAction;
          title = "Hapus Resep Buket?";
          tone = "danger";
          details = [
            { label: "Nama Resep", value: recipe.name },
            { label: "HPP Live", value: formatIDR(recipe.estimatedCogs) },
            {
              label: "Harga Jual",
              value:
                recipe.defaultSellingPrice > 0
                  ? formatIDR(recipe.defaultSellingPrice)
                  : "Belum diatur",
              highlight: true,
            },
          ];
          impactNote =
            "Resep buket ini akan dihapus permanen. Order yang sudah tercatat sebelumnya tetap aman.";
          confirmLabel = "Ya, Hapus Resep";
        }

        const handleConfirm = async () => {
          const current = pendingAction;
          try {
            if (current.kind === "complete") {
              await handleStatusChange(current.order.id, "done", {
                markPaid: current.markPaid,
              });
            } else if (current.kind === "cancel") {
              await handleStatusChange(current.order.id, "cancelled");
            } else if (current.kind === "markPaid") {
              await handleMarkOrderPaid(current.order.id);
            } else if (current.kind === "deleteOrder") {
              await handleDeleteOrder(current.order.id);
            } else {
              await handleDeleteRecipe(current.recipe.id);
            }
          } catch {
            // Action error state is already surfaced by the underlying handler
          } finally {
            setPendingAction(null);
          }
        };

        return (
          <ConfirmActionModal
            isOpen={true}
            onClose={() => setPendingAction(null)}
            onConfirm={handleConfirm}
            title={title}
            tone={tone}
            details={details}
            impactNote={impactNote}
            confirmLabel={confirmLabel}
            isLoading={
              pendingAction.kind === "deleteRecipe"
                ? deletingRecipeId === pendingAction.recipe.id
                : busyOrderId === pendingAction.order.id
            }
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
