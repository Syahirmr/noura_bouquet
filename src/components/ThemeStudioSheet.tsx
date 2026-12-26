"use client";

import { m } from "framer-motion";
import {
  AlertCircle,
  Check,
  ImagePlus,
  Loader2,
  Move,
  RotateCcw,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  compressWallpaperImage,
  type CompressedWallpaperResult,
} from "@/lib/image-compress";
import {
  buildThemeCssVars,
  clampWallpaperPos,
  getContrastTextColor,
  getReadableWhiteCardInk,
  getRelativeLuminance,
  hexToRgbTriplet,
  mixHexColors,
  THEME_PRESETS,
  type BodyAmbiance,
  type GradientDirection,
  type ThemeConfig,
  type ThemeMetadata,
} from "@/lib/theme-utils";
import { CenterModal } from "./CenterModal";
import { bustPwaThemeCache, useTheme } from "./ThemeProvider";

type ThemeStudioSheetProps = {
  open: boolean;
  onClose: () => void;
};

const SPRING_TAP = { type: "spring" as const, stiffness: 420, damping: 30 };

const DIRECTION_OPTIONS: ReadonlyArray<{
  value: GradientDirection;
  label: string;
}> = [
  { value: "135deg", label: "Diagonal (↘)" },
  { value: "180deg", label: "Vertikal (↓)" },
  { value: "90deg", label: "Horizontal (→)" },
  { value: "solid", label: "Polos" },
];

const AMBIANCE_OPTIONS: ReadonlyArray<{
  value: BodyAmbiance;
  label: string;
}> = [
  { value: "veiled-photo", label: "Foto Latar" },
  { value: "soft-tint", label: "Gradasi Lembut" },
  { value: "clean", label: "Polos" },
];

const VERTICAL_POS_PRESETS: ReadonlyArray<{ label: string; y: number }> = [
  { label: "Atas", y: 20 },
  { label: "Tengah", y: 50 },
  { label: "Bawah", y: 80 },
];

function pickConfigFromMetadata(meta: ThemeMetadata): ThemeConfig {
  return {
    presetKey: meta.presetKey,
    primaryColor: meta.primaryColor,
    secondaryColor: meta.secondaryColor,
    gradientDirection: meta.gradientDirection,
    heroOverlayOpacity: meta.heroOverlayOpacity,
    heroBlurPx: meta.heroBlurPx,
    bodyAmbiance: meta.bodyAmbiance,
    wallpaperPosX: meta.wallpaperPosX,
    wallpaperPosY: meta.wallpaperPosY,
    backdropOpacity: meta.backdropOpacity,
  };
}

