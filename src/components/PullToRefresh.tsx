"use client";

import { useReducedMotion } from "framer-motion";
import { Loader2, RefreshCw } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useDockVisibility } from "./DockVisibilityContext";

const MAX_PULL_PX = 64;
const TRIGGER_THRESHOLD_PX = 52;
const REFRESH_SETTLE_MS = 550;

function hasScrolledAncestor(target: EventTarget | null): boolean {
  let el = target instanceof HTMLElement ? target : null;
  while (el && el !== document.body && el !== document.documentElement) {
    if (el.scrollTop > 0) return true;
    el = el.parentElement;
  }
  return false;
}

export function PullToRefresh() {
  const pathname = usePathname();
  const router = useRouter();
  const prefersReducedMotion = useReducedMotion();
  const { activeModalCount } = useDockVisibility();

  const [pullPx, setPullPx] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const modalCountRef = useRef(activeModalCount);
  const refreshingRef = useRef(refreshing);
  const startXRef = useRef(0);
  const startYRef = useRef(0);
  const trackingRef = useRef(false);
  const pullRef = useRef(0);
  const settleTimerRef = useRef<number | null>(null);

  const isExcludedRoute =
    pathname === "/pin" ||
    pathname.startsWith("/pin/") ||
    pathname === "/offline";

  useEffect(() => {
    modalCountRef.current = activeModalCount;
    // Immediately cancel any active pull if a modal/sheet opens
    if (activeModalCount > 0 && trackingRef.current) {
      trackingRef.current = false;
      pullRef.current = 0;
      setPullPx(0);
    }
  }, [activeModalCount]);

  useEffect(() => {
    refreshingRef.current = refreshing;
  }, [refreshing]);

  useEffect(() => {
    if (isExcludedRoute) {
      trackingRef.current = false;
      pullRef.current = 0;
      setPullPx(0);
      return;
    }

    const handleTouchStart = (event: TouchEvent) => {
      if (event.touches.length !== 1) return;
      if (modalCountRef.current > 0 || refreshingRef.current) return;
      if (window.scrollY > 0) return;
      if (hasScrolledAncestor(event.target)) return;

      const touch = event.touches[0];
      startXRef.current = touch.clientX;
      startYRef.current = touch.clientY;
      trackingRef.current = true;
      pullRef.current = 0;
    };

    const handleTouchMove = (event: TouchEvent) => {
      if (!trackingRef.current) return;
      if (modalCountRef.current > 0 || window.scrollY > 0) {
        trackingRef.current = false;
        pullRef.current = 0;
        setPullPx(0);
        return;
      }

      const touch = event.touches[0];
      if (!touch) return;
      const dx = touch.clientX - startXRef.current;
      const dy = touch.clientY - startYRef.current;

      // Disengage immediately on upward scroll or horizontal swipe (e.g. filter rails)
      if (dy <= 0 || Math.abs(dx) > dy * 0.85) {
        if (pullRef.current !== 0) {
          pullRef.current = 0;
          setPullPx(0);
        }
        if (Math.abs(dx) > 12 || dy < -6) {
          trackingRef.current = false;
        }
        return;
      }

      // Smooth rubber-band damping capped at MAX_PULL_PX
      const damped = Math.min(MAX_PULL_PX, Math.round(dy * 0.44));
      if (damped !== pullRef.current) {
        pullRef.current = damped;
        setPullPx(damped);
      }
    };

    const handleTouchEnd = () => {
      if (!trackingRef.current) return;
      trackingRef.current = false;
      const finalPull = pullRef.current;

      if (
        finalPull >= TRIGGER_THRESHOLD_PX &&
        modalCountRef.current === 0 &&
        window.scrollY <= 0
      ) {
        setRefreshing(true);
        setPullPx(TRIGGER_THRESHOLD_PX);
        pullRef.current = TRIGGER_THRESHOLD_PX;
        router.refresh();

        if (settleTimerRef.current !== null) {
          window.clearTimeout(settleTimerRef.current);
        }
        const settleDelay = prefersReducedMotion ? 160 : REFRESH_SETTLE_MS;
        settleTimerRef.current = window.setTimeout(() => {
          setRefreshing(false);
          setPullPx(0);
          pullRef.current = 0;
          settleTimerRef.current = null;
        }, settleDelay);
      } else {
        pullRef.current = 0;
        setPullPx(0);
      }
    };

    window.addEventListener("touchstart", handleTouchStart, { passive: true });
    window.addEventListener("touchmove", handleTouchMove, { passive: true });
    window.addEventListener("touchend", handleTouchEnd, { passive: true });
    window.addEventListener("touchcancel", handleTouchEnd, { passive: true });

    return () => {
      window.removeEventListener("touchstart", handleTouchStart);
      window.removeEventListener("touchmove", handleTouchMove);
      window.removeEventListener("touchend", handleTouchEnd);
      window.removeEventListener("touchcancel", handleTouchEnd);
      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current);
      }
    };
  }, [isExcludedRoute, prefersReducedMotion, router]);

  if (isExcludedRoute || activeModalCount > 0 || (pullPx <= 6 && !refreshing)) {
    return null;
  }

  const isReady = pullPx >= TRIGGER_THRESHOLD_PX;
  const progress = Math.min(1, pullPx / TRIGGER_THRESHOLD_PX);
  const label = refreshing
    ? "Menyegarkan..."
    : isReady
      ? "Lepas untuk segarkan"
      : "Tarik untuk segarkan";

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-[calc(0.65rem+env(safe-area-inset-top))] z-[80] flex justify-center px-4"
    >
      <div
        style={{
          transform: prefersReducedMotion
            ? "translate3d(0, 8px, 0)"
            : `translate3d(0, ${Math.max(0, pullPx - 18)}px, 0) scale(${0.92 + progress * 0.08})`,
          opacity: refreshing ? 1 : Math.min(1, progress * 1.15),
        }}
        className="surface-modal inline-flex items-center gap-2 rounded-full border border-pale-pink px-3.5 py-1.5 text-[11.5px] font-semibold text-burgundy shadow-md transition-[transform,opacity] duration-150 motion-reduce:transition-none"
      >
        {refreshing ? (
          <Loader2
            className="h-3.5 w-3.5 animate-spin text-burgundy motion-reduce:animate-none"
            strokeWidth={2.3}
          />
        ) : (
          <RefreshCw
            className="h-3.5 w-3.5 text-burgundy transition-transform duration-150"
            strokeWidth={2.2}
            style={{
              transform: prefersReducedMotion
                ? undefined
                : `rotate(${Math.round(progress * 180)}deg)`,
            }}
          />
        )}
        <span>{label}</span>
      </div>
    </div>
  );
}
