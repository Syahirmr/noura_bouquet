"use client";

import {
  AnimatePresence,
  m,
  useReducedMotion,
  type PanInfo,
} from "framer-motion";
import { AlertTriangle, CheckCircle2, Sparkles, X } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

export type SwipeToastTone = "emerald" | "theme" | "warning" | "danger";

type SwipeToastProps = {
  message: string | null;
  tone?: SwipeToastTone;
  onDismiss: () => void;
  durationMs?: number;
};

const TONE_CLASSES: Record<
  SwipeToastTone,
  { container: string; icon: string }
> = {
  emerald: {
    container: "border-profit-text/25 bg-card-white text-burgundy-dark",
    icon: "bg-profit-bg text-profit-text",
  },
  theme: {
    container: "border-rose-gold/45 bg-card-white text-burgundy-dark",
    icon: "bg-pale-pink/70 text-burgundy",
  },
  warning: {
    container: "border-amber-400/45 bg-card-white text-burgundy-dark",
    icon: "bg-amber-100 text-amber-800",
  },
  danger: {
    container: "border-danger-text/25 bg-card-white text-danger-text",
    icon: "bg-danger-bg text-danger-text",
  },
};

export function SwipeToast({
  message,
  tone = "emerald",
  onDismiss,
  durationMs = 3400,
}: SwipeToastProps) {
  const [mounted, setMounted] = useState(false);
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!message || durationMs <= 0) return;
    const timer = window.setTimeout(() => {
      onDismiss();
    }, durationMs);
    return () => window.clearTimeout(timer);
  }, [message, durationMs, onDismiss]);

  if (!mounted) return null;

  const classes = TONE_CLASSES[tone];

  const handleDragEnd = (
    _event: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo,
  ) => {
    if (Math.abs(info.offset.x) > 72 || Math.abs(info.velocity.x) > 380) {
      onDismiss();
    }
  };

  return createPortal(
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-[calc(0.8rem+env(safe-area-inset-top))] z-[1010] flex justify-center px-4"
    >
      <AnimatePresence>
        {message && (
          <m.div
            key={message}
            role="status"
            drag={prefersReducedMotion ? false : "x"}
            dragSnapToOrigin={true}
            dragElastic={0.4}
            onDragEnd={handleDragEnd}
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: -14, scale: 0.95 }
            }
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: -10, scale: 0.96 }
            }
            transition={{
              type: "spring",
              stiffness: 440,
              damping: 32,
            }}
            className={`surface-modal pointer-events-auto flex w-full max-w-[388px] cursor-grab items-center gap-2.5 rounded-2xl border px-3.5 py-2.5 shadow-lg active:cursor-grabbing ${classes.container}`}
          >
            <span
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-xl ${classes.icon}`}
            >
              {tone === "emerald" ? (
                <CheckCircle2 className="h-4 w-4" strokeWidth={2.2} />
              ) : tone === "theme" ? (
                <Sparkles className="h-4 w-4" strokeWidth={2.1} />
              ) : (
                <AlertTriangle className="h-4 w-4" strokeWidth={2.2} />
              )}
            </span>

            <p className="min-w-0 flex-1 text-xs font-semibold leading-snug">
              {message}
            </p>

            <button
              type="button"
              onClick={onDismiss}
              aria-label="Tutup notifikasi"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-muted-plum transition-colors hover:bg-pale-pink/40 active:scale-95"
            >
              <X className="h-3.5 w-3.5" strokeWidth={2.2} />
            </button>
          </m.div>
        )}
      </AnimatePresence>
    </div>,
    document.body,
  );
}
