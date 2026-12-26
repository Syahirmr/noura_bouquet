export const STUDIO_THEME_ROW_ID = 1;

export const GRADIENT_DIRECTIONS = ["135deg", "180deg", "90deg", "solid"] as const;
export type GradientDirection = (typeof GRADIENT_DIRECTIONS)[number];

export const BODY_AMBIANCES = ["veiled-photo", "soft-tint", "clean"] as const;
export type BodyAmbiance = (typeof BODY_AMBIANCES)[number];

export const WALLPAPER_MIMES = ["image/webp", "image/jpeg"] as const;
export type WallpaperMime = (typeof WALLPAPER_MIMES)[number];

export type ThemeConfig = {
  presetKey: string;
  primaryColor: string;
  secondaryColor: string;
  gradientDirection: GradientDirection;
  heroOverlayOpacity: number;
  heroBlurPx: number;
  bodyAmbiance: BodyAmbiance;
  wallpaperPosX: number;
  wallpaperPosY: number;
  backdropOpacity: number;
};

export type ThemeMetadata = ThemeConfig & {
  hasWallpaper: boolean;
  wallpaperMime: WallpaperMime | null;
  wallpaperVersion: number;
  wallpaperUrl: string | null;
  updatedAt: string | null;
};

export type ThemePreset = {
  key: string;
  label: string;
  primaryColor: string;
  secondaryColor: string;
  gradientDirection: GradientDirection;
};

export const DEFAULT_THEME: ThemeConfig = {
  presetKey: "noura-rose",
  primaryColor: "#6B1D2E",
  secondaryColor: "#9E334B",
  gradientDirection: "135deg",
  heroOverlayOpacity: 42,
  heroBlurPx: 0,
  bodyAmbiance: "veiled-photo",
  wallpaperPosX: 50,
  wallpaperPosY: 50,
  backdropOpacity: 74,
};

export const THEME_PRESETS: ThemePreset[] = [
  {
    key: "noura-rose",
    label: "Noura Rose",
    primaryColor: "#6B1D2E",
    secondaryColor: "#9E334B",
    gradientDirection: "135deg",
  },
  {
    key: "matcha-sage",
    label: "Matcha Sage",
    primaryColor: "#2F5241",
    secondaryColor: "#5E8B73",
    gradientDirection: "135deg",
  },
  {
    key: "peony-blush",
    label: "Peony Blush",
    primaryColor: "#A44A68",
    secondaryColor: "#D9849E",
    gradientDirection: "135deg",
  },
  {
    key: "lavender-dusk",
    label: "Lavender Dusk",
    primaryColor: "#4A3563",
    secondaryColor: "#8367A8",
    gradientDirection: "135deg",
  },
  {
    key: "terracotta-warm",
    label: "Terracotta Warm",
    primaryColor: "#8F3D2E",
    secondaryColor: "#C97053",
    gradientDirection: "135deg",
  },
  {
    key: "ocean-mist",
    label: "Ocean Mist",
    primaryColor: "#234663",
    secondaryColor: "#4E7FA3",
    gradientDirection: "135deg",
  },
  {
    key: "midnight-velvet",
    label: "Midnight Velvet",
    primaryColor: "#1E1621",
    secondaryColor: "#3D2840",
    gradientDirection: "135deg",
  },
];

const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

export function isValidHex(hex: string): boolean {
  return HEX_COLOR_REGEX.test(hex);
}

export function normalizeHex(hex: string | undefined, fallback: string): string {
  if (!hex) return fallback;
  const trimmed = hex.trim();
  return isValidHex(trimmed) ? trimmed.toUpperCase() : fallback;
}

export function isValidGradientDirection(dir: string): dir is GradientDirection {
  return (GRADIENT_DIRECTIONS as readonly string[]).includes(dir);
}

export function isValidBodyAmbiance(mode: string): mode is BodyAmbiance {
  return (BODY_AMBIANCES as readonly string[]).includes(mode);
}

export function clampHeroOverlayOpacity(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_THEME.heroOverlayOpacity;
  return Math.min(80, Math.max(20, Math.round(value)));
}

export function clampHeroBlurPx(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_THEME.heroBlurPx;
  return Math.min(12, Math.max(0, Math.round(value)));
}

export function clampWallpaperPos(value: number): number {
  if (!Number.isFinite(value)) return 50;
  return Math.min(100, Math.max(0, Math.round(value)));
}

export function clampBackdropOpacity(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_THEME.backdropOpacity;
  return Math.min(92, Math.max(50, Math.round(value)));
}

