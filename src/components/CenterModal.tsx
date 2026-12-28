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
  elevated?: boolean;
  children: React.ReactNode;
};

export function CenterModal({
  open,
  onClose,
  title,
  subtitle,
  closeOnBackdrop = false,
  elevated = false,
  children,
}: CenterModalProps) {
  const [mounted, setMounted] = useState(false);
  const [isNudging, setIsNudging] = useState(false);
  const [highlightClose, setHighlightClose] = useState(false);
  const nudgeTimerRef = useRef<number | null>(null);
  const closeHintTimerRef = useRef<number | null>(null);
  const prefersReducedMotion = useReducedMotion();
  const { registerModal, isTopModal } = useDockVisibility();

  useEffect(() => {
    setMounted(true);
    return () => {
      if (nudgeTimerRef.current !== null) {
        window.clearTimeout(nudgeTimerRef.current);
      }
      if (closeHintTimerRef.current !== null) {
        window.clearTimeout(closeHintTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!open) {
      setIsNudging(false);
      setHighlightClose(false);
      return;
    }

    const { id, release } = registerModal();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && isTopModal(id)) {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      release();
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose, registerModal, isTopModal]);

  const handleBackdropClick = () => {
    if (closeOnBackdrop) {
      onClose();
      return;
    }
    if (closeHintTimerRef.current !== null) {
      window.clearTimeout(closeHintTimerRef.current);
    }
    setHighlightClose(true);
    closeHintTimerRef.current = window.setTimeout(() => {
      setHighlightClose(false);
      closeHintTimerRef.current = null;
    }, 450);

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
          className={`fixed inset-0 ${
            elevated ? "z-[1020]" : "z-[999]"
          } flex items-center justify-center bg-[#1F1518]/55 p-3 backdrop-blur-md sm:p-4`}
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
            className="surface-modal relative max-h-[88dvh] w-full max-w-[392px] overflow-y-auto rounded-[28px] p-4 will-change-transform sm:p-5"
            onClick={(event) => event.stopPropagation()}
          >
            {/* Specular top rim */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-10 top-0 h-[1.5px] rounded-full bg-gradient-to-r from-transparent via-white to-transparent"
            />

            <div className="mb-4 flex items-start justify-between gap-2.5 sm:gap-3">
              <div className="min-w-0">
                <h2 className="font-serif text-[22px] font-semibold leading-tight text-burgundy-dark sm:text-[25px]">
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
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-pale-pink bg-blush-canvas text-burgundy-dark transition-all duration-200 ${
                  highlightClose
                    ? "scale-110 ring-2 ring-[var(--theme-primary)]/45 motion-reduce:scale-100"
                    : ""
                }`}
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
