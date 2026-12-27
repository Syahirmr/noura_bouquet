"use client";

import { m } from "framer-motion";
import {
  AlertTriangle,
  BookOpen,
  Calculator,
  Check,
  ChevronDown,
  Copy,
  Loader2,
  Minus,
  Plus,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { simulateFifoCost, type InventoryBatchDTO } from "@/lib/fifo";
import { formatIDR } from "@/lib/format";
import {
  calculateBouquetPricing,
  clampExtraCost,
  clampLaborMinutes,
  clampLaborRate,
  clampOverheadPercent,
  clampTargetMarginPercent,
  type MarginHealthStatus,
  type PricingLineInput,
} from "@/lib/pricing-utils";
import type { RecipeWithLiveCogsDTO } from "@/lib/recipes";
import { CenterModal } from "./CenterModal";

export type PricingMaterialOption = {
  id: number;
  name: string;
  unit: string;
  stockQty: number;
  unitPrice: number;
  wastePercent: number;
  batches?: InventoryBatchDTO[];
};

export type PricingStudioDefaults = {
  defaultLaborRatePerHour: number;
  defaultOverheadPercent: number;
};

type PricingMode = "recipe" | "quick";

type QuickSimLine = {
  materialId: number;
  name: string;
  unit: string;
  qtyStr: string;
  unitPrice: number;
  customUnitPriceStr: string;
  wastePercent: number;
  batches?: InventoryBatchDTO[];
};

type PricingCalculatorSheetProps = {
  isOpen: boolean;
  onClose: () => void;
  recipes: RecipeWithLiveCogsDTO[];
  materials: PricingMaterialOption[];
  defaultLaborRatePerHour: number;
  defaultOverheadPercent: number;
  initialRecipeId?: number | null;
  initialMode?: PricingMode;
  onRecipeUpdated?: (updatedRecipe: RecipeWithLiveCogsDTO) => void;
  onStudioDefaultsUpdated?: (defaults: PricingStudioDefaults) => void;
};

const SPRING_TAP = { type: "spring" as const, stiffness: 420, damping: 30 };
const LABOR_MINUTE_CHIPS = [15, 30, 45, 60] as const;
const OVERHEAD_CHIPS = [0, 5, 10, 15] as const;

const UNIT_SHORT: Record<string, string> = {
  pcs: "pcs",
  lembar: "lbr",
  tangkai: "tgk",
  meter: "m",
  batang: "btg",
  roll: "roll",
  pack: "pack",
};

const HEALTH_META: Record<
  MarginHealthStatus,
  { label: string; badgeClass: string }
> = {
  loss: {
    label: "Rugi",
    badgeClass: "bg-danger-bg text-danger-text border border-danger-text/25",
  },
  thin: {
    label: "Tipis",
    badgeClass: "bg-amber-100 text-amber-800 border border-amber-300/60",
  },
  healthy: {
    label: "Sehat",
    badgeClass: "bg-profit-bg text-profit-text border border-profit-text/20",
  },
  strong: {
    label: "Mantap",
    badgeClass: "bg-profit-bg text-profit-text border border-profit-text/25",
  },
};

function parseIntDigits(raw: string): number {
  const digits = raw.replace(/[^\d]/g, "");
  return digits.length > 0 ? Number(digits) : 0;
}

function parseQtyValue(raw: string): number {
  const normalized = raw.replace(",", ".").replace(/[^0-9.]/g, "");
  const parts = normalized.split(".");
  const clean =
    parts.length > 1 ? `${parts[0]}.${parts.slice(1).join("")}` : normalized;
  const parsed = Number(clean);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Math.round(parsed * 100) / 100;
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

function formatPercentOneDecimal(value: number): string {
  if (!Number.isFinite(value)) return "0%";
  const rounded = Math.round(value * 10) / 10;
  return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)}%`;
}

export function PricingCalculatorSheet({
  isOpen,
  onClose,
  recipes,
  materials,
  defaultLaborRatePerHour,
  defaultOverheadPercent,
  initialRecipeId = null,
  initialMode = "quick",
  onRecipeUpdated,
  onStudioDefaultsUpdated,
}: PricingCalculatorSheetProps) {
  const router = useRouter();
  const wasOpenRef = useRef(false);

  const [mode, setMode] = useState<PricingMode>(initialMode);
  const [selectedRecipeId, setSelectedRecipeId] = useState<number | null>(
    initialRecipeId,
  );

  // Saved studio defaults (tracks live updates after clicking "Simpan default")
  const [savedLaborRate, setSavedLaborRate] = useState(defaultLaborRatePerHour);
  const [savedOverhead, setSavedOverhead] = useState(defaultOverheadPercent);

  // Shared pricing parameters
  const [laborMinutesStr, setLaborMinutesStr] = useState("30");
  const [laborRateStr, setLaborRateStr] = useState(
    String(defaultLaborRatePerHour),
  );
  const [overheadStr, setOverheadStr] = useState(
    String(defaultOverheadPercent),
  );
  const [targetMargin, setTargetMargin] = useState(50);

  // Recipe mode: optional temporary extra cost simulation (does not overwrite recipe.miscCost)
  const [recipeTempExtraStr, setRecipeTempExtraStr] = useState("");

  // Quick simulation mode state
  const [quickLines, setQuickLines] = useState<QuickSimLine[]>([]);
  const [quickExtraStr, setQuickExtraStr] = useState("");
  const [materialSearch, setMaterialSearch] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);

  // UI feedback states
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [savingDefault, setSavingDefault] = useState(false);
  const [defaultSavedToast, setDefaultSavedToast] = useState(false);
  const [applyingRecipe, setApplyingRecipe] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [feedbackSuccess, setFeedbackSuccess] = useState<string | null>(null);

  useEffect(() => {
    setSavedLaborRate(defaultLaborRatePerHour);
  }, [defaultLaborRatePerHour]);

  useEffect(() => {
    setSavedOverhead(defaultOverheadPercent);
  }, [defaultOverheadPercent]);

  const materialMap = useMemo(() => {
    const map = new Map<number, PricingMaterialOption>();
    for (const mat of materials) {
      map.set(mat.id, mat);
    }
    return map;
  }, [materials]);

  const applyRecipeParams = (recipe: RecipeWithLiveCogsDTO | null) => {
    if (!recipe) {
      setLaborMinutesStr("0");
      setOverheadStr(String(savedOverhead));
      setTargetMargin(50);
      setRecipeTempExtraStr("");
      return;
    }
    setLaborMinutesStr(String(recipe.laborMinutes ?? 0));
    setOverheadStr(String(recipe.overheadPercent ?? 0));
    setTargetMargin(clampTargetMarginPercent(recipe.targetMarginPercent ?? 50));
    setRecipeTempExtraStr("");
  };

  // Initialize sheet cleanly only on closed -> open transition
  useEffect(() => {
    const justOpened = isOpen && !wasOpenRef.current;
    wasOpenRef.current = isOpen;
    if (!justOpened) return;

    setFeedbackError(null);
    setFeedbackSuccess(null);
    setCopiedSummary(false);
    setDefaultSavedToast(false);
    setDetailsOpen(false);
    setPickerOpen(false);
    setMaterialSearch("");
    setLaborRateStr(String(savedLaborRate));

    const targetMode: PricingMode =
      initialRecipeId !== null
        ? "recipe"
        : initialMode === "recipe" && recipes.length === 0
          ? "quick"
          : initialMode;

    setMode(targetMode);

    if (targetMode === "recipe") {
      const targetRecipe =
        (initialRecipeId !== null
          ? recipes.find((r) => r.id === initialRecipeId)
          : null) ??
        recipes[0] ??
        null;
      setSelectedRecipeId(targetRecipe?.id ?? null);
      applyRecipeParams(targetRecipe);
    } else {
      const fallbackRecipe =
        (initialRecipeId !== null
          ? recipes.find((r) => r.id === initialRecipeId)
          : null) ??
        recipes[0] ??
        null;
      setSelectedRecipeId(fallbackRecipe?.id ?? null);
      setLaborMinutesStr("30");
      setOverheadStr(String(savedOverhead));
      setTargetMargin(50);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialMode, initialRecipeId, recipes, savedLaborRate, savedOverhead]);

  const selectedRecipe = useMemo(() => {
    if (selectedRecipeId === null) return recipes[0] ?? null;
    return recipes.find((r) => r.id === selectedRecipeId) ?? recipes[0] ?? null;
  }, [recipes, selectedRecipeId]);

  const handleSwitchMode = (nextMode: PricingMode) => {
    setMode(nextMode);
    setFeedbackError(null);
    setFeedbackSuccess(null);
    setCopiedSummary(false);
    if (nextMode === "recipe") {
      applyRecipeParams(selectedRecipe);
    } else {
      setOverheadStr(String(savedOverhead));
    }
  };

  const handleSelectRecipe = (recipeId: number) => {
    setSelectedRecipeId(recipeId);
    setFeedbackError(null);
    setFeedbackSuccess(null);
    const found = recipes.find((r) => r.id === recipeId) ?? null;
    applyRecipeParams(found);
  };

  // Build pricing lines for the active mode
  const pricingLines = useMemo<PricingLineInput[]>(() => {
    if (mode === "recipe") {
      if (!selectedRecipe) return [];
      return selectedRecipe.items.map((item) => {
        const mat = materialMap.get(item.inventoryItemId);
        const batches = mat?.batches;
        let effectiveUnitCost = item.unitPrice;
        if (batches && batches.length > 0 && item.qtyUsed > 0) {
          const sim = simulateFifoCost(batches, item.qtyUsed, item.unitPrice);
          effectiveUnitCost = sim.totalCogs / item.qtyUsed;
        }
        return {
          id: item.inventoryItemId,
          name: item.name,
          qty: item.qtyUsed,
          unitCost: effectiveUnitCost,
          wastePercent: mat?.wastePercent ?? item.wastePercent ?? 0,
        };
      });
    }

    return quickLines.map((line) => {
      const qty = parseQtyValue(line.qtyStr);
      const needsManualPrice = line.unitPrice <= 0;
      let effectiveUnitCost = needsManualPrice
        ? parseIntDigits(line.customUnitPriceStr)
        : line.unitPrice;

      if (
        !needsManualPrice &&
        line.batches &&
        line.batches.length > 0 &&
        qty > 0
      ) {
        const sim = simulateFifoCost(line.batches, qty, line.unitPrice);
        effectiveUnitCost = sim.totalCogs / qty;
      }

      return {
        id: line.materialId,
        name: line.name,
        qty,
        unitCost: effectiveUnitCost,
        wastePercent: line.wastePercent,
      };
    });
  }, [mode, selectedRecipe, materialMap, quickLines]);

  const laborMinutes = clampLaborMinutes(parseIntDigits(laborMinutesStr));
  const laborRatePerHour = clampLaborRate(parseIntDigits(laborRateStr));
  const overheadPercent = clampOverheadPercent(parseIntDigits(overheadStr));

  const recipeMiscCost =
    mode === "recipe" && selectedRecipe ? selectedRecipe.miscCost : 0;
  const tempExtraCost =
    mode === "recipe"
      ? clampExtraCost(parseIntDigits(recipeTempExtraStr))
      : clampExtraCost(parseIntDigits(quickExtraStr));
  const combinedExtraCost = clampExtraCost(recipeMiscCost + tempExtraCost);

  const breakdown = useMemo(
    () =>
      calculateBouquetPricing({
        lines: pricingLines,
        extraCost: combinedExtraCost,
        laborMinutes,
        laborRatePerHour,
        overheadPercent,
        targetMarginPercent: targetMargin,
        currentSellingPrice:
          mode === "recipe" &&
          selectedRecipe &&
          selectedRecipe.defaultSellingPrice > 0
            ? selectedRecipe.defaultSellingPrice
            : null,
      }),
    [
      pricingLines,
      combinedExtraCost,
      laborMinutes,
      laborRatePerHour,
      overheadPercent,
      targetMargin,
      mode,
      selectedRecipe,
    ],
  );

  // Quick mode filtered material picker
  const addedMaterialIds = useMemo(
    () => new Set(quickLines.map((l) => l.materialId)),
    [quickLines],
  );

  const filteredMaterials = useMemo(() => {
    const q = materialSearch.trim().toLowerCase();
    const list = q
      ? materials.filter((mItem) => mItem.name.toLowerCase().includes(q))
      : materials;
    return list.slice(0, 24);
  }, [materials, materialSearch]);

  const handleAddQuickMaterial = (mat: PricingMaterialOption) => {
    setFeedbackError(null);
    setQuickLines((prev) => {
      const existing = prev.find((l) => l.materialId === mat.id);
      if (existing) {
        const nextQty = Math.round((parseQtyValue(existing.qtyStr) + 1) * 100) / 100;
        return prev.map((l) =>
          l.materialId === mat.id ? { ...l, qtyStr: String(nextQty) } : l,
        );
      }
      return [
        ...prev,
        {
          materialId: mat.id,
          name: mat.name,
          unit: mat.unit,
          qtyStr: "1",
          unitPrice: mat.unitPrice,
          customUnitPriceStr: mat.unitPrice > 0 ? String(mat.unitPrice) : "",
          wastePercent: mat.wastePercent,
          batches: mat.batches,
        },
      ];
    });
    setMaterialSearch("");
  };

  const handleStepQuickQty = (materialId: number, delta: number) => {
    setQuickLines((prev) =>
      prev.map((l) => {
        if (l.materialId !== materialId) return l;
        const current = parseQtyValue(l.qtyStr);
        const next = Math.max(0.25, Math.round((current + delta) * 100) / 100);
        return { ...l, qtyStr: String(next) };
      }),
    );
  };

  const handleRemoveQuickLine = (materialId: number) => {
    setQuickLines((prev) => prev.filter((l) => l.materialId !== materialId));
  };

  const handleResetQuickSim = () => {
    setQuickLines([]);
    setQuickExtraStr("");
    setLaborMinutesStr("30");
    setOverheadStr(String(savedOverhead));
    setTargetMargin(50);
    setCopiedSummary(false);
    setFeedbackError(null);
    setFeedbackSuccess(null);
  };

  const handleSaveDefaultLaborRate = async () => {
    if (savingDefault) return;
    setSavingDefault(true);
    setFeedbackError(null);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          defaultLaborRatePerHour: laborRatePerHour,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        profile?: {
          defaultLaborRatePerHour: number;
          defaultOverheadPercent: number;
        };
        error?: string;
      } | null;

      if (!res.ok || !data?.profile) {
        setFeedbackError(
          data?.error ?? "Gagal menyimpan tarif rakit default.",
        );
        return;
      }

      const nextRate = data.profile.defaultLaborRatePerHour;
      const nextOverhead = data.profile.defaultOverheadPercent;
      setSavedLaborRate(nextRate);
      setSavedOverhead(nextOverhead);
      setDefaultSavedToast(true);
      onStudioDefaultsUpdated?.({
        defaultLaborRatePerHour: nextRate,
        defaultOverheadPercent: nextOverhead,
      });
      router.refresh();
      window.setTimeout(() => setDefaultSavedToast(false), 2000);
    } catch {
      setFeedbackError("Koneksi terganggu. Silakan coba lagi.");
    } finally {
      setSavingDefault(false);
    }
  };

  const handleApplyToRecipe = async () => {
    if (!selectedRecipe || applyingRecipe) return;
    if (breakdown.suggestedPrice <= 0) {
      setFeedbackError(
        "Harga saran masih Rp0. Pastikan resep punya biaya bahan atau rakit.",
      );
      return;
    }

    setApplyingRecipe(true);
    setFeedbackError(null);
    setFeedbackSuccess(null);
    try {
      const res = await fetch(`/api/recipes/${selectedRecipe.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          defaultSellingPrice: breakdown.suggestedPrice,
          laborMinutes,
          overheadPercent,
          targetMarginPercent: targetMargin,
        }),
      });

      const data = (await res.json().catch(() => null)) as {
        recipe?: RecipeWithLiveCogsDTO;
        error?: string;
      } | null;

      if (!res.ok || !data?.recipe) {
        setFeedbackError(
          data?.error ?? "Gagal menerapkan harga ke resep buket.",
        );
        return;
      }

      onRecipeUpdated?.(data.recipe);
      setFeedbackSuccess(
        `Harga ${formatIDR(breakdown.suggestedPrice)} diterapkan ke "${selectedRecipe.name}"!`,
      );
      router.refresh();
    } catch {
      setFeedbackError("Koneksi terganggu. Silakan coba lagi.");
    } finally {
      setApplyingRecipe(false);
    }
  };

  const handleCopyQuickSummary = async () => {
    const activeCount = quickLines.filter((l) => parseQtyValue(l.qtyStr) > 0).length;
    const summaryText = [
      `Simulasi Harga Buket — Noura Bouquet`,
      `Harga Saran: ${formatIDR(breakdown.suggestedPrice)}`,
      `Total HPP Penuh: ${formatIDR(breakdown.totalHpp)}`,
      `Estimasi Untung: ${formatIDR(breakdown.suggestedProfit)} (Margin ${formatPercentOneDecimal(breakdown.actualMarginPercent)})`,
      `Komposisi: ${activeCount} jenis bahan${laborMinutes > 0 ? `, rakit ${laborMinutes} mnt` : ""}${overheadPercent > 0 ? `, overhead ${overheadPercent}%` : ""}`,
    ].join("\n");

    try {
      await navigator.clipboard.writeText(summaryText);
      setCopiedSummary(true);
      window.setTimeout(() => setCopiedSummary(false), 2000);
    } catch {
      setFeedbackError("Tidak dapat menyalin otomatis. Cek izin clipboard.");
    }
  };

  const showLaborDefaultBtn = laborRatePerHour !== savedLaborRate;
  const showUseStudioOverheadChip =
    mode === "recipe" &&
    selectedRecipe !== null &&
    overheadPercent === 0 &&
    savedOverhead > 0;

  return (
    <CenterModal
      open={isOpen}
      onClose={onClose}
      title="Kalkulator Harga & Margin"
      subtitle="Hitung HPP penuh, susut bahan, upah rakit, & harga jual"
    >
      {/* Sticky Result Summary Card (Top of Sheet) */}
      <div className="sticky -top-5 z-20 -mx-5 -mt-1 mb-4 border-b border-pale-pink/75 bg-card-white/95 px-5 pb-3 pt-1 backdrop-blur-sm">
        <div className="surface-velvet relative overflow-hidden rounded-2xl p-3.5 text-[var(--theme-on-primary)]">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[10.5px] font-medium text-[var(--theme-on-primary)]/80">
                Harga Saran (Dibulatkan Rp1.000)
              </p>
              <p className="mt-0.5 text-[26px] font-bold leading-none tracking-tight tabular-nums">
                {formatIDR(breakdown.suggestedPrice)}
              </p>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/16 px-2.5 py-1 text-[10.5px] font-semibold tabular-nums">
              <Sparkles className="h-3 w-3" strokeWidth={2} />
              Margin {formatPercentOneDecimal(breakdown.actualMarginPercent)}
            </span>
          </div>

          <div className="mt-2.5 grid grid-cols-2 gap-2 border-t border-white/18 pt-2.5">
            <div>
              <p className="text-[10px] text-[var(--theme-on-primary)]/75">
                Total HPP Penuh
              </p>
              <p className="mt-0.5 text-xs font-bold tabular-nums">
                {formatIDR(breakdown.totalHpp)}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[10px] text-[var(--theme-on-primary)]/75">
                Estimasi Untung Bersih
              </p>
              <p className="mt-0.5 text-xs font-bold tabular-nums">
                +{formatIDR(breakdown.suggestedProfit)}
              </p>
            </div>
          </div>
        </div>

        {/* Current Selling Price Comparison Strip (Recipe Mode when defaultSellingPrice > 0) */}
        {mode === "recipe" && breakdown.currentEvaluation && (
          <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-pale-pink/90 bg-blush-canvas/85 px-3 py-2">
            <div className="min-w-0">
              <p className="truncate text-[11px] font-semibold text-burgundy-dark tabular-nums">
                Harga Sekarang: {formatIDR(breakdown.currentEvaluation.sellingPrice)}
              </p>
              <p className="text-[10.5px] text-muted-plum tabular-nums">
                Untung{" "}
                <strong
                  className={
                    breakdown.currentEvaluation.profit < 0
                      ? "font-bold text-danger-text"
                      : "font-semibold text-burgundy-dark"
                  }
                >
                  {breakdown.currentEvaluation.profit >= 0 ? "+" : ""}
                  {formatIDR(breakdown.currentEvaluation.profit)}
                </strong>{" "}
                ({formatPercentOneDecimal(breakdown.currentEvaluation.marginPercent)})
              </p>
            </div>
            <span
              className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10.5px] font-bold ${
                HEALTH_META[breakdown.currentEvaluation.health].badgeClass
              }`}
            >
              {HEALTH_META[breakdown.currentEvaluation.health].label}
            </span>
          </div>
        )}
      </div>

      <div className="space-y-4">
        {/* 2 Clean Mode Tabs */}
        <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-pale-pink/85 bg-blush-canvas p-1">
          {(
            [
              { id: "recipe", label: "Hitung Resep", icon: BookOpen },
              { id: "quick", label: "Simulasi Cepat", icon: Calculator },
            ] as const
          ).map((tab) => {
            const active = mode === tab.id;
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSwitchMode(tab.id)}
                className={`relative flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-semibold transition-all ${
                  active
                    ? "bg-card-white text-burgundy-dark shadow-xs"
                    : "text-muted-plum"
                }`}
              >
                <Icon className="h-3.5 w-3.5" strokeWidth={2} />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Mode Body */}
        {mode === "recipe" ? (
          <section className="space-y-3">
            {recipes.length === 0 ? (
              <div className="rounded-2xl border border-pale-pink bg-blush-canvas/75 p-4 text-center">
                <p className="text-xs font-semibold text-burgundy-dark">
                  Belum ada resep buket tersimpan
                </p>
                <p className="mt-1 text-[11px] text-muted-plum">
                  Gunakan Simulasi Cepat untuk menghitung harga buket dadakan
                  dari stok bahan.
                </p>
                <button
                  type="button"
                  onClick={() => handleSwitchMode("quick")}
                  className="btn-burgundy mt-3 inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold"
                >
                  Buka Simulasi Cepat
                </button>
              </div>
            ) : (
              <>
                <div>
                  <label
                    htmlFor="calc-recipe-select"
                    className="mb-1 block text-xs font-semibold text-burgundy-dark"
                  >
                    Pilih Resep Buket
                  </label>
                  <select
                    id="calc-recipe-select"
                    value={selectedRecipe?.id ?? ""}
                    onChange={(e) => handleSelectRecipe(Number(e.target.value))}
                    className="h-11 w-full rounded-2xl border border-pale-pink bg-blush-canvas/80 px-3.5 text-xs font-semibold text-burgundy-dark outline-none focus:border-rose-gold focus:bg-card-white"
                  >
                    {recipes.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} · HPP {formatIDR(r.estimatedCogs)}
                        {r.defaultSellingPrice > 0
                          ? ` · Jual ${formatIDR(r.defaultSellingPrice)}`
                          : ""}
                      </option>
                    ))}
                  </select>
                </div>

                {selectedRecipe && (
                  <div className="rounded-2xl border border-pale-pink/85 bg-blush-canvas/65 p-3">
                    <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold text-burgundy-dark">
                      <span>Komposisi Resep ({selectedRecipe.items.length} bahan)</span>
                      <span className="tabular-nums text-burgundy">
                        {formatIDR(breakdown.materialTotalCost + recipeMiscCost)}
                      </span>
                    </div>
                    <ul className="space-y-1">
                      {breakdown.lines.map((line, idx) => (
                        <li
                          key={`${line.id ?? idx}`}
                          className="flex items-center justify-between gap-2 text-[11px] text-muted-plum"
                        >
                          <span className="truncate">
                            {line.qty}× {line.name}
                            {line.wastePercent > 0 && (
                              <span className="ml-1 rounded-full bg-amber-100 px-1.5 py-0.5 text-[9.5px] font-semibold text-amber-800">
                                +{line.wastePercent}% susut
                              </span>
                            )}
                          </span>
                          <span className="shrink-0 font-semibold text-burgundy-dark tabular-nums">
                            {formatIDR(line.effectiveCost)}
                          </span>
                        </li>
                      ))}
                      {recipeMiscCost > 0 && (
                        <li className="flex items-center justify-between gap-2 border-t border-pale-pink/60 pt-1 text-[11px] text-muted-plum">
                          <span className="truncate">
                            Biaya Pendukung Resep (Misc)
                          </span>
                          <span className="shrink-0 font-semibold text-burgundy-dark tabular-nums">
                            {formatIDR(recipeMiscCost)}
                          </span>
                        </li>
                      )}
                    </ul>

                    {/* Optional temporary extra cost simulation (does not mutate miscCost) */}
                    <div className="mt-2.5 border-t border-pale-pink/70 pt-2.5">
                      <label
                        htmlFor="calc-recipe-temp-extra"
                        className="mb-1 block text-[11px] font-semibold text-burgundy-dark"
                      >
                        Simulasi Ekstra Sementara (Rp · Opsional)
                      </label>
                      <input
                        id="calc-recipe-temp-extra"
                        type="text"
                        inputMode="numeric"
                        value={recipeTempExtraStr}
                        onChange={(e) =>
                          setRecipeTempExtraStr(
                            e.target.value.replace(/[^\d]/g, ""),
                          )
                        }
                        placeholder="0 (misal tambah boneka / topper sementara)"
                        className="h-9 w-full rounded-xl border border-pale-pink bg-card-white px-3 text-xs font-semibold text-burgundy-dark tabular-nums outline-none placeholder:font-normal placeholder:text-muted-plum/60 focus:border-rose-gold"
                      />
                    </div>
                  </div>
                )}
              </>
            )}
          </section>
        ) : (
          /* Simulasi Cepat Mode (Quick WhatsApp Quote) */
          <section className="space-y-3">
            {/* Compact Searchable Material Picker */}
            <div className="rounded-2xl border border-pale-pink/85 bg-blush-canvas/65 p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-burgundy-dark">
                  Bahan Buket ({quickLines.length})
                </span>
                <button
                  type="button"
                  onClick={() => setPickerOpen((prev) => !prev)}
                  className="inline-flex min-h-[30px] items-center gap-1 rounded-full border border-rose-gold/55 bg-card-white px-2.5 text-[11px] font-semibold text-burgundy"
                >
                  {pickerOpen ? (
                    <>
                      <X className="h-3 w-3" />
                      Tutup Daftar
                    </>
                  ) : (
                    <>
                      <Plus className="h-3 w-3" strokeWidth={2.3} />
                      Pilih Bahan
                    </>
                  )}
                </button>
              </div>

              {(pickerOpen || quickLines.length === 0) && (
                <div className="mb-2.5 space-y-2">
                  <div className="flex items-center rounded-xl border border-pale-pink bg-card-white px-2.5">
                    <Search className="h-3.5 w-3.5 shrink-0 text-rose-gold" />
                    <input
                      type="search"
                      value={materialSearch}
                      onChange={(e) => setMaterialSearch(e.target.value)}
                      placeholder="Cari bunga, kertas, pita..."
                      className="h-9 w-full bg-transparent px-2 text-xs text-burgundy-dark outline-none placeholder:text-muted-plum/60"
                    />
                    {materialSearch && (
                      <button
                        type="button"
                        onClick={() => setMaterialSearch("")}
                        aria-label="Hapus pencarian bahan"
                        className="p-1 text-muted-plum"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="max-h-36 space-y-1 overflow-y-auto pr-0.5">
                    {filteredMaterials.length === 0 ? (
                      <p className="py-2 text-center text-[11px] text-muted-plum">
                        Bahan tidak ditemukan.
                      </p>
                    ) : (
                      filteredMaterials.map((mat) => {
                        const alreadyAdded = addedMaterialIds.has(mat.id);
                        const unitShort = UNIT_SHORT[mat.unit] ?? mat.unit;
                        return (
                          <button
                            key={mat.id}
                            type="button"
                            onClick={() => handleAddQuickMaterial(mat)}
                            className={`flex min-h-[38px] w-full items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 text-left transition-colors ${
                              alreadyAdded
                                ? "border-burgundy/40 bg-pale-pink/40"
                                : "border-pale-pink/80 bg-card-white active:bg-pale-pink/30"
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-burgundy-dark">
                                {mat.name}
                              </p>
                              <p className="text-[10px] text-muted-plum tabular-nums">
                                {mat.unitPrice > 0
                                  ? `${formatIDR(mat.unitPrice)}/${unitShort}`
                                  : "Belum ada harga (bisa isi manual)"}
                                {mat.wastePercent > 0
                                  ? ` · Susut ${mat.wastePercent}%`
                                  : ""}
                              </p>
                            </div>
                            <span className="shrink-0 rounded-full bg-pale-pink/70 px-2 py-0.5 text-[10px] font-bold text-burgundy">
                              {alreadyAdded ? "+1 lagi" : "+ Pilih"}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              {/* Selected Quick Simulation Lines */}
              {quickLines.length > 0 && (
                <ul className="space-y-2">
                  {quickLines.map((line, index) => {
                    const computedLine = breakdown.lines[index];
                    const unitShort = UNIT_SHORT[line.unit] ?? line.unit;
                    const needsManualPrice = line.unitPrice <= 0;

                    return (
                      <li
                        key={line.materialId}
                        className="rounded-xl border border-pale-pink/90 bg-card-white p-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-semibold text-burgundy-dark">
                              {line.name}
                            </p>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px] text-muted-plum tabular-nums">
                              {!needsManualPrice && (
                                <span>
                                  {formatIDR(line.unitPrice)}/{unitShort}
                                </span>
                              )}
                              {line.wastePercent > 0 && (
                                <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[9.5px] font-semibold text-amber-800">
                                  Susut {line.wastePercent}%
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                handleStepQuickQty(line.materialId, -1)
                              }
                              aria-label={`Kurangi jumlah ${line.name}`}
                              className="flex h-7 w-7 items-center justify-center rounded-lg border border-pale-pink bg-blush-canvas text-burgundy-dark"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <input
                              type="text"
                              inputMode="decimal"
                              aria-label={`Jumlah ${line.name}`}
                              value={line.qtyStr}
                              onChange={(e) => {
                                const next = sanitizeDecimalTyping(
                                  e.target.value,
                                );
                                setQuickLines((prev) =>
                                  prev.map((l) =>
                                    l.materialId === line.materialId
                                      ? { ...l, qtyStr: next }
                                      : l,
                                  ),
                                );
                              }}
                              className="h-7 w-12 rounded-lg border border-pale-pink bg-blush-canvas/80 px-1 text-center text-xs font-bold text-burgundy-dark tabular-nums outline-none focus:border-rose-gold"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                handleStepQuickQty(line.materialId, 1)
                              }
                              aria-label={`Tambah jumlah ${line.name}`}
                              className="flex h-7 w-7 items-center justify-center rounded-lg border border-pale-pink bg-blush-canvas text-burgundy-dark"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleRemoveQuickLine(line.materialId)
                              }
                              aria-label={`Hapus ${line.name}`}
                              className="ml-0.5 flex h-7 w-7 items-center justify-center rounded-lg text-danger-text hover:bg-danger-bg"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Zero-cost / Out-of-stock inline manual unit price input */}
                        {needsManualPrice ? (
                          <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-amber-300/70 bg-amber-50/90 px-2.5 py-1.5">
                            <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-amber-800">
                              <AlertTriangle className="h-3 w-3 shrink-0" />
                              Isi estimasi harga
                            </span>
                            <div className="flex items-center gap-1">
                              <span className="text-[10.5px] font-medium text-amber-900">
                                Rp
                              </span>
                              <input
                                type="text"
                                inputMode="numeric"
                                aria-label={`Estimasi harga satuan ${line.name}`}
                                value={line.customUnitPriceStr}
                                onChange={(e) => {
                                  const nextDigits = e.target.value.replace(
                                    /[^\d]/g,
                                    "",
                                  );
                                  setQuickLines((prev) =>
                                    prev.map((l) =>
                                      l.materialId === line.materialId
                                        ? { ...l, customUnitPriceStr: nextDigits }
                                        : l,
                                    ),
                                  );
                                }}
                                placeholder="5000"
                                className="h-7 w-20 rounded-md border border-amber-300 bg-white px-2 text-right text-xs font-bold text-burgundy-dark tabular-nums outline-none focus:border-amber-500"
                              />
                              <span className="text-[10px] text-amber-800">
                                /{unitShort}
                              </span>
                            </div>
                          </div>
                        ) : (
                          <div className="mt-1.5 flex items-center justify-end text-[11px] font-bold text-burgundy tabular-nums">
                            {formatIDR(computedLine?.effectiveCost ?? 0)}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* Quick Mode Biaya Ekstra */}
            <div>
              <label
                htmlFor="calc-quick-extra"
                className="mb-1 block text-xs font-semibold text-burgundy-dark"
              >
                Biaya Ekstra (Rp · Boneka, Cokelat, Topper, Kartu)
              </label>
              <input
                id="calc-quick-extra"
                type="text"
                inputMode="numeric"
                value={quickExtraStr}
                onChange={(e) =>
                  setQuickExtraStr(e.target.value.replace(/[^\d]/g, ""))
                }
                placeholder="0"
                className="h-11 w-full rounded-2xl border border-pale-pink bg-blush-canvas/80 px-3.5 text-sm font-semibold text-burgundy-dark tabular-nums outline-none placeholder:font-normal placeholder:text-muted-plum/60 focus:border-rose-gold focus:bg-card-white"
              />
            </div>
          </section>
        )}

        {/* Shared Control 1: Target Margin Slider + 4 Quick Tier Cards */}
        <section className="space-y-2.5 border-t border-pale-pink/80 pt-3.5">
          <div className="flex items-center justify-between">
            <label
              htmlFor="calc-target-margin"
              className="text-xs font-bold text-burgundy-dark"
            >
              Target Margin Kotor
            </label>
            <span className="rounded-full bg-pale-pink/65 px-2.5 py-0.5 font-mono text-xs font-bold text-burgundy tabular-nums">
              {targetMargin}%
            </span>
          </div>

          <input
            id="calc-target-margin"
            type="range"
            min={5}
            max={85}
            step={1}
            value={targetMargin}
            onChange={(e) => setTargetMargin(Number(e.target.value))}
            className="h-2 w-full cursor-pointer accent-[var(--theme-primary)]"
          />

          <div className="grid grid-cols-2 gap-2">
            {breakdown.presetTiers.map((tier) => {
              const selected = targetMargin === tier.marginPercent;
              return (
                <m.button
                  key={tier.marginPercent}
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  transition={SPRING_TAP}
                  onClick={() => setTargetMargin(tier.marginPercent)}
                  className={`rounded-2xl border px-3 py-2 text-left transition-all ${
                    selected
                      ? "border-burgundy bg-pale-pink/45 ring-2 ring-burgundy/15"
                      : "border-pale-pink/90 bg-card-white hover:border-rose-gold/70"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-burgundy">
                      Margin {tier.marginPercent}%
                    </span>
                    {selected && (
                      <Check
                        className="h-3.5 w-3.5 text-burgundy"
                        strokeWidth={2.6}
                      />
                    )}
                  </div>
                  <p className="mt-0.5 text-xs font-bold text-burgundy-dark tabular-nums">
                    {formatIDR(tier.suggestedPrice)}
                  </p>
                  <p className="text-[10px] font-medium text-profit-text tabular-nums">
                    Untung +{formatIDR(tier.profit)}
                  </p>
                </m.button>
              );
            })}
          </div>
        </section>

        {/* Shared Control 2: Upah Rakit & Overhead */}
        <section className="space-y-3 rounded-2xl border border-pale-pink/85 bg-blush-canvas/65 p-3.5">
          <h3 className="text-xs font-bold text-burgundy-dark">
            Upah Rakit &amp; Overhead Studio
          </h3>

          {/* Durasi Rakit (menit) */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor="calc-labor-min"
                className="text-[11px] font-semibold text-burgundy-dark"
              >
                Durasi Rakit (menit)
              </label>
              <span className="text-[11px] font-semibold text-burgundy tabular-nums">
                {formatIDR(breakdown.laborCost)}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="flex flex-1 items-center gap-1">
                {LABOR_MINUTE_CHIPS.map((mins) => {
                  const active = laborMinutes === mins;
                  return (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setLaborMinutesStr(String(mins))}
                      className={`min-h-[34px] flex-1 rounded-xl border text-[11px] font-semibold tabular-nums transition-colors ${
                        active
                          ? "border-burgundy bg-pale-pink/60 text-burgundy"
                          : "border-pale-pink bg-card-white text-muted-plum"
                      }`}
                    >
                      {mins}m
                    </button>
                  );
                })}
              </div>
              <input
                id="calc-labor-min"
                type="text"
                inputMode="numeric"
                value={laborMinutesStr}
                onChange={(e) => {
                  const digits = e.target.value.replace(/[^\d]/g, "");
                  setLaborMinutesStr(digits.slice(0, 3));
                }}
                placeholder="30"
                className="h-[34px] w-16 rounded-xl border border-pale-pink bg-card-white px-2 text-center text-xs font-bold text-burgundy-dark tabular-nums outline-none focus:border-rose-gold"
              />
            </div>
          </div>

          {/* Tarif Rakit / Jam (Rp) */}
          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label
                htmlFor="calc-labor-rate"
                className="text-[11px] font-semibold text-burgundy-dark"
              >
                Tarif Rakit / Jam (Rp)
              </label>
              {defaultSavedToast ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-profit-bg px-2 py-0.5 text-[10px] font-semibold text-profit-text">
                  <Check className="h-3 w-3" />
                  Default tersimpan
                </span>
              ) : showLaborDefaultBtn ? (
                <button
                  type="button"
                  disabled={savingDefault}
                  onClick={() => void handleSaveDefaultLaborRate()}
                  className="inline-flex items-center gap-1 rounded-full border border-rose-gold/55 bg-card-white px-2.5 py-0.5 text-[10px] font-semibold text-burgundy disabled:opacity-50"
                >
                  {savingDefault ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Save className="h-3 w-3" />
                  )}
                  Simpan default
                </button>
              ) : null}
            </div>
            <input
              id="calc-labor-rate"
              type="text"
              inputMode="numeric"
              value={laborRateStr}
              onChange={(e) =>
                setLaborRateStr(e.target.value.replace(/[^\d]/g, ""))
              }
              placeholder="20000"
              className="h-10 w-full rounded-xl border border-pale-pink bg-card-white px-3 text-xs font-semibold text-burgundy-dark tabular-nums outline-none focus:border-rose-gold"
            />
          </div>

          {/* Overhead (%) */}
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label
                htmlFor="calc-overhead-pct"
                className="text-[11px] font-semibold text-burgundy-dark"
              >
                Overhead (%) · Listrik, sewa, kemasan
              </label>
              <span className="text-[11px] font-semibold text-burgundy tabular-nums">
                {formatIDR(breakdown.overheadCost)}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="flex flex-1 items-center gap-1">
                {OVERHEAD_CHIPS.map((pct) => {
                  const active = overheadPercent === pct;
                  return (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => setOverheadStr(String(pct))}
                      className={`min-h-[34px] flex-1 rounded-xl border text-[11px] font-semibold tabular-nums transition-colors ${
                        active
                          ? "border-burgundy bg-pale-pink/60 text-burgundy"
                          : "border-pale-pink bg-card-white text-muted-plum"
                      }`}
                    >
                      {pct}%
                    </button>
                  );
                })}
              </div>
              <input
                id="calc-overhead-pct"
                type="text"
                inputMode="numeric"
                value={overheadStr}
                onChange={(e) => {
                  const digits = e.target.value.replace(/[^\d]/g, "");
                  setOverheadStr(digits.slice(0, 3));
                }}
                placeholder="5"
                className="h-[34px] w-16 rounded-xl border border-pale-pink bg-card-white px-2 text-center text-xs font-bold text-burgundy-dark tabular-nums outline-none focus:border-rose-gold"
              />
            </div>

            {showUseStudioOverheadChip && (
              <button
                type="button"
                onClick={() => setOverheadStr(String(savedOverhead))}
                className="mt-2 inline-flex items-center gap-1 rounded-full border border-rose-gold/50 bg-card-white px-2.5 py-1 text-[10.5px] font-semibold text-burgundy"
              >
                <Sparkles className="h-3 w-3" />
                Pakai default studio ({savedOverhead}%)
              </button>
            )}
          </div>
        </section>

        {/* Collapsible Rincian HPP */}
        <div className="overflow-hidden rounded-2xl border border-pale-pink/90 bg-card-white">
          <button
            type="button"
            onClick={() => setDetailsOpen((prev) => !prev)}
            aria-expanded={detailsOpen}
            className="flex min-h-[42px] w-full items-center justify-between gap-2 px-3.5 py-2 text-left text-xs font-semibold text-burgundy-dark"
          >
            <span>Rincian HPP Penuh</span>
            <span className="inline-flex items-center gap-1.5 text-burgundy tabular-nums">
              {formatIDR(breakdown.totalHpp)}
              <ChevronDown
                className={`h-4 w-4 transition-transform duration-200 ${
                  detailsOpen ? "rotate-180" : ""
                }`}
              />
            </span>
          </button>

          {detailsOpen && (
            <dl className="space-y-1.5 border-t border-pale-pink/70 bg-blush-canvas/50 px-3.5 py-3 text-xs">
              <div className="flex items-center justify-between">
                <dt className="text-muted-plum">Bahan Dasar</dt>
                <dd className="font-semibold text-burgundy-dark tabular-nums">
                  {formatIDR(breakdown.materialBaseCost)}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-muted-plum">Cadangan Susut (Waste)</dt>
                <dd className="font-semibold text-burgundy-dark tabular-nums">
                  {formatIDR(breakdown.materialWasteCost)}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-muted-plum">Biaya Ekstra / Misc</dt>
                <dd className="font-semibold text-burgundy-dark tabular-nums">
                  {formatIDR(breakdown.extraCost)}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-muted-plum">
                  Upah Rakit ({breakdown.laborMinutes} mnt)
                </dt>
                <dd className="font-semibold text-burgundy-dark tabular-nums">
                  {formatIDR(breakdown.laborCost)}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-muted-plum">
                  Overhead ({breakdown.overheadPercent}%)
                </dt>
                <dd className="font-semibold text-burgundy-dark tabular-nums">
                  {formatIDR(breakdown.overheadCost)}
                </dd>
              </div>
              <div className="flex items-center justify-between border-t border-pale-pink pt-2 font-bold text-burgundy-dark">
                <dt>Total HPP Penuh</dt>
                <dd className="tabular-nums">{formatIDR(breakdown.totalHpp)}</dd>
              </div>
            </dl>
          )}
        </div>

        {/* Feedback Banners */}
        {feedbackError && (
          <p className="rounded-2xl bg-danger-bg px-3.5 py-2.5 text-xs font-medium text-danger-text">
            {feedbackError}
          </p>
        )}
        {feedbackSuccess && (
          <p className="flex items-center gap-1.5 rounded-2xl bg-profit-bg px-3.5 py-2.5 text-xs font-semibold text-profit-text">
            <Check className="h-4 w-4 shrink-0" strokeWidth={2.4} />
            {feedbackSuccess}
          </p>
        )}

        {/* Footer Actions */}
        <div className="space-y-2 border-t border-pale-pink/80 pt-3">
          {mode === "recipe" ? (
            <m.button
              type="button"
              whileTap={{ scale: 0.97 }}
              transition={SPRING_TAP}
              disabled={
                !selectedRecipe ||
                applyingRecipe ||
                breakdown.suggestedPrice <= 0
              }
              onClick={() => void handleApplyToRecipe()}
              className="btn-burgundy flex h-12 w-full items-center justify-center gap-2 rounded-2xl px-4 text-sm font-semibold tabular-nums disabled:opacity-55"
            >
              {applyingRecipe ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Check className="h-4 w-4" strokeWidth={2.3} />
              )}
              {applyingRecipe
                ? "Menyimpan ke Resep..."
                : `Terapkan ${formatIDR(breakdown.suggestedPrice)} ke Resep`}
            </m.button>
          ) : (
            <>
              <m.button
                type="button"
                whileTap={{ scale: 0.97 }}
                transition={SPRING_TAP}
                disabled={breakdown.suggestedPrice <= 0}
                onClick={() => void handleCopyQuickSummary()}
                className="btn-burgundy flex h-12 w-full items-center justify-center gap-2 rounded-2xl px-4 text-sm font-semibold disabled:opacity-55"
              >
                {copiedSummary ? (
                  <Check className="h-4 w-4" strokeWidth={2.4} />
                ) : (
                  <Copy className="h-4 w-4" strokeWidth={2} />
                )}
                {copiedSummary ? "Tersalin!" : "Salin Ringkasan Harga"}
              </m.button>

              <m.button
                type="button"
                whileTap={{ scale: 0.97 }}
                transition={SPRING_TAP}
                onClick={handleResetQuickSim}
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-2xl border border-pale-pink bg-blush-canvas/80 px-3 text-xs font-semibold text-muted-plum transition-colors active:bg-pale-pink/40"
              >
                <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.9} />
                Reset Simulasi
              </m.button>
            </>
          )}
        </div>
      </div>
    </CenterModal>
  );
}