export function findThemePreset(key: string): ThemePreset | undefined {
  return THEME_PRESETS.find((preset) => preset.key === key);
}

export function sanitizeThemeConfig(input: Partial<ThemeConfig>): ThemeConfig {
  const rawPreset = typeof input.presetKey === "string" ? input.presetKey.trim() : "";
  const presetKey =
    rawPreset.length > 0 && rawPreset.length <= 40 && /^[a-z0-9-]+$/.test(rawPreset)
      ? rawPreset
      : DEFAULT_THEME.presetKey;

  const primaryColor = normalizeHex(input.primaryColor, DEFAULT_THEME.primaryColor);
  const secondaryColor = normalizeHex(
    input.secondaryColor,
    DEFAULT_THEME.secondaryColor,
  );
  const gradientDirection =
    typeof input.gradientDirection === "string" &&
    isValidGradientDirection(input.gradientDirection)
      ? input.gradientDirection
      : DEFAULT_THEME.gradientDirection;
  const bodyAmbiance =
    typeof input.bodyAmbiance === "string" && isValidBodyAmbiance(input.bodyAmbiance)
      ? input.bodyAmbiance
      : DEFAULT_THEME.bodyAmbiance;

  return {
    presetKey,
    primaryColor,
    secondaryColor,
    gradientDirection,
    heroOverlayOpacity:
      input.heroOverlayOpacity !== undefined
        ? clampHeroOverlayOpacity(input.heroOverlayOpacity)
        : DEFAULT_THEME.heroOverlayOpacity,
    heroBlurPx:
      input.heroBlurPx !== undefined
        ? clampHeroBlurPx(input.heroBlurPx)
        : DEFAULT_THEME.heroBlurPx,
    bodyAmbiance,
    wallpaperPosX:
      input.wallpaperPosX !== undefined
        ? clampWallpaperPos(input.wallpaperPosX)
        : DEFAULT_THEME.wallpaperPosX,
    wallpaperPosY:
      input.wallpaperPosY !== undefined
        ? clampWallpaperPos(input.wallpaperPosY)
        : DEFAULT_THEME.wallpaperPosY,
    backdropOpacity:
      input.backdropOpacity !== undefined
        ? clampBackdropOpacity(input.backdropOpacity)
        : DEFAULT_THEME.backdropOpacity,
  };
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const safe = normalizeHex(hex, DEFAULT_THEME.primaryColor);
  return {
    r: parseInt(safe.slice(1, 3), 16),
    g: parseInt(safe.slice(3, 5), 16),
    b: parseInt(safe.slice(5, 7), 16),
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.min(255, Math.max(0, Math.round(n)));
  return `#${clamp(r).toString(16).padStart(2, "0")}${clamp(g)
    .toString(16)
    .padStart(2, "0")}${clamp(b).toString(16).padStart(2, "0")}`.toUpperCase();
}

export function hexToRgbTriplet(hex: string): string {
  const { r, g, b } = hexToRgb(hex);
  return `${r}, ${g}, ${b}`;
}

export function mixHexColors(hexA: string, hexB: string, weightB: number): string {
  const w = Math.min(1, Math.max(0, weightB));
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  return rgbToHex(
    a.r + (b.r - a.r) * w,
    a.g + (b.g - a.g) * w,
    a.b + (b.b - a.b) * w,
  );
}

function srgbChannelToLinear(channel: number): number {
  const normalized = channel / 255;
  return normalized <= 0.03928
    ? normalized / 12.92
    : Math.pow((normalized + 0.055) / 1.055, 2.4);
}

export function getRelativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const rLin = srgbChannelToLinear(r);
  const gLin = srgbChannelToLinear(g);
  const bLin = srgbChannelToLinear(b);
  return 0.2126 * rLin + 0.7152 * gLin + 0.0722 * bLin;
}

