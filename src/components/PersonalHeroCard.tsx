"use client";

import { m } from "framer-motion";
import { ArrowRight, Pencil, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { formatIDR } from "@/lib/format";
import { getContrastTextColor, mixHexColors } from "@/lib/theme-utils";
import { BotanicalDivider, BotanicalHeroWatermark } from "./BotanicalMarks";
import {
  BudgetManagerSheet,
  EditNoteSheet,
  EditProfileSheet,
  type HeroProfile,
} from "./HeroSheets";
import { SpringNumber } from "./SpringNumber";
import { useTheme } from "./ThemeProvider";
import { TiltCard } from "./TiltCard";

type PersonalHeroCardProps = {
  greeting: string;
  initialProfile: HeroProfile;
  initialBudgetName: string;
  initialAmount: number;
  totalSpent: number;
  totalOmzet: number;
};

const SPRING_TAP = { type: "spring" as const, stiffness: 420, damping: 30 };
const DEFAULT_AVATAR = "/images/owner-avatar.jpg";
const FALLBACK_AVATAR = "/images/logo.png";

const RING_SIZE = 96;
const RING_STROKE = 4.2;
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export function PersonalHeroCard({
  greeting,
  initialProfile,
  initialBudgetName,
  initialAmount,
  totalSpent,
  totalOmzet,
}: PersonalHeroCardProps) {
  const { activeTheme } = useTheme();
  const [profile, setProfile] = useState<HeroProfile>(initialProfile);
  const [budget, setBudget] = useState({
    name: initialBudgetName,
    initialAmount,
  });
  const [avatarFallback, setAvatarFallback] = useState(false);
  const [wallpaperFailed, setWallpaperFailed] = useState(false);

  const [noteSheetOpen, setNoteSheetOpen] = useState(false);
  const [profileSheetOpen, setProfileSheetOpen] = useState(false);
  const [budgetSheetOpen, setBudgetSheetOpen] = useState(false);

  useEffect(() => {
    setWallpaperFailed(false);
  }, [activeTheme.wallpaperUrl]);

  useEffect(() => {
    setProfile(initialProfile);
    setAvatarFallback(false);
  }, [initialProfile]);

  useEffect(() => {
    setBudget({ name: initialBudgetName, initialAmount });
  }, [initialBudgetName, initialAmount]);

  // Open Budget Manager modal when triggered by Speed-Dial Rail (same-page event or /?modal=budget)
  useEffect(() => {
    const handleOpenBudget = () => setBudgetSheetOpen(true);
    window.addEventListener("noura:open-budget", handleOpenBudget);

    const params = new URLSearchParams(window.location.search);
    if (params.get("modal") === "budget") {
      setBudgetSheetOpen(true);
      params.delete("modal");
      const nextSearch = params.toString();
      const cleanUrl = nextSearch
        ? `${window.location.pathname}?${nextSearch}`
        : window.location.pathname;
      window.history.replaceState(null, "", cleanUrl);
    }

    return () => {
      window.removeEventListener("noura:open-budget", handleOpenBudget);
    };
  }, []);

  const remainingBudget = budget.initialAmount - totalSpent;
  const usagePercent =
    budget.initialAmount > 0
      ? Math.round((totalSpent / budget.initialAmount) * 100)
      : 0;
  const clampedUsage = Math.max(0, Math.min(100, usagePercent));
  const targetOffset =
    RING_CIRCUMFERENCE - (clampedUsage / 100) * RING_CIRCUMFERENCE;
  const isBudgetLow = usagePercent >= 80;

  const avatarSrc = avatarFallback
    ? FALLBACK_AVATAR
    : profile.avatarData || DEFAULT_AVATAR;
  const hasActiveWallpaper = Boolean(
    activeTheme.wallpaperUrl && !wallpaperFailed,
  );
  const heroContrastColor = getContrastTextColor(
    activeTheme.gradientDirection === "solid"
      ? activeTheme.primaryColor
      : mixHexColors(activeTheme.primaryColor, activeTheme.secondaryColor, 0.5),
  );
  const heroPhotoTextShadow =
    hasActiveWallpaper && heroContrastColor === "#FFFFFF"
      ? "[text-shadow:0_1px_10px_rgba(18,10,12,0.45)]"
      : "";

  return (
    <>
      <m.section
        aria-label="Profil dan Ringkasan Modal"
        initial={{ opacity: 0, y: 12, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
        className="mb-3.5"
      >
        <TiltCard className="surface-velvet overflow-hidden rounded-[28px] p-4 text-[var(--theme-on-primary)]">
          {/* Hybrid Opsi C Focal Point: Sharp hero photo under adjustable theme scrim */}
          {hasActiveWallpaper && activeTheme.wallpaperUrl && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-0 overflow-hidden rounded-[28px]"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={activeTheme.wallpaperUrl}
                alt=""
                aria-hidden="true"
                decoding="async"
                onError={() => setWallpaperFailed(true)}
                className="h-full w-full scale-105 object-cover"
                style={{
                  objectPosition: "var(--theme-bg-pos-x) var(--theme-bg-pos-y)",
                  filter: "blur(var(--theme-hero-blur))",
                }}
              />
              <div
                className="absolute inset-0"
                style={{
                  backgroundImage: "var(--theme-gradient)",
                  opacity: "var(--theme-hero-dim)",
                }}
              />
              <div
                className={
                  heroContrastColor === "#FFFFFF"
                    ? "absolute inset-0 bg-gradient-to-b from-black/22 via-black/14 to-black/38"
                    : "absolute inset-0 bg-gradient-to-b from-white/35 via-white/25 to-white/45"
                }
              />
            </div>
          )}

          {/* Ambient botanical line-art watermark */}
          <BotanicalHeroWatermark
            className={`animate-botanical-sway pointer-events-none absolute -bottom-8 -right-6 z-[1] h-48 w-48 text-[var(--theme-on-primary)] ${
              hasActiveWallpaper ? "opacity-[0.07]" : "opacity-[0.11]"
            }`}
          />

          {/* Top Asymmetric Row: Identity (Left) + Clear Portrait & Note Bubble (Right) */}
          <div className="relative z-10 flex items-end justify-between gap-3">
            {/* Left: Greeting + Uncluttered Full-Width Display Name + Subtitle */}
            <div className={`min-w-0 flex-1 pb-1.5 ${heroPhotoTextShadow}`}>
              <p className="text-xs font-medium text-[var(--theme-on-primary)]/85">
                {greeting}
              </p>

              <p className="mt-0.5 truncate font-serif text-[34px] font-semibold leading-[1.06] tracking-tight text-[var(--theme-on-primary)]">
                {profile.displayName}
              </p>

              <p className="mt-1 truncate text-xs text-[var(--theme-on-primary)]/80">
                {profile.subtitle}
              </p>
            </div>

            {/* Right: Note Bubble perched cleanly ABOVE avatar + Crystal-Clear Avatar Jewel (ZERO face overlap) */}
            <div className="flex w-[124px] shrink-0 flex-col items-center">
              {/* IG/WA-style Floating Note Bubble */}
              <m.button
                type="button"
                whileTap={{ scale: 0.95 }}
                transition={SPRING_TAP}
                onClick={() => setNoteSheetOpen(true)}
                aria-label="Edit catatan hari ini"
                className="surface-note-bubble animate-gentle-float relative z-20 mb-2.5 max-w-[130px] rounded-[16px] px-2.5 py-1.5 text-center"
              >
                <span
                  className={`line-clamp-2 block text-[11px] font-medium leading-snug ${
                    profile.noteText
                      ? "text-burgundy-dark"
                      : "italic text-muted-plum/80"
                  }`}
                >
                  {profile.noteText || "Tulis catatan..."}
                </span>
                {/* Double-dot IG Notes speech tail pointing cleanly below bubble */}
                <span
                  aria-hidden="true"
                  className="absolute -bottom-1.5 left-1/2 h-2 w-2 -translate-x-1/2 rounded-full border border-piggy-pink/60 bg-blush-canvas"
                />
                <span
                  aria-hidden="true"
                  className="absolute -bottom-2.5 left-[54%] h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-blush-canvas/95"
                />
              </m.button>

              {/* 82px Clear Owner Avatar inside Animated 96px SVG Ring — ZERO overlapping pills */}
              <div className="relative flex h-[96px] w-[96px] items-center justify-center">
                <svg
                  width={RING_SIZE}
                  height={RING_SIZE}
                  viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`}
                  className="-rotate-90"
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient
                      id="heroRingGrad"
                      x1="0%"
                      y1="0%"
                      x2="100%"
                      y2="100%"
                    >
                      <stop
                        offset="0%"
                        style={{
                          stopColor: "var(--theme-on-primary)",
                          stopOpacity: 0.96,
                        }}
                      />
                      <stop
                        offset="100%"
                        style={{
                          stopColor:
                            "color-mix(in srgb, var(--theme-secondary) 42%, var(--theme-on-primary))",
                          stopOpacity: 0.9,
                        }}
                      />
                    </linearGradient>
                  </defs>
                  <circle
                    cx={RING_SIZE / 2}
                    cy={RING_SIZE / 2}
                    r={RING_RADIUS}
                    fill="none"
                    stroke={
                      heroContrastColor === "#FFFFFF"
                        ? "rgba(255, 255, 255, 0.24)"
                        : "rgba(31, 21, 24, 0.18)"
                    }
                    strokeWidth={RING_STROKE}
                  />
                  <m.circle
                    cx={RING_SIZE / 2}
                    cy={RING_SIZE / 2}
                    r={RING_RADIUS}
                    fill="none"
                    stroke="url(#heroRingGrad)"
                    strokeWidth={RING_STROKE}
                    strokeLinecap="round"
                    strokeDasharray={RING_CIRCUMFERENCE}
                    initial={{ strokeDashoffset: RING_CIRCUMFERENCE }}
                    animate={{ strokeDashoffset: targetOffset }}
                    transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
                  />
                </svg>

                <m.button
                  type="button"
                  whileTap={{ scale: 0.94 }}
                  transition={SPRING_TAP}
                  onClick={() => setProfileSheetOpen(true)}
                  aria-label="Edit profil dan foto"
                  className="group absolute flex h-[82px] w-[82px] items-center justify-center rounded-full"
                >
                  <span className="h-full w-full overflow-hidden rounded-full border-2 border-white/75 bg-burgundy-dark shadow-lg">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={avatarSrc}
                      alt={`Foto profil ${profile.displayName}`}
                      onError={() => setAvatarFallback(true)}
                      className="h-full w-full object-cover"
                    />
                  </span>
                  <span
                    aria-hidden="true"
                    className="absolute -bottom-0.5 -right-0.5 z-20 flex h-6 w-6 items-center justify-center rounded-full border border-pale-pink bg-card-white text-burgundy shadow-md transition-transform group-hover:scale-105"
                  >
                    <Pencil className="h-3 w-3" strokeWidth={2.2} />
                  </span>
                </m.button>
              </div>
            </div>
          </div>

          {/* Primary Metric Row: Total Omzet (SpringNumber) + Contextual Lihat Order Link Pill */}
          <div className="relative z-10 mt-3.5 flex items-end justify-between gap-3 border-t border-white/18 pt-3">
            <div className={`min-w-0 ${heroPhotoTextShadow}`}>
              <p className="text-[11px] font-medium text-[var(--theme-on-primary)]/82">
                Total Omzet
              </p>
              <p className="mt-1 text-[31px] font-bold leading-none tracking-tight text-[var(--theme-on-primary)] tabular-nums">
                <SpringNumber value={totalOmzet} />
              </p>
            </div>

            <m.div whileTap={{ scale: 0.95 }} transition={SPRING_TAP}>
              <Link
                href="/orders"
                className="btn-rose-satin inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full px-4 text-xs font-bold text-burgundy-dark"
              >
                Lihat Order
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.3} />
              </Link>
            </m.div>
          </div>

          {/* Tappable Frosted Modal-Budget Status Strip (1-tap access to Atur Modal) */}
          <m.button
            type="button"
            whileTap={{ scale: 0.985 }}
            transition={SPRING_TAP}
            onClick={() => setBudgetSheetOpen(true)}
            className="relative z-10 mt-3 flex min-h-[44px] w-full items-center justify-between gap-2 rounded-2xl border border-white/20 bg-black/15 px-3.5 py-2 text-left backdrop-blur-sm transition-colors active:bg-black/25"
          >
            <div className="flex min-w-0 items-center gap-2">
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${
                  isBudgetLow
                    ? "bg-[#FF94A8] shadow-[0_0_8px_rgba(255,148,168,0.85)]"
                    : "bg-[#8DE0B4] shadow-[0_0_8px_rgba(141,224,180,0.75)]"
                }`}
              />
              <span className="truncate text-xs text-[var(--theme-on-primary)]/88 tabular-nums">
                Sisa Modal{" "}
                <strong
                  className={`font-semibold ${
                    remainingBudget < 0
                      ? "text-[#FFB3C1]"
                      : "text-[var(--theme-on-primary)]"
                  }`}
                >
                  {formatIDR(remainingBudget)}
                </strong>{" "}
                <span className="text-[var(--theme-on-primary)]/70">
                  ({usagePercent}%)
                </span>
              </span>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-[var(--theme-on-primary)]/95">
              Atur Modal
              <SlidersHorizontal className="h-3 w-3" strokeWidth={2.2} />
            </span>
          </m.button>

          {/* Editorial Italic Quote Footer */}
          {profile.quoteText && (
            <div
              className={`relative z-10 mt-2.5 flex flex-col items-center gap-1 pt-0.5 ${heroPhotoTextShadow}`}
            >
              <BotanicalDivider className="h-2.5 w-14 text-[var(--theme-on-primary)]/65" />
              <p className="max-w-full truncate text-center font-serif text-[14.5px] italic tracking-wide text-[var(--theme-on-primary)]/90">
                &ldquo;{profile.quoteText}&rdquo;
              </p>
            </div>
          )}
        </TiltCard>
      </m.section>

      {/* Portaled Center Modals (z-[999] on document.body — zero transform clipping) */}
      <EditNoteSheet
        open={noteSheetOpen}
        onClose={() => setNoteSheetOpen(false)}
        initialNote={profile.noteText}
        onSaved={(updated) => setProfile(updated)}
      />

      <EditProfileSheet
        open={profileSheetOpen}
        onClose={() => setProfileSheetOpen(false)}
        profile={profile}
        onSaved={(updated) => {
          setProfile(updated);
          setAvatarFallback(false);
        }}
      />

      <BudgetManagerSheet
        open={budgetSheetOpen}
        onClose={() => setBudgetSheetOpen(false)}
        budgetName={budget.name}
        initialAmount={budget.initialAmount}
        remainingBudget={remainingBudget}
        onSaved={(updated) => setBudget(updated)}
      />
    </>
  );
}
