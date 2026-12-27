"use client";

import { AnimatePresence, m, useReducedMotion } from "framer-motion";
import { ChevronDown } from "lucide-react";
import { useState } from "react";

type HomeArchiveStackProps<T> = {
  items: T[];
  getKey: (item: T) => string | number;
  renderItem: (item: T, index: number) => React.ReactNode;
  emptyState: React.ReactNode;
  stackLabel?: string;
};

export function HomeArchiveStack<T>({
  items,
  getKey,
  renderItem,
  emptyState,
  stackLabel = "arsip",
}: HomeArchiveStackProps<T>) {
  const [expanded, setExpanded] = useState(false);
  const prefersReducedMotion = useReducedMotion();

  if (items.length === 0) {
    return (
      <div className="surface-ceramic overflow-hidden rounded-[26px]">
        {emptyState}
      </div>
    );
  }

  if (items.length === 1) {
    return (
      <div className="surface-ceramic overflow-hidden rounded-[26px]">
        <ul>
          <li key={getKey(items[0])}>{renderItem(items[0], 0)}</li>
        </ul>
      </div>
    );
  }

  const remainingCount = items.length - 1;

  return (
    <div className="relative">
      {!expanded ? (
        <div>
          {/* Layered paper-deck stack */}
          <div className="relative pb-3.5">
            {/* Back deck card (depth 2) */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 z-0 h-10 origin-bottom scale-[0.94] rounded-[24px] border border-pale-pink/85 bg-blush-canvas/95 shadow-[0_6px_16px_-10px_rgba(var(--theme-primary-rgb),0.22)]"
            />
            {/* Middle deck card (depth 1) */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-1.5 z-10 h-11 origin-bottom scale-[0.97] rounded-[25px] border border-pale-pink bg-card-white/95 shadow-[0_8px_18px_-10px_rgba(var(--theme-primary-rgb),0.18)]"
            />
            {/* Front featured item card */}
            <div className="surface-ceramic relative z-20 overflow-hidden rounded-[26px]">
              <ul>
                <li key={getKey(items[0])}>{renderItem(items[0], 0)}</li>
              </ul>
            </div>
          </div>

          {/* Interactive expand strip */}
          <div className="mt-1.5 flex justify-center">
            <button
              type="button"
              onClick={() => setExpanded(true)}
              aria-expanded={false}
              aria-label={`Buka ${stackLabel}, ${remainingCount} item lainnya`}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-pale-pink bg-card-white/95 px-3.5 py-1.5 text-[11.5px] font-semibold text-burgundy shadow-[0_4px_12px_-6px_rgba(var(--theme-primary-rgb),0.20)] transition-transform duration-150 hover:border-rose-gold/70 active:scale-[0.97]"
            >
              <span>Buka arsip (+{remainingCount} lainnya)</span>
              <ChevronDown
                className="h-3.5 w-3.5 transition-transform duration-200"
                strokeWidth={2.3}
              />
            </button>
          </div>
        </div>
      ) : (
        <div className="surface-ceramic overflow-hidden rounded-[26px]">
          <ul className="divide-y divide-burgundy/[0.07]">
            <li key={getKey(items[0])}>{renderItem(items[0], 0)}</li>
            <AnimatePresence initial={false}>
              {items.slice(1).map((item, idx) => (
                <m.li
                  key={getKey(item)}
                  initial={
                    prefersReducedMotion
                      ? { opacity: 1 }
                      : { opacity: 0, y: -6 }
                  }
                  animate={{ opacity: 1, y: 0 }}
                  exit={
                    prefersReducedMotion
                      ? { opacity: 0 }
                      : { opacity: 0, y: -4 }
                  }
                  transition={{
                    duration: prefersReducedMotion ? 0.08 : 0.2,
                    delay: prefersReducedMotion ? 0 : Math.min(idx * 0.035, 0.14),
                    ease: [0.22, 1, 0.36, 1],
                  }}
                >
                  {renderItem(item, idx + 1)}
                </m.li>
              ))}
            </AnimatePresence>
          </ul>

          <div className="border-t border-burgundy/[0.07] bg-blush-canvas/65 px-3 py-2 text-center">
            <button
              type="button"
              onClick={() => setExpanded(false)}
              aria-expanded={true}
              aria-label={`Lipat ${stackLabel}`}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-pale-pink bg-card-white px-3.5 py-1 text-[11.5px] font-semibold text-burgundy transition-transform duration-150 hover:border-rose-gold/70 active:scale-[0.97]"
            >
              <span>Lipat arsip</span>
              <ChevronDown
                className="h-3.5 w-3.5 rotate-180 transition-transform duration-200"
                strokeWidth={2.3}
              />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
