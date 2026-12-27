"use client";

import { useEffect, useRef, useState } from "react";

type NumberTickerProps = {
  value: number;
  showPlus?: boolean;
  durationMs?: number;
  className?: string;
};

const idrFormatter = new Intl.NumberFormat("id-ID");

function formatIdrValue(value: number, showPlus: boolean): string {
  const safe = Number.isFinite(value) ? Math.round(value) : 0;
  if (safe < 0) {
    return `-Rp${idrFormatter.format(Math.abs(safe))}`;
  }
  const prefix = showPlus && safe > 0 ? "+" : "";
  return `${prefix}Rp${idrFormatter.format(safe)}`;
}

/**
 * Lightweight zero-dependency IDR number ticker using rAF cubic ease-out (~240ms).
 * Initializes directly at `value` on first render (zero SSR hydration mismatch)
 * and skips interpolation automatically when `prefers-reduced-motion: reduce` is active.
 */
export function NumberTicker({
  value,
  showPlus = false,
  durationMs = 240,
  className = "",
}: NumberTickerProps) {
  const safeTarget = Number.isFinite(value) ? Math.round(value) : 0;
  const [displayValue, setDisplayValue] = useState<number>(safeTarget);
  const currentRef = useRef<number>(safeTarget);

  useEffect(() => {
    const startVal = currentRef.current;
    if (startVal === safeTarget) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced || durationMs <= 0) {
      currentRef.current = safeTarget;
      setDisplayValue(safeTarget);
      return;
    }

    let rafId = 0;
    const startTime = performance.now();
    const delta = safeTarget - startVal;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      // Cubic ease-out: 1 - (1 - t)^3
      const eased = 1 - Math.pow(1 - t, 3);
      const next = Math.round(startVal + delta * eased);

      if (next !== currentRef.current) {
        currentRef.current = next;
        setDisplayValue(next);
      }

      if (t < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        currentRef.current = safeTarget;
        setDisplayValue(safeTarget);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [safeTarget, durationMs]);

  return (
    <span className={`tabular-nums ${className}`}>
      {formatIdrValue(displayValue, showPlus)}
    </span>
  );
}
