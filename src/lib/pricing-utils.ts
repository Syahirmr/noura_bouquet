export const DEFAULT_LABOR_RATE_PER_HOUR = 20_000;
export const DEFAULT_OVERHEAD_PERCENT = 5;
export const DEFAULT_TARGET_MARGIN_PERCENT = 50;
export const PRICING_MARGIN_TIERS = [30, 40, 50, 60] as const;

export type MarginHealthStatus = "loss" | "thin" | "healthy" | "strong";

export type PricingLineInput = {
  id?: string | number;
  name?: string;
  qty: number;
  unitCost: number;
  wastePercent?: number;
};

export type PricingLineBreakdown = {
  id?: string | number;
  name?: string;
  qty: number;
  unitCost: number;
  wastePercent: number;
  baseCost: number;
  wasteCost: number;
  effectiveCost: number;
};

export type PricingInput = {
  lines: PricingLineInput[];
  extraCost?: number;
  laborMinutes?: number;
  laborRatePerHour?: number;
  overheadPercent?: number;
  targetMarginPercent?: number;
  currentSellingPrice?: number | null;
};

export type MarginPresetComparison = {
  marginPercent: number;
  suggestedPrice: number;
  profit: number;
  actualMarginPercent: number;
  multiplierLabel: string;
  totalTakeHome: number;
};

export type CurrentPriceEvaluation = {
  sellingPrice: number;
  profit: number;
  marginPercent: number;
  health: MarginHealthStatus;
};

export type CustomPriceEvaluationInput = {
  totalHpp: number;
  laborCost: number;
  materialCost: number;
  overheadCost: number;
  extraCost?: number;
  sellingPrice: number;
};

export type CustomPriceEvaluation = {
  sellingPrice: number;
  businessProfit: number;
  totalTakeHome: number;
  actualMarginPercent: number;
  markupMultiple: number;
  multiplierLabel: string;
  health: MarginHealthStatus;
};

export type PricingBreakdown = {
  lines: PricingLineBreakdown[];
  materialBaseCost: number;
  materialWasteCost: number;
  materialTotalCost: number;
  extraCost: number;
  laborMinutes: number;
  laborRatePerHour: number;
  laborCost: number;
  overheadPercent: number;
  overheadBase: number;
  overheadCost: number;
  totalHpp: number;
  targetMarginPercent: number;
  suggestedPrice: number;
  suggestedProfit: number;
  totalTakeHome: number;
  markupMultiple: number;
  actualMarginPercent: number;
  presetTiers: MarginPresetComparison[];
  currentEvaluation: CurrentPriceEvaluation | null;
};

export function clampWastePercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(50, Math.max(0, Math.round(value)));
}

export function clampLaborMinutes(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(600, Math.max(0, Math.round(value)));
}

export function clampLaborRate(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_LABOR_RATE_PER_HOUR;
  return Math.min(500_000, Math.max(0, Math.round(value)));
}

export function clampOverheadPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, Math.round(value)));
}

export function clampTargetMarginPercent(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_TARGET_MARGIN_PERCENT;
  return Math.min(85, Math.max(5, Math.round(value)));
}

export function clampExtraCost(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100_000_000, Math.max(0, Math.round(value)));
}

export function roundUpToThousand(amount: number): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  return Math.ceil(amount / 1000) * 1000;
}

export function formatMultiplierLabel(multiple: number): string {
  if (!Number.isFinite(multiple) || multiple <= 0) return "0×";
  const rounded = Math.round(multiple * 10) / 10;
  const formatted = Number.isInteger(rounded)
    ? String(rounded)
    : rounded.toFixed(1).replace(".", ",");
  return `${formatted}×`;
}

/**
 * True Gross Margin formula: Price = HPP / (1 - margin), rounded up to nearest Rp1.000.
 */
export function calculateSuggestedPrice(
  totalHpp: number,
  targetMarginPercent: number,
): number {
  if (!Number.isFinite(totalHpp) || totalHpp <= 0) return 0;
  const clampedMargin = clampTargetMarginPercent(targetMarginPercent);
  return roundUpToThousand(totalHpp / (1 - clampedMargin / 100));
}

export function evaluateMarginHealth(
  marginPercent: number,
  profit?: number,
): MarginHealthStatus {
  if ((profit !== undefined && profit < 0) || marginPercent < 0) {
    return "loss";
  }
  if (marginPercent < 25) return "thin";
  if (marginPercent < 50) return "healthy";
  return "strong";
}

/**
 * Reverse calculator ("Cek Harga Jual Sendiri") showing business profit,
 * solo-florist take-home (business profit + assembly labor), real margin, and HPP multiple.
 */
