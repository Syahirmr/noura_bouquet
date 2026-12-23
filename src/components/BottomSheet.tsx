"use client";

import { AnimatePresence, m } from "framer-motion";
import { X } from "lucide-react";
import { useEffect } from "react";

type BottomSheetProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
};

export function BottomSheet({
  open,
  onClose,
  title,
  subtitle,
  children,
}: BottomSheetProps) {
  useEffect(() => {
    if (!open) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <m.div
          key="sheet-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex items-end justify-center bg-burgundy-dark/28 px-2 pb-2 backdrop-blur-[3px]"
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          <m.div
            key="sheet-panel"
            initial={{ y: 44, opacity: 0.6, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 48, opacity: 0, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 380, damping: 32 }}
            className="surface-card max-h-[88dvh] w-full max-w-md overflow-y-auto rounded-[28px] px-5 pb-[calc(1.4rem+env(safe-area-inset-bottom))] pt-3"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mx-auto mb-3.5 h-1 w-10 rounded-full bg-pale-pink" />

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
                whileTap={{ scale: 0.93 }}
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
    </AnimatePresence>
  );
}
