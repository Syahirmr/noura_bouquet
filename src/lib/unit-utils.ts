// Client-safe unit awareness helpers (ZERO DB/server imports).

const FRACTIONAL_UNITS = new Set([
  "lembar",
  "lbr",
  "sheet",
  "m",
  "meter",
  "cm",
  "roll",
  "gulung",
  "kg",
  "gr",
  "gram",
  "g",
  "ml",
  "liter",
  "l",
  "pack",
  "pak",
  "yard",
]);

export type QuickQtyPreset = {
  label: string;
  value: number;
};

export function isFractionalUnit(unit?: string | null): boolean {
  if (!unit) return false;
  const normalized = unit.trim().toLowerCase();
  return FRACTIONAL_UNITS.has(normalized);
}

export function getQuickQtyPresets(unit?: string | null): QuickQtyPreset[] {
  if (isFractionalUnit(unit)) {
    return [
      { label: "¼", value: 0.25 },
      { label: "½", value: 0.5 },
      { label: "¾", value: 0.75 },
      { label: "1", value: 1 },
    ];
  }
  return [
    { label: "1", value: 1 },
    { label: "2", value: 2 },
    { label: "3", value: 3 },
  ];
}

export function getQtyStep(unit?: string | null): number {
  return isFractionalUnit(unit) ? 0.25 : 1;
}