function getContrastRatio(lumA: number, lumB: number): number {
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

export function getContrastTextColor(hex: string): "#FFFFFF" | "#1F1518" {
  const bgLum = getRelativeLuminance(hex);
  const whiteContrast = getContrastRatio(bgLum, 1.0);
  const darkLum = getRelativeLuminance("#1F1518");
  const darkContrast = getContrastRatio(bgLum, darkLum);
  return whiteContrast >= darkContrast ? "#FFFFFF" : "#1F1518";
}

/**
 * Computes a WCAG-readable accent ink color for white cards.
 * Preserves all 7 curated presets identically (luminance <= 0.28) while
 * automatically darkening very bright custom colors so text on white cards stays sharp.
 */
export function getReadableWhiteCardInk(hex: string): string {
  const safe = normalizeHex(hex, DEFAULT_THEME.primaryColor);
  if (getRelativeLuminance(safe) <= 0.28) {
    return safe;
  }

  for (let weight = 0.2; weight <= 0.85; weight += 0.1) {
    const candidate = mixHexColors(safe, "#1F1518", weight);
    if (getContrastRatio(getRelativeLuminance(candidate), 1.0) >= 4.6) {
      return candidate;
    }
  }
  return mixHexColors(safe, "#1F1518", 0.78);
}

export function buildThemeCssVars(config: ThemeConfig): Record<string, string> {
  const safe = sanitizeThemeConfig(config);
  const primaryRgb = hexToRgbTriplet(safe.primaryColor);
  const secondaryRgb = hexToRgbTriplet(safe.secondaryColor);
  const readableInk = getReadableWhiteCardInk(safe.primaryColor);

  const contrastBasis =
    safe.gradientDirection === "solid"
      ? safe.primaryColor
      : mixHexColors(safe.primaryColor, safe.secondaryColor, 0.5);

  const onPrimary = getContrastTextColor(contrastBasis);
  const gradient =
    safe.gradientDirection === "solid"
      ? safe.primaryColor
      : `linear-gradient(${safe.gradientDirection}, ${safe.primaryColor} 0%, ${safe.secondaryColor} 100%)`;

  return {
    "--theme-primary": safe.primaryColor,
    "--theme-secondary": safe.secondaryColor,
    "--theme-primary-rgb": primaryRgb,
    "--theme-secondary-rgb": secondaryRgb,
    "--theme-ink": readableInk,
    "--theme-on-primary": onPrimary,
    "--theme-gradient": gradient,
    "--theme-soft-bg": `rgba(${primaryRgb}, 0.08)`,
    "--theme-border": `rgba(${primaryRgb}, 0.18)`,
    "--theme-hero-dim": (safe.heroOverlayOpacity / 100).toFixed(2),
    "--theme-hero-blur": `${safe.heroBlurPx}px`,
    "--theme-bg-pos-x": `${safe.wallpaperPosX}%`,
    "--theme-bg-pos-y": `${safe.wallpaperPosY}%`,
    "--theme-backdrop-veil": (safe.backdropOpacity / 100).toFixed(2),
  };
}

export type ThemeMetadataRow = {
  presetKey: string;
  primaryColor: string;
  secondaryColor: string;
  gradientDirection: string;
  heroOverlayOpacity: number;
  heroBlurPx: number;
  bodyAmbiance: string;
  wallpaperPosX?: number;
  wallpaperPosY?: number;
  backdropOpacity?: number;
  wallpaperMime: WallpaperMime | null;
  wallpaperVersion: number;
  updatedAt: Date | null;
};

export function toThemeMetadata(row: ThemeMetadataRow | null): ThemeMetadata {
  if (!row) {
    return {
      ...DEFAULT_THEME,
      hasWallpaper: false,
      wallpaperMime: null,
      wallpaperVersion: 0,
      wallpaperUrl: null,
      updatedAt: null,
    };
  }

  const safeConfig = sanitizeThemeConfig({
    presetKey: row.presetKey,
    primaryColor: row.primaryColor,
    secondaryColor: row.secondaryColor,
    gradientDirection: row.gradientDirection as GradientDirection,
    heroOverlayOpacity: row.heroOverlayOpacity,
    heroBlurPx: row.heroBlurPx,
    bodyAmbiance: row.bodyAmbiance as BodyAmbiance,
    wallpaperPosX: row.wallpaperPosX,
    wallpaperPosY: row.wallpaperPosY,
    backdropOpacity: row.backdropOpacity,
  });

  const safeMime: WallpaperMime | null =
    row.wallpaperMime === "image/webp" || row.wallpaperMime === "image/jpeg"
      ? row.wallpaperMime
      : null;
  const safeVersion =
    Number.isFinite(row.wallpaperVersion) && row.wallpaperVersion > 0
      ? Math.floor(row.wallpaperVersion)
      : 0;
  const hasWallpaper = Boolean(safeVersion > 0 && safeMime);

  return {
    ...safeConfig,
    hasWallpaper,
    wallpaperMime: hasWallpaper ? safeMime : null,
    wallpaperVersion: safeVersion,
    wallpaperUrl: hasWallpaper
      ? `/api/theme/wallpaper?v=${safeVersion}`
      : null,
    updatedAt: row.updatedAt ? row.updatedAt.toISOString() : null,
  };
}
