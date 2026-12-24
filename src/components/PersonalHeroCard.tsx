"use client";

import { m } from "framer-motion";
import { ArrowRight, Pencil, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { formatIDR } from "@/lib/format";
import { BotanicalDivider, BotanicalHeroWatermark } from "./BotanicalMarks";
import {
  BudgetManagerSheet,
  EditNoteSheet,
  EditProfileSheet,
  type HeroProfile,
} from "./HeroSheets";
import { SpringNumber } from "./SpringNumber";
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
  const [profile, setProfile] = useState<HeroProfile>(initialProfile);
  const [budget, setBudget] = useState({
    name: initialBudgetName,
    initialAmount,
  });
  const [avatarFallback, setAvatarFallback] = useState(false);

  const [noteSheetOpen, setNoteSheetOpen] = useState(false);
  const [profileSheetOpen, setProfileSheetOpen] = useState(false);
  const [budgetSheetOpen, setBudgetSheetOpen] = useState(false);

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

  return (
    <>
      <m.section
        aria-label="Profil dan Ringkasan Modal"
        initial={{ opacity: 0, y: 12, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
        className="mb-3.5"
      >
        <TiltCard className="surface-velvet overflow-hidden rounded-[28px] p-4 text-blush-canvas">
          {/* Ambient botanical line-art watermark */}
          <BotanicalHeroWatermark className="animate-botanical-sway pointer-events-none absolute -bottom-8 -right-6 h-48 w-48 text-piggy-pink/[0.11]" />

          {/* Top Asymmetric Row: Identity (Left) + Clear Portrait & Note Bubble (Right) */}
          <div className="relative z-10 flex items-end justify-between gap-3">
            {/* Left: Greeting + Editorial Display Name + Subtitle */}
            <div className="min-w-0 flex-1 pb-1.5">
              <p className="text-xs font-medium text-piggy-pink/80">
                {greeting}
              </p>

              <m.button
                type="button"
                whileTap={{ scale: 0.97 }}
                transition={SPRING_TAP}
                onClick={() => setProfileSheetOpen(true)}
                aria-label="Edit nama dan foto profil"
                className="group mt-0.5 flex max-w-full items-center gap-1.5 text-left"
              >
                <span className="truncate font-serif text-[34px] font-semibold leading-[1.04] tracking-tight text-blush-canvas">
                  {profile.displayName}
                </span>
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blush-canvas/10 text-piggy-pink/85 transition-colors group-hover:bg-blush-canvas/20">
                  <Pencil className="h-3 w-3" strokeWidth={2} />
                </span>
              </m.button>

              <p className="mt-1 truncate text-xs text-pale-pink/72">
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
                  className="absolute -bottom-1.5 left-1/2 h-2 w-2 -translate-x-1/2 rounded-full border border-piggy-pink/60 bg-[#FFF9FA]"
                />
                <span
                  aria-hidden="true"
                  className="absolute -bottom-2.5 left-[54%] h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-[#FFF9FA]/95"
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
                        stopColor={isBudgetLow ? "#FFD0D9" : "#FCE7EB"}
                      />
                      <stop
                        offset="100%"
                        stopColor={isBudgetLow ? "#FF8BA0" : "#D98D9A"}
                      />
                    </linearGradient>
                  </defs>
                  <circle
                    cx={RING_SIZE / 2}
                    cy={RING_SIZE / 2}
                    r={RING_RADIUS}
                    fill="none"
                    stroke="rgba(243, 215, 220, 0.18)"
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
                  aria-label="Ubah foto profil"
                  className="absolute h-[82px] w-[82px] overflow-hidden rounded-full border-2 border-piggy-pink/75 bg-burgundy-dark shadow-lg"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={avatarSrc}
                    alt={`Foto profil ${profile.displayName}`}
                    onError={() => setAvatarFallback(true)}
                    className="h-full w-full object-cover"
                  />
                </m.button>
              </div>
            </div>
          </div>

          {/* Primary Metric Row: Total Omzet (SpringNumber) + Contextual Lihat Order Link Pill */}
          <div className="relative z-10 mt-3.5 flex items-end justify-between gap-3 border-t border-pale-pink/15 pt-3">
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-pale-pink/75">
                Total Omzet
              </p>
              <p className="mt-1 text-[31px] font-bold leading-none tracking-tight text-blush-canvas tabular-nums">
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
            className="relative z-10 mt-3 flex min-h-[44px] w-full items-center justify-between gap-2 rounded-2xl border border-pale-pink/18 bg-blush-canvas/[0.08] px-3.5 py-2 text-left backdrop-blur-sm transition-colors active:bg-blush-canvas/[0.14]"
          >
            <div className="flex min-w-0 items-center gap-2">
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${
                  isBudgetLow
                    ? "bg-[#FF94A8] shadow-[0_0_8px_rgba(255,148,168,0.85)]"
                    : "bg-[#8DE0B4] shadow-[0_0_8px_rgba(141,224,180,0.75)]"
                }`}
              />
              <span className="truncate text-xs text-pale-pink/85 tabular-nums">
                Sisa Modal{" "}
                <strong
                  className={`font-semibold ${
                    remainingBudget < 0 ? "text-[#FFB3C1]" : "text-blush-canvas"
                  }`}
                >
                  {formatIDR(remainingBudget)}
                </strong>{" "}
                <span className="text-pale-pink/65">({usagePercent}%)</span>
              </span>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-piggy-pink">
              Atur Modal
              <SlidersHorizontal className="h-3 w-3" strokeWidth={2.2} />
            </span>
          </m.button>

          {/* Editorial Italic Quote Footer */}
          {profile.quoteText && (
            <div className="relative z-10 mt-2.5 flex flex-col items-center gap-1 pt-0.5">
              <BotanicalDivider className="h-2.5 w-14 text-piggy-pink/60" />
              <p className="max-w-full truncate text-center font-serif text-[14.5px] italic tracking-wide text-pale-pink/85">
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