export function ThemeStudioSheet({ open, onClose }: ThemeStudioSheetProps) {
  const router = useRouter();
  const { theme, applyTheme, previewTheme } = useTheme();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const stagedPreviewUrlRef = useRef<string | null>(null);
  const wasOpenRef = useRef<boolean>(false);
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originPosX: number;
    originPosY: number;
    width: number;
    height: number;
  } | null>(null);

  const [draft, setDraft] = useState<ThemeConfig>(() =>
    pickConfigFromMetadata(theme),
  );
  const [stagedWallpaper, setStagedWallpaper] =
    useState<CompressedWallpaperResult | null>(null);
  const [removeWallpaper, setRemoveWallpaper] = useState(false);
  const [isDraggingPhoto, setIsDraggingPhoto] = useState(false);

  const [compressing, setCompressing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const revokeStagedPreview = useCallback(() => {
    if (stagedPreviewUrlRef.current) {
      URL.revokeObjectURL(stagedPreviewUrlRef.current);
      stagedPreviewUrlRef.current = null;
    }
  }, []);

  // Initialize fresh draft ONLY on closed -> open transition (avoids wiping savedNotice during close delay)
  useEffect(() => {
    const justOpened = open && !wasOpenRef.current;
    wasOpenRef.current = open;
    if (!justOpened) return;

    revokeStagedPreview();
    setDraft(pickConfigFromMetadata(theme));
    setStagedWallpaper(null);
    setRemoveWallpaper(false);
    setCompressing(false);
    setSaving(false);
    setResetting(false);
    setConfirmReset(false);
    setError(null);
    setSavedNotice(false);
  }, [open, theme, revokeStagedPreview]);

  // Always revoke blob URL and roll back live preview on unmount
  useEffect(() => {
    return () => {
      revokeStagedPreview();
      previewTheme(null);
    };
  }, [revokeStagedPreview, previewTheme]);

  const effectiveWallpaperUrl = useMemo(() => {
    if (stagedWallpaper) return stagedWallpaper.previewUrl;
    if (removeWallpaper) return null;
    return theme.wallpaperUrl;
  }, [stagedWallpaper, removeWallpaper, theme.wallpaperUrl]);

  // Push real-time preview to the app behind the sheet while editing
  useEffect(() => {
    if (!open || savedNotice) return;
    previewTheme({
      ...draft,
      hasWallpaper: Boolean(effectiveWallpaperUrl),
      wallpaperUrl: effectiveWallpaperUrl,
      wallpaperMime: stagedWallpaper
        ? stagedWallpaper.mimeType
        : removeWallpaper
          ? null
          : theme.wallpaperMime,
    });
  }, [
    open,
    savedNotice,
    draft,
    effectiveWallpaperUrl,
    stagedWallpaper,
    removeWallpaper,
    theme.wallpaperMime,
    previewTheme,
  ]);

  const handleClose = useCallback(() => {
    if (saving || resetting) return;
    previewTheme(null);
    revokeStagedPreview();
    setStagedWallpaper(null);
    setRemoveWallpaper(false);
    setConfirmReset(false);
    setError(null);
    onClose();
  }, [saving, resetting, previewTheme, revokeStagedPreview, onClose]);

  const handleSelectPreset = (presetKey: string) => {
    const preset = THEME_PRESETS.find((item) => item.key === presetKey);
    if (!preset) return;
    setError(null);
    setConfirmReset(false);
    setDraft((prev) => ({
      ...prev,
      presetKey: preset.key,
      primaryColor: preset.primaryColor,
      secondaryColor: preset.secondaryColor,
      gradientDirection: preset.gradientDirection,
    }));
  };

  const handleFileChange = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setCompressing(true);
    setError(null);
    setConfirmReset(false);
    try {
      const result = await compressWallpaperImage(file);
      revokeStagedPreview();
      stagedPreviewUrlRef.current = result.previewUrl;
      setStagedWallpaper(result);
      setRemoveWallpaper(false);
      // Automatically activate full-page photo backdrop so the user sees it immediately
      setDraft((prev) =>
        prev.bodyAmbiance === "veiled-photo"
          ? prev
          : { ...prev, bodyAmbiance: "veiled-photo" },
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal memproses foto background.",
      );
    } finally {
      setCompressing(false);
    }
  };

  const handleMarkRemovePhoto = () => {
    revokeStagedPreview();
    setStagedWallpaper(null);
    setRemoveWallpaper(true);
    setError(null);
    setConfirmReset(false);
  };

  const handleSave = async () => {
    if (saving || compressing || resetting) return;
    setSaving(true);
    setError(null);
    setConfirmReset(false);

    try {
      // 1. Upload staged wallpaper OR delete removed wallpaper first
      if (stagedWallpaper) {
        const formData = new FormData();
        const ext = stagedWallpaper.mimeType === "image/webp" ? "webp" : "jpg";
        formData.append("file", stagedWallpaper.blob, `wallpaper.${ext}`);

        const uploadRes = await fetch("/api/theme/wallpaper", {
          method: "POST",
          body: formData,
        });
        const uploadData = (await uploadRes.json().catch(() => null)) as {
          ok?: boolean;
          error?: string;
        } | null;

        if (!uploadRes.ok || !uploadData?.ok) {
          if (uploadRes.status === 413) {
            setError("Ukuran foto terlalu besar (maksimal 600 KB).");
          } else {
            setError(uploadData?.error ?? "Gagal mengunggah foto background.");
          }
          return;
        }
      } else if (removeWallpaper && theme.hasWallpaper) {
        const deleteRes = await fetch("/api/theme/wallpaper", {
          method: "DELETE",
        });
        const deleteData = (await deleteRes.json().catch(() => null)) as {
          ok?: boolean;
          error?: string;
        } | null;

        if (!deleteRes.ok || !deleteData?.ok) {
          setError(deleteData?.error ?? "Gagal menghapus foto background.");
          return;
        }
      }

      // 2. Persist theme colors, gradient, sliders, focal point, and body ambiance
      const patchRes = await fetch("/api/theme", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          presetKey: draft.presetKey,
          primaryColor: draft.primaryColor,
          secondaryColor: draft.secondaryColor,
          gradientDirection: draft.gradientDirection,
          heroOverlayOpacity: draft.heroOverlayOpacity,
          heroBlurPx: draft.heroBlurPx,
          bodyAmbiance: draft.bodyAmbiance,
          wallpaperPosX: draft.wallpaperPosX,
          wallpaperPosY: draft.wallpaperPosY,
          backdropOpacity: draft.backdropOpacity,
        }),
      });
      const patchData = (await patchRes.json().catch(() => null)) as {
        theme?: ThemeMetadata;
        error?: string;
      } | null;

      if (!patchRes.ok || !patchData?.theme) {
        setError(patchData?.error ?? "Gagal menyimpan pengaturan tema.");
        return;
      }

      applyTheme(patchData.theme);
      previewTheme(null);
      revokeStagedPreview();
      setStagedWallpaper(null);
      setRemoveWallpaper(false);
      setSavedNotice(true);
      bustPwaThemeCache();
      router.refresh();

      window.setTimeout(() => {
        onClose();
      }, 360);
    } catch {
      setError("Koneksi terganggu. Perubahanmu masih aman, silakan coba lagi.");
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefault = async () => {
    if (saving || compressing || resetting) return;
    if (!confirmReset) {
      setConfirmReset(true);
      return;
    }

    setResetting(true);
    setError(null);
    try {
      const res = await fetch("/api/theme", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reset: true, clearWallpaper: true }),
      });
      const data = (await res.json().catch(() => null)) as {
        theme?: ThemeMetadata;
        error?: string;
      } | null;

      if (!res.ok || !data?.theme) {
        setError(data?.error ?? "Gagal mereset tema ke bawaan.");
        return;
      }

      applyTheme(data.theme);
      previewTheme(null);
      revokeStagedPreview();
      setStagedWallpaper(null);
      setRemoveWallpaper(false);
      setConfirmReset(false);
      bustPwaThemeCache();
      router.refresh();
      onClose();
    } catch {
      setError("Koneksi terganggu. Silakan coba lagi.");
    } finally {
      setResetting(false);
    }
  };

  // Live preview computed tokens (pure client math, zero flicker)
  const previewTokens = useMemo(() => {
    const vars = buildThemeCssVars(draft);
    const primaryRgb = hexToRgbTriplet(draft.primaryColor);
    const secondaryRgb = hexToRgbTriplet(draft.secondaryColor);
    const contrastBasis =
      draft.gradientDirection === "solid"
        ? draft.primaryColor
        : mixHexColors(draft.primaryColor, draft.secondaryColor, 0.5);
    const onPrimary = getContrastTextColor(contrastBasis);
    const readableInk = getReadableWhiteCardInk(draft.primaryColor);
    const isBrightPrimary = getRelativeLuminance(draft.primaryColor) > 0.65;

    return {
      vars,
      primaryRgb,
      secondaryRgb,
      onPrimary,
      readableInk,
      isBrightPrimary,
    };
  }, [draft]);

  const hasPhoto = Boolean(effectiveWallpaperUrl);
  const busy = saving || resetting || compressing;

  const handlePreviewPointerDown = (
    event: React.PointerEvent<HTMLDivElement>,
  ) => {
    if (!hasPhoto || busy) return;
    const rect = event.currentTarget.getBoundingClientRect();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragStateRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originPosX: draft.wallpaperPosX,
      originPosY: draft.wallpaperPosY,
      width: Math.max(rect.width, 1),
      height: Math.max(rect.height, 1),
    };
    setIsDraggingPhoto(true);
  };

  const handlePreviewPointerMove = (
    event: React.PointerEvent<HTMLDivElement>,
  ) => {
    const state = dragStateRef.current;
    if (!state || state.pointerId !== event.pointerId) return;
    const dxPct = ((event.clientX - state.startX) / state.width) * 115;
    const dyPct = ((event.clientY - state.startY) / state.height) * 115;
    const nextX = clampWallpaperPos(state.originPosX - dxPct);
    const nextY = clampWallpaperPos(state.originPosY - dyPct);
    setDraft((prev) =>
      prev.wallpaperPosX === nextX && prev.wallpaperPosY === nextY
        ? prev
        : { ...prev, wallpaperPosX: nextX, wallpaperPosY: nextY },
    );
  };

  const handlePreviewPointerEnd = (
    event: React.PointerEvent<HTMLDivElement>,
  ) => {
    const state = dragStateRef.current;
    if (!state || state.pointerId !== event.pointerId) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    dragStateRef.current = null;
    setIsDraggingPhoto(false);
  };

  return (
    <CenterModal
      open={open}
      onClose={handleClose}
      title="Studio Tema & Latar"
      subtitle="Atur warna dan foto latar dengan pratinjau langsung"
    >
      {/* Sticky Mini Live Preview (Hybrid Option C) */}
      <div className="sticky -top-5 z-20 -mx-5 -mt-1 mb-4 border-b border-pale-pink/75 bg-card-white/95 px-5 pb-3 pt-1 backdrop-blur-sm">
        <div
          className="relative overflow-hidden rounded-2xl border p-2.5"
          style={{
            borderColor: previewTokens.vars["--theme-border"],
            backgroundColor:
              draft.bodyAmbiance === "clean"
                ? "#FAF7F5"
                : `rgba(${previewTokens.primaryRgb}, 0.04)`,
          }}
        >
          {/* Mini Global Backdrop layer */}
          {draft.bodyAmbiance === "veiled-photo" && effectiveWallpaperUrl ? (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 overflow-hidden"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={effectiveWallpaperUrl}
                alt=""
                aria-hidden="true"
                className="h-full w-full scale-105 object-cover"
                style={{
                  objectPosition: `${draft.wallpaperPosX}% ${draft.wallpaperPosY}%`,
                  filter: "blur(5px)",
                }}
              />
              <div
                className="absolute inset-0"
                style={{
                  backgroundColor: "var(--color-blush-canvas)",
                  backgroundImage: `radial-gradient(circle at 88% 8%, rgba(${previewTokens.secondaryRgb}, 0.16) 0%, transparent 56%)`,
                  opacity: draft.backdropOpacity / 100,
                }}
              />
            </div>
          ) : draft.bodyAmbiance !== "clean" ? (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                backgroundImage: `radial-gradient(circle at 90% 10%, rgba(${previewTokens.secondaryRgb}, 0.18) 0%, transparent 52%), radial-gradient(circle at 12% 88%, rgba(${previewTokens.primaryRgb}, 0.1) 0%, transparent 52%)`,
              }}
            />
          ) : null}

          <div className="relative z-10 space-y-2">
            {/* Interactive Miniature Hero Card (drag photo to pan X/Y) */}
            <div
              onPointerDown={handlePreviewPointerDown}
              onPointerMove={handlePreviewPointerMove}
              onPointerUp={handlePreviewPointerEnd}
              onPointerCancel={handlePreviewPointerEnd}
              className={`relative overflow-hidden rounded-xl px-3 py-2.5 shadow-sm select-none ${
                hasPhoto
                  ? isDraggingPhoto
                    ? "cursor-grabbing ring-2 ring-white/80"
                    : "cursor-grab"
                  : ""
              }`}
              style={{
                backgroundColor: draft.primaryColor,
                backgroundImage: previewTokens.vars["--theme-gradient"],
                color: previewTokens.onPrimary,
                touchAction: hasPhoto ? "none" : undefined,
              }}
            >
              {effectiveWallpaperUrl && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 overflow-hidden"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={effectiveWallpaperUrl}
                    alt=""
                    aria-hidden="true"
                    className="h-full w-full scale-105 object-cover"
                    style={{
                      objectPosition: `${draft.wallpaperPosX}% ${draft.wallpaperPosY}%`,
                      filter: `blur(${draft.heroBlurPx}px)`,
                    }}
                  />
                  <div
                    className="absolute inset-0"
                    style={{
                      backgroundImage: previewTokens.vars["--theme-gradient"],
                      opacity: draft.heroOverlayOpacity / 100,
                    }}
                  />
                  <div
                    className={
                      previewTokens.onPrimary === "#FFFFFF"
                        ? "absolute inset-0 bg-gradient-to-b from-black/22 via-black/14 to-black/38"
                        : "absolute inset-0 bg-gradient-to-b from-white/35 via-white/25 to-white/45"
                    }
                  />
                </div>
              )}

              {hasPhoto && (
                <div className="relative z-10 mb-1.5 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1 rounded-full bg-black/35 px-2 py-0.5 text-[9.5px] font-medium text-white/95 backdrop-blur-xs">
                    <Move className="h-2.5 w-2.5" strokeWidth={2.2} />
                    Geser foto untuk atur posisi
                  </span>
                  <span className="rounded-full bg-black/30 px-1.5 py-0.5 font-mono text-[9px] text-white/90 tabular-nums">
                    {draft.wallpaperPosX}%, {draft.wallpaperPosY}%
                  </span>
                </div>
              )}

              <div
                className={`relative z-10 flex items-end justify-between gap-2 ${
                  effectiveWallpaperUrl && previewTokens.onPrimary === "#FFFFFF"
                    ? "[text-shadow:0_1px_8px_rgba(18,10,12,0.45)]"
                    : ""
                }`}
              >
                <div>
                  <p className="text-[10px] font-medium opacity-80">
                    Noura Bouquet · Hero
                  </p>
                  <p className="font-serif text-lg font-semibold leading-tight tabular-nums">
                    Rp1.250.000
                  </p>
                </div>
                <span
                  className="rounded-full border border-white/55 px-2.5 py-1 text-[10px] font-bold shadow-xs"
                  style={{
                    backgroundColor: "rgba(255, 255, 255, 0.88)",
                    color: previewTokens.readableInk,
                    textShadow: "none",
                  }}
                >
                  Lihat Order
                </span>
              </div>
            </div>

            {/* Miniature White Operational Card */}
            <div
              className="flex items-center justify-between gap-2 rounded-xl border bg-white/95 px-3 py-2 shadow-xs"
              style={{ borderColor: previewTokens.vars["--theme-border"] }}
            >
              <div>
                <p className="text-[10px] font-medium text-muted-plum">
                  Order Hari Ini
                </p>
                <p
                  className="text-sm font-bold leading-tight tabular-nums"
                  style={{ color: previewTokens.readableInk }}
                >
                  Rp125.000
                </p>
              </div>
              <span
                className="rounded-xl px-2.5 py-1.5 text-[10px] font-semibold shadow-xs"
                style={{
                  backgroundColor: draft.primaryColor,
                  backgroundImage: previewTokens.vars["--theme-gradient"],
                  color: previewTokens.onPrimary,
                }}
              >
                Catat Order
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-5">
        {/* Section 1: Template Siap Klik (7 Preset Floris) */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-plum">
              1. Template Siap Klik
            </h3>
            <span className="text-[11px] font-medium text-muted-plum">
              7 Tema Floris
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {THEME_PRESETS.map((preset) => {
              const selected = draft.presetKey === preset.key;
              return (
                <m.button
                  key={preset.key}
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  transition={SPRING_TAP}
                  disabled={busy}
                  onClick={() => handleSelectPreset(preset.key)}
                  className={`flex min-h-[46px] items-center gap-2.5 rounded-2xl border px-3 py-2 text-left transition-all ${
                    selected
                      ? "border-burgundy bg-blush-canvas ring-2 ring-burgundy/15"
                      : "border-pale-pink/90 bg-card-white hover:border-rose-gold/70"
                  }`}
                >
                  <span
                    className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/80 shadow-xs"
                    style={{
                      backgroundImage: `linear-gradient(${preset.gradientDirection}, ${preset.primaryColor} 0%, ${preset.secondaryColor} 100%)`,
                    }}
                  >
                    {selected && (
                      <Check
                        className="h-3.5 w-3.5 text-white drop-shadow-xs"
                        strokeWidth={2.8}
                      />
                    )}
                  </span>
                  <span className="truncate text-xs font-semibold text-burgundy-dark">
                    {preset.label}
                  </span>
                </m.button>
              );
            })}
          </div>
        </section>

        {/* Section 2: Racik Warna & Gradasi Sendiri */}
        <section className="space-y-3 border-t border-pale-pink/80 pt-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-plum">
              2. Racik Warna &amp; Gradasi
            </h3>
            {draft.presetKey === "custom" && (
              <span className="rounded-full bg-pale-pink/60 px-2 py-0.5 text-[10px] font-semibold text-burgundy">
                Custom
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {/* Warna Utama */}
            <label className="flex min-h-[54px] cursor-pointer items-center gap-2.5 rounded-2xl border border-pale-pink bg-blush-canvas/70 px-3 py-2 transition-colors focus-within:border-rose-gold">
              <span className="relative h-8 w-8 shrink-0 overflow-hidden rounded-xl border border-black/10 shadow-xs">
                <input
                  type="color"
                  aria-label="Warna Utama"
                  disabled={busy}
                  value={draft.primaryColor}
                  onChange={(event) => {
                    const nextHex = event.target.value.toUpperCase();
                    setDraft((prev) => ({
                      ...prev,
                      presetKey: "custom",
                      primaryColor: nextHex,
                    }));
                  }}
                  className="absolute -inset-2 h-12 w-12 cursor-pointer border-0 bg-transparent p-0"
                />
              </span>
              <span className="min-w-0">
                <span className="block text-[11px] font-semibold text-burgundy-dark">
                  Warna Utama
                </span>
                <span className="block font-mono text-[10.5px] text-muted-plum">
                  {draft.primaryColor}
                </span>
              </span>
            </label>

            {/* Warna Gradasi */}
            <label
              className={`flex min-h-[54px] cursor-pointer items-center gap-2.5 rounded-2xl border border-pale-pink bg-blush-canvas/70 px-3 py-2 transition-opacity focus-within:border-rose-gold ${
                draft.gradientDirection === "solid" ? "opacity-55" : ""
              }`}
            >
              <span className="relative h-8 w-8 shrink-0 overflow-hidden rounded-xl border border-black/10 shadow-xs">
                <input
                  type="color"
                  aria-label="Warna Gradasi"
                  disabled={busy}
                  value={draft.secondaryColor}
                  onChange={(event) => {
                    const nextHex = event.target.value.toUpperCase();
                    setDraft((prev) => ({
                      ...prev,
                      presetKey: "custom",
                      secondaryColor: nextHex,
                    }));
                  }}
                  className="absolute -inset-2 h-12 w-12 cursor-pointer border-0 bg-transparent p-0"
                />
              </span>
              <span className="min-w-0">
                <span className="block text-[11px] font-semibold text-burgundy-dark">
                  Warna Gradasi
                </span>
                <span className="block font-mono text-[10.5px] text-muted-plum">
                  {draft.secondaryColor}
                </span>
              </span>
            </label>
          </div>

          {/* Arah Gradasi (4 pills) */}
          <div>
            <p className="mb-1.5 text-[11px] font-semibold text-burgundy-dark">
              Arah Gradasi
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {DIRECTION_OPTIONS.map((option) => {
                const active = draft.gradientDirection === option.value;
                return (
                  <m.button
                    key={option.value}
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    transition={SPRING_TAP}
                    disabled={busy}
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        gradientDirection: option.value,
                      }))
                    }
                    className={`min-h-[40px] rounded-xl border px-3 text-xs font-semibold transition-colors ${
                      active
                        ? "border-burgundy bg-pale-pink/55 text-burgundy"
                        : "border-pale-pink bg-card-white text-muted-plum"
                    }`}
                  >
                    {option.label}
                  </m.button>
                );
              })}
            </div>
          </div>

          {/* Non-blocking readability hint for very bright custom colors */}
          {previewTokens.isBrightPrimary && (
            <div className="flex items-start gap-2 rounded-2xl border border-amber-300/70 bg-amber-50/90 px-3 py-2 text-[11px] leading-snug text-amber-900">
              <AlertCircle
                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700"
                strokeWidth={2}
              />
              <p>
                Warna utama cukup terang — warna sedang atau gelap bikin aksen
                di kartu putih lebih tajam. Teks kartu otomatis digelapkan agar
                tetap nyaman dibaca.
              </p>
            </div>
          )}
        </section>

        {/* Section 3: Background Foto (Mode Hybrid) */}
        <section className="space-y-3 border-t border-pale-pink/80 pt-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-plum">
              3. Background Foto (Hybrid)
            </h3>
            {stagedWallpaper ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-profit-bg px-2.5 py-0.5 text-[10.5px] font-semibold text-profit-text tabular-nums">
                <Sparkles className="h-3 w-3" />
                {stagedWallpaper.mimeType === "image/webp" ? "WebP" : "JPEG"} ·{" "}
                {stagedWallpaper.sizeKb} KB
              </span>
            ) : hasPhoto ? (
              <span className="rounded-full bg-pale-pink/60 px-2.5 py-0.5 text-[10.5px] font-semibold text-burgundy">
                Foto Aktif
              </span>
            ) : null}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(event) => void handleFileChange(event)}
            className="hidden"
          />

          <div className="flex items-center gap-2">
            <m.button
              type="button"
              whileTap={{ scale: 0.97 }}
              transition={SPRING_TAP}
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-2xl border border-rose-gold/55 bg-card-white px-3.5 text-xs font-semibold text-burgundy shadow-xs disabled:opacity-60"
            >
              {compressing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ImagePlus className="h-4 w-4" strokeWidth={2} />
              )}
              {compressing ? "Mengompres foto..." : "Pilih Foto dari Galeri"}
            </m.button>

            {hasPhoto && (
              <m.button
                type="button"
                whileTap={{ scale: 0.96 }}
                transition={SPRING_TAP}
                disabled={busy}
                onClick={handleMarkRemovePhoto}
                aria-label="Hapus Foto"
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-2xl border border-danger-text/20 bg-danger-bg px-3 text-xs font-semibold text-danger-text disabled:opacity-60"
              >
                <Trash2 className="h-3.5 w-3.5" strokeWidth={2} />
                Hapus Foto
              </m.button>
            )}
          </div>

          <p className="text-[11px] text-muted-plum">
            Foto otomatis dikompresi (maks. 1080px, WebP/JPEG &le; 480 KB) agar
            ringan di HP.
          </p>

          {/* Hero Photo Position & Effect Sliders */}
          <div
            className={`space-y-3 rounded-2xl border border-pale-pink/85 bg-blush-canvas/65 p-3.5 transition-opacity ${
              hasPhoto ? "" : "opacity-55"
            }`}
          >
            {/* Quick vertical alignment pills */}
            <div>
              <p className="mb-1.5 text-xs font-semibold text-burgundy-dark">
                Posisi Foto
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {VERTICAL_POS_PRESETS.map((preset) => {
                  const active = hasPhoto && draft.wallpaperPosY === preset.y;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      disabled={busy || !hasPhoto}
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          wallpaperPosY: preset.y,
                        }))
                      }
                      className={`min-h-[36px] rounded-xl border text-[11px] font-semibold transition-colors disabled:cursor-not-allowed ${
                        active
                          ? "border-burgundy bg-pale-pink/60 text-burgundy"
                          : "border-pale-pink bg-card-white text-muted-plum"
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="mb-1 flex items-center justify-between text-[11px] font-semibold text-burgundy-dark">
                  <label htmlFor="theme-pos-y">Atas–Bawah</label>
                  <span className="font-mono text-[10.5px] text-muted-plum tabular-nums">
                    {draft.wallpaperPosY}%
                  </span>
                </div>
                <input
                  id="theme-pos-y"
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  disabled={busy || !hasPhoto}
                  value={draft.wallpaperPosY}
                  onChange={(event) =>
                    setDraft((prev) => ({
                      ...prev,
                      wallpaperPosY: Number(event.target.value),
                    }))
                  }
                  className="h-2 w-full cursor-pointer accent-[var(--theme-primary)] disabled:cursor-not-allowed"
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between text-[11px] font-semibold text-burgundy-dark">
                  <label htmlFor="theme-pos-x">Kiri–Kanan</label>
                  <span className="font-mono text-[10.5px] text-muted-plum tabular-nums">
                    {draft.wallpaperPosX}%
                  </span>
                </div>
                <input
                  id="theme-pos-x"
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  disabled={busy || !hasPhoto}
                  value={draft.wallpaperPosX}
                  onChange={(event) =>
                    setDraft((prev) => ({
                      ...prev,
                      wallpaperPosX: Number(event.target.value),
                    }))
                  }
                  className="h-2 w-full cursor-pointer accent-[var(--theme-primary)] disabled:cursor-not-allowed"
                />
              </div>
            </div>

            <div className="border-t border-pale-pink/70 pt-2.5">
              <div className="mb-1 flex items-center justify-between text-xs font-semibold text-burgundy-dark">
                <label htmlFor="theme-hero-dim">Redupkan Foto Hero</label>
                <span className="font-mono text-[11px] text-muted-plum tabular-nums">
                  {draft.heroOverlayOpacity}%
                </span>
              </div>
              <input
                id="theme-hero-dim"
                type="range"
                min={20}
                max={80}
                step={2}
                disabled={busy || !hasPhoto}
                value={draft.heroOverlayOpacity}
                onChange={(event) =>
                  setDraft((prev) => ({
                    ...prev,
                    heroOverlayOpacity: Number(event.target.value),
                  }))
                }
                className="h-2 w-full cursor-pointer accent-[var(--theme-primary)] disabled:cursor-not-allowed"
              />
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between text-xs font-semibold text-burgundy-dark">
                <label htmlFor="theme-hero-blur">Blur Foto Hero</label>
                <span className="font-mono text-[11px] text-muted-plum tabular-nums">
                  {draft.heroBlurPx}px
                </span>
              </div>
              <input
                id="theme-hero-blur"
                type="range"
                min={0}
                max={12}
                step={1}
                disabled={busy || !hasPhoto}
                value={draft.heroBlurPx}
                onChange={(event) =>
                  setDraft((prev) => ({
                    ...prev,
                    heroBlurPx: Number(event.target.value),
                  }))
                }
                className="h-2 w-full cursor-pointer accent-[var(--theme-primary)] disabled:cursor-not-allowed"
              />
            </div>

            {!hasPhoto && (
              <p className="text-[10.5px] text-muted-plum">
                Pilih foto terlebih dahulu untuk mengatur posisi, redup &amp;
                blur Hero.
              </p>
            )}
          </div>

          {/* Latar Halaman Bawah (3-option segmented control) */}
          <div className="space-y-2.5">
            <p className="text-[11px] font-semibold text-burgundy-dark">
              Latar Halaman Bawah
            </p>
            <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-pale-pink/85 bg-blush-canvas p-1">
              {AMBIANCE_OPTIONS.map((option) => {
                const active = draft.bodyAmbiance === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        bodyAmbiance: option.value,
                      }))
                    }
                    className={`min-h-[40px] rounded-xl px-1.5 text-[11px] font-semibold leading-tight transition-all ${
                      active
                        ? "bg-card-white text-burgundy-dark shadow-xs"
                        : "text-muted-plum"
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>

            {/* Adjustable backdrop veil clarity when Foto Latar is active */}
            {draft.bodyAmbiance === "veiled-photo" && hasPhoto && (
              <div className="rounded-2xl border border-pale-pink/85 bg-blush-canvas/65 px-3.5 py-2.5">
                <div className="mb-1 flex items-center justify-between text-xs font-semibold text-burgundy-dark">
                  <label htmlFor="theme-backdrop-veil">
                    Redupkan Latar Bawah
                  </label>
                  <span className="font-mono text-[11px] text-muted-plum tabular-nums">
                    {draft.backdropOpacity}%
                  </span>
                </div>
                <input
                  id="theme-backdrop-veil"
                  type="range"
                  min={50}
                  max={92}
                  step={2}
                  disabled={busy}
                  value={draft.backdropOpacity}
                  onChange={(event) =>
                    setDraft((prev) => ({
                      ...prev,
                      backdropOpacity: Number(event.target.value),
                    }))
                  }
                  className="h-2 w-full cursor-pointer accent-[var(--theme-primary)]"
                />
                <div className="mt-0.5 flex items-center justify-between text-[10px] text-muted-plum">
                  <span>Foto lebih jelas</span>
                  <span>Lebih samar</span>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Feedback banners */}
        {error && (
          <p className="rounded-2xl bg-danger-bg px-3.5 py-2.5 text-xs font-medium text-danger-text">
            {error}
          </p>
        )}

        {savedNotice && (
          <p className="flex items-center justify-center gap-1.5 rounded-2xl bg-profit-bg px-3.5 py-2.5 text-xs font-semibold text-profit-text">
            <Check className="h-4 w-4" strokeWidth={2.4} />
            Tema berhasil disimpan!
          </p>
        )}

        {/* Footer Actions */}
        <div className="space-y-2.5 border-t border-pale-pink/80 pt-3">
          <m.button
            type="button"
            whileTap={{ scale: 0.97 }}
            transition={SPRING_TAP}
            disabled={busy}
            onClick={() => void handleSave()}
            className="btn-burgundy flex h-12 w-full items-center justify-center gap-2 rounded-2xl px-4 text-sm font-semibold disabled:opacity-60"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Check className="h-4 w-4" strokeWidth={2.3} />
            )}
            {saving ? "Menyimpan Tema..." : "Simpan Tema"}
          </m.button>

          <div className="flex items-center gap-2">
            {confirmReset ? (
              <>
                <m.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  transition={SPRING_TAP}
                  disabled={busy}
                  onClick={() => setConfirmReset(false)}
                  className="min-h-[42px] flex-1 rounded-2xl border border-pale-pink bg-card-white px-3 text-xs font-semibold text-muted-plum"
                >
                  Batal
                </m.button>
                <m.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  transition={SPRING_TAP}
                  disabled={busy}
                  onClick={() => void handleResetDefault()}
                  className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-2xl bg-danger-bg px-3 text-xs font-semibold text-danger-text disabled:opacity-60"
                >
                  {resetting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RotateCcw className="h-3.5 w-3.5" strokeWidth={2} />
                  )}
                  {resetting ? "Mereset..." : "Ya, Reset Default"}
                </m.button>
              </>
            ) : (
              <m.button
                type="button"
                whileTap={{ scale: 0.97 }}
                transition={SPRING_TAP}
                disabled={busy}
                onClick={() => void handleResetDefault()}
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-2xl border border-pale-pink bg-blush-canvas/80 px-3 text-xs font-semibold text-muted-plum transition-colors active:bg-pale-pink/40 disabled:opacity-60"
              >
                <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.9} />
                Reset ke Default
              </m.button>
            )}
          </div>
        </div>
      </div>
    </CenterModal>
  );
}