export function evaluateCustomSellingPrice(
  input: CustomPriceEvaluationInput,
): CustomPriceEvaluation {
  const sellingPrice = Number.isFinite(input.sellingPrice)
    ? Math.max(0, Math.round(input.sellingPrice))
    : 0;
  const safeHpp = Number.isFinite(input.totalHpp)
    ? Math.max(0, Math.round(input.totalHpp))
    : 0;
  const safeLabor = Number.isFinite(input.laborCost)
    ? Math.max(0, Math.round(input.laborCost))
    : 0;

  const businessProfit = sellingPrice - safeHpp;
  const totalTakeHome = businessProfit + safeLabor;
  const actualMarginPercent =
    sellingPrice > 0 ? (businessProfit / sellingPrice) * 100 : 0;
  const markupMultiple = safeHpp > 0 ? sellingPrice / safeHpp : 0;

  return {
    sellingPrice,
    businessProfit,
    totalTakeHome,
    actualMarginPercent,
    markupMultiple,
    multiplierLabel: formatMultiplierLabel(markupMultiple),
    health: evaluateMarginHealth(actualMarginPercent, businessProfit),
  };
}

export function calculateBouquetPricing(input: PricingInput): PricingBreakdown {
  let rawMaterialBase = 0;
  let rawMaterialWaste = 0;

  const lines: PricingLineBreakdown[] = input.lines.map((line) => {
    const qty = Number.isFinite(line.qty) ? Math.max(0, line.qty) : 0;
    const unitCost = Number.isFinite(line.unitCost)
      ? Math.max(0, line.unitCost)
      : 0;
    const wastePercent = clampWastePercent(line.wastePercent ?? 0);

    const baseCost = qty * unitCost;
    const wasteCost = baseCost * (wastePercent / 100);
    const effectiveCost = baseCost + wasteCost;

    rawMaterialBase += baseCost;
    rawMaterialWaste += wasteCost;

    return {
      id: line.id,
      name: line.name,
      qty,
      unitCost,
      wastePercent,
      baseCost: Math.round(baseCost),
      wasteCost: Math.round(wasteCost),
      effectiveCost: Math.round(effectiveCost),
    };
  });

  const materialBaseCost = Math.round(rawMaterialBase);
  const materialWasteCost = Math.round(rawMaterialWaste);
  const materialTotalCost = Math.round(rawMaterialBase + rawMaterialWaste);

  const extraCost = clampExtraCost(input.extraCost ?? 0);
  const laborMinutes = clampLaborMinutes(input.laborMinutes ?? 0);
  const laborRatePerHour = clampLaborRate(
    input.laborRatePerHour ?? DEFAULT_LABOR_RATE_PER_HOUR,
  );
  const laborCost = Math.round((laborMinutes / 60) * laborRatePerHour);

  const overheadPercent = clampOverheadPercent(input.overheadPercent ?? 0);
  const overheadBase = materialTotalCost + extraCost + laborCost;
  const overheadCost = Math.round(overheadBase * (overheadPercent / 100));

  const totalHpp = Math.round(
    materialTotalCost + extraCost + laborCost + overheadCost,
  );

  const targetMarginPercent = clampTargetMarginPercent(
    input.targetMarginPercent ?? DEFAULT_TARGET_MARGIN_PERCENT,
  );
  const suggestedPrice = calculateSuggestedPrice(totalHpp, targetMarginPercent);
  const suggestedProfit = Math.max(0, suggestedPrice - totalHpp);
  const totalTakeHome = suggestedProfit + laborCost;
  const markupMultiple = totalHpp > 0 ? suggestedPrice / totalHpp : 0;
  const actualMarginPercent =
    suggestedPrice > 0
      ? ((suggestedPrice - totalHpp) / suggestedPrice) * 100
      : 0;

  const presetTiers: MarginPresetComparison[] = PRICING_MARGIN_TIERS.map(
    (marginPercent) => {
      const tierPrice = calculateSuggestedPrice(totalHpp, marginPercent);
      const tierProfit = Math.max(0, tierPrice - totalHpp);
      const tierActualMargin =
        tierPrice > 0 ? ((tierPrice - totalHpp) / tierPrice) * 100 : 0;
      const tierMultiple = totalHpp > 0 ? tierPrice / totalHpp : 0;
      return {
        marginPercent,
        suggestedPrice: tierPrice,
        profit: tierProfit,
        actualMarginPercent: tierActualMargin,
        multiplierLabel: formatMultiplierLabel(tierMultiple),
        totalTakeHome: tierProfit + laborCost,
      };
    },
  );

  let currentEvaluation: CurrentPriceEvaluation | null = null;
  if (
    input.currentSellingPrice !== undefined &&
    input.currentSellingPrice !== null &&
    Number.isFinite(input.currentSellingPrice)
  ) {
    const sellingPrice = Math.max(0, Math.round(input.currentSellingPrice));
    const profit = sellingPrice - totalHpp;
    const marginPercent =
      sellingPrice > 0 ? (profit / sellingPrice) * 100 : 0;
    currentEvaluation = {
      sellingPrice,
      profit,
      marginPercent,
      health: evaluateMarginHealth(marginPercent, profit),
    };
  }

  return {
    lines,
    materialBaseCost,
    materialWasteCost,
    materialTotalCost,
    extraCost,
    laborMinutes,
    laborRatePerHour,
    laborCost,
    overheadPercent,
    overheadBase,
    overheadCost,
    totalHpp,
    targetMarginPercent,
    suggestedPrice,
    suggestedProfit,
    totalTakeHome,
    markupMultiple,
    actualMarginPercent,
    presetTiers,
    currentEvaluation,
  };
}
