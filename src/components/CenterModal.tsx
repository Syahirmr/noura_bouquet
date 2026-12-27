"use client";

import { AnimatePresence, m, useReducedMotion } from "framer-motion";
import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useDockVisibility } from "./DockVisibilityContext";

type CenterModalProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  closeOnBackdrop?: boolean;
  children: React.ReactNode;
};

export function CenterModal({
  open,
  onClose,
  title,
  subtitle,
  closeOnBackdrop = false,
  children,
}: CenterModalProps) {
  const [mounted, setMounted] = useState(false);
  const [isNudging, setIsNudging] = useState(false);
  const nudgeTimerRef = useRef<number | null>(null);
  const prefersReducedMotion = useReducedMotion();
  const { registerSheetOpen } = useDockVisibility();

  useEffect(() => {
    setMounted(true);
    return () => {
      if (nudgeTimerRef.current !== null) {
        window.clearTimeout(nudgeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!open) {
      setIsNudging(false);
      return;
    }

    const releaseDock = registerSheetOpen();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      releaseDock();
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose, registerSheetOpen]);

  const handleBackdropClick = () => {
    if (closeOnBackdrop) {
      onClose();
      return;
    }
    if (prefersReducedMotion) return;
    if (nudgeTimerRef.current !== null) {
      window.clearTimeout(nudgeTimerRef.current);
    }
    setIsNudging(true);
    nudgeTimerRef.current = window.setTimeout(() => {
      setIsNudging(false);
      nudgeTimerRef.current = null;
    }, 180);
  };

  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <m.div
          key="center-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[999] flex items-center justify-center bg-[#1F1518]/55 p-4 backdrop-blur-md"
          onClick={handleBackdropClick}
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          <m.div
            key="center-modal-panel"
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{
              opacity: 1,
              scale: isNudging ? 1.015 : 1,
              y: 0,
            }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{
              type: "spring",
              stiffness: isNudging ? 560 : 460,
              damping: isNudging ? 26 : 38,
              mass: 0.9,
            }}
            className="surface-modal relative max-h-[84dvh] w-full max-w-[392px] overflow-y-auto rounded-[28px] p-5 will-change-transform"
            onClick={(event) => event.stopPropagation()}
          >
            {/* Specular top rim */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-10 top-0 h-[1.5px] rounded-full bg-gradient-to-r from-transparent via-white to-transparent"
            />

            <div className="mb-4 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-serif text-[25px] font-semibold leading-tight text-burgundy-dark">
                  {title}
                </h2>
                {subtitle && (
                  <p className="mt-0.5 text-xs text-muted-plum">{subtitle}</p>
                )}
              </div>
              <m.button
                type="button"
                whileTap={{ scale: 0.92 }}
                transition={{ type: "spring", stiffness: 420, damping: 30 }}
                onClick={onClose}
                aria-label={`Tutup ${title}`}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-pale-pink bg-blush-canvas text-burgundy-dark"
              >
                <X className="h-5 w-5" strokeWidth={1.8} />
              </m.button>
            </div>

            {children}
          </m.div>
        </m.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
