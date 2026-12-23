"use client";

import { m } from "framer-motion";
import { Pencil, SlidersHorizontal } from "lucide-react";
import { useEffect, useState } from "react";
import { formatCompactIDR, formatIDR } from "@/lib/format";
import {
  BudgetManagerSheet,
  EditNoteSheet,
  EditProfileSheet,
  type HeroProfile,
} from "./HeroSheets";

type PersonalHeroCardProps = {
  greeting: string;
  initialProfile: HeroProfile;
  initialBudgetName: string;
  initialAmount: number;
  totalSpent: number;
};

const SPRING_TAP = { type: "spring" as const, stiffness: 420, damping: 30 };
const DEFAULT_AVATAR = "/images/owner-avatar.jpg";
const FALLBACK_AVATAR = "/images/logo.png";

const RING_SIZE = 112;
const RING_STROKE = 6;
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export function PersonalHeroCard({
  greeting,
  initialProfile,
  initialBudgetName,
  initialAmount,
  totalSpent,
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
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        className="surface-card relative mb-4 overflow-hidden rounded-[28px] p-5"
        style={{
          backgroundImage:
            "radial-gradient(circle at 86% 24%, rgba(243, 215, 220, 0.72) 0%, rgba(255, 255, 255, 0) 58%)",
        }}
      >
        <div className="relative z-10 flex items-end justify-between gap-3">
          {/* Left column: greeting, displayName, Sisa Modal, Atur Modal CTA */}
          <div className="min-w-0 flex-1 pt-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-plum">
              {greeting}
            </p>

            <m.button
              type="button"
              whileTap={{ scale: 0.97 }}
              transition={SPRING_TAP}
              onClick={() => setProfileSheetOpen(true)}
              className="group mt-0.5 flex max-w-full items-center gap-1.5 text-left"
              aria-label="Edit nama dan foto profil"
            >
              <span className="truncate font-serif text-[32px] font-semibold leading-[1.08] tracking-tight text-burgundy-dark">
                {profile.displayName}
              </span>
              <Pencil
                className="mt-1 h-3.5 w-3.5 shrink-0 text-rose-gold/80 transition-colors group-hover:text-burgundy"
                strokeWidth={1.9}
              />
            </m.button>

            <p className="mt-1 truncate text-xs text-muted-plum">
              {profile.subtitle}
            </p>

            <div className="mt-5">
              <p className="text-[11px] font-medium text-muted-plum">
                Sisa Modal
              </p>
              <p
                className={`mt-0.5 text-[29px] font-bold leading-none tracking-tight tabular-nums ${
                  remainingBudget < 0 ? "text-danger-text" : "text-burgundy-dark"
                }`}
              >
                {formatIDR(remainingBudget)}
              </p>
            </div>

            <m.button
              type="button"
              whileTap={{ scale: 0.95 }}
              transition={SPRING_TAP}
              onClick={() => setBudgetSheetOpen(true)}
              className="mt-3.5 inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-rose-gold/45 bg-card-white/95 px-4 text-xs font-semibold text-burgundy shadow-sm transition-colors hover:bg-pale-pink/30"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" strokeWidth={2} />
              Atur Modal
            </m.button>
          </div>

          {/* Right column: IG/WA note bubble + 96px Avatar inside SVG ring + floating micro-pills */}
          <div className="relative flex w-[138px] shrink-0 flex-col items-center pb-3 pt-1">
            {/* Floating IG/WA-style note bubble */}
            <m.button
              type="button"
              whileTap={{ scale: 0.95 }}
              transition={SPRING_TAP}
              onClick={() => setNoteSheetOpen(true)}
              aria-label="Edit catatan hari ini"
              className="surface-pill animate-gentle-float relative z-20 mb-2 max-w-[138px] rounded-[18px] px-3 py-1.5 text-center"
            >
              <span
                className={`line-clamp-2 block text-[11px] font-medium leading-snug ${
                  profile.noteText
                    ? "text-burgundy-dark"
                    : "italic text-muted-plum/75"
                }`}
              >
                {profile.noteText || "Tulis catatan..."}
              </span>
              {/* Subtle speech bubble tail */}
              <span
                aria-hidden="true"
                className="absolute -bottom-1.5 left-1/2 h-2.5 w-2.5 -translate-x-1/2 rotate-45 rounded-[2px] border-b border-r border-rose-gold/30 bg-card-white"
              />
            </m.button>

            {/* 96px Avatar wrapped in animated SVG progress ring */}
            <div className="relative flex h-[112px] w-[112px] items-center justify-center">
              <svg
                width={RING_SIZE}
                height={RING_SIZE}
                viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`}
                className="-rotate-90"
                aria-hidden="true"
              >
                <circle
                  cx={RING_SIZE / 2}
                  cy={RING_SIZE / 2}
                  r={RING_RADIUS}
                  fill="none"
                  stroke="#F3D7DC"
                  strokeWidth={RING_STROKE}
                />
                <m.circle
                  cx={RING_SIZE / 2}
                  cy={RING_SIZE / 2}
                  r={RING_RADIUS}
                  fill="none"
                  stroke={isBudgetLow ? "#9E1C2E" : "#5B0F1B"}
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
                className="absolute h-[96px] w-[96px] overflow-hidden rounded-full border-2 border-card-white bg-blush-canvas shadow-sm"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={avatarSrc}
                  alt={`Foto profil ${profile.displayName}`}
                  onError={() => setAvatarFallback(true)}
                  className="h-full w-full object-cover"
                />
              </m.button>

              {/* Micro-pill: % terpakai */}
              <span
                className={`surface-pill animate-gentle-float-delayed absolute -left-4 top-3 z-20 rounded-full px-2 py-0.5 text-[10px] font-semibold tabular-nums ${
                  isBudgetLow ? "text-danger-text" : "text-burgundy"
                }`}
              >
                {usagePercent}% terpakai
              </span>

              {/* Micro-pill: Modal compact */}
              <span className="surface-pill animate-gentle-float absolute -bottom-2 right-0 z-20 rounded-full px-2.5 py-0.5 text-[10px] font-semibold text-burgundy-dark tabular-nums">
                Modal {formatCompactIDR(budget.initialAmount)}
              </span>
            </div>
          </div>
        </div>

        {/* Footer quote strip */}
        {profile.quoteText && (
          <div className="relative z-10 mt-4 border-t border-pale-pink/75 pt-3">
            <p className="truncate text-center font-serif text-[15px] italic text-muted-plum">
              &ldquo;{profile.quoteText}&rdquo;
            </p>
          </div>
        )}
      </m.section>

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
