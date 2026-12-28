"use client";

import {
  AnimatePresence,
  m,
  useDragControls,
  useReducedMotion,
  type PanInfo,
} from "framer-motion";
import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useDockVisibility } from "./DockVisibilityContext";

type BottomSheetProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  closeOnBackdrop?: boolean;
  swipeToDismiss?: boolean;
  children: React.ReactNode;
};

export function BottomSheet({
  open,
  onClose,
  title,
  subtitle,
  closeOnBackdrop = false,
  swipeToDismiss = false,
  children,
}: BottomSheetProps) {
  const [mounted, setMounted] = useState(false);
  const [isNudging, setIsNudging] = useState(false);
  const [highlightClose, setHighlightClose] = useState(false);
  const nudgeTimerRef = useRef<number | null>(null);
  const closeHintTimerRef = useRef<number | null>(null);
  const prefersReducedMotion = useReducedMotion();
  const dragControls = useDragControls();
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

  const handleDragEnd = (
    _event: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo,
  ) => {
    if (!swipeToDismiss) return;
    if (info.offset.y > 90 || info.velocity.y > 420) {
      onClose();
    }
  };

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
          key="sheet-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[999] flex items-end justify-center bg-[#1F1518]/55 px-2.5 pb-2.5 backdrop-blur-md"
          onClick={handleBackdropClick}
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          <m.div
            key="sheet-panel"
            drag={swipeToDismiss ? "y" : false}
            dragControls={dragControls}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.08, bottom: 0.65 }}
            onDragEnd={handleDragEnd}
            initial={{ y: 48, opacity: 0.7, scale: 0.985 }}
            animate={{
              y: 0,
              opacity: 1,
              scale: isNudging ? 1.015 : 1,
            }}
            exit={{ y: 64, opacity: 0, scale: 0.98 }}
            transition={{
              type: "spring",
              stiffness: isNudging ? 540 : 430,
              damping: isNudging ? 26 : 38,
              mass: 0.9,
            }}
            className="surface-modal max-h-[86dvh] w-full max-w-md overflow-y-auto rounded-[30px] px-5 pb-[calc(1.4rem+env(safe-area-inset-bottom))] pt-2.5 will-change-transform"
            onClick={(event) => event.stopPropagation()}
          >
            <div
              onPointerDown={(event) => {
                if (swipeToDismiss) {
                  dragControls.start(event);
                }
              }}
              className={`${swipeToDismiss ? "touch-none cursor-grab active:cursor-grabbing" : ""} pb-3 pt-1`}
            >
              <div className="mx-auto mb-3.5 h-1.5 w-11 rounded-full bg-rose-gold/45" />

              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="font-serif text-[26px] font-semibold leading-tight text-burgundy-dark">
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
                  onPointerDown={(event) => event.stopPropagation()}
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
            </div>

            {children}
          </m.div>
        </m.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
