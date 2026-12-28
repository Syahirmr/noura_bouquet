"use client";

import { AnimatePresence, m, useReducedMotion } from "framer-motion";
import {
  Calculator,
  ClipboardList,
  Home,
  Package,
  Plus,
  ReceiptText,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useKeyboardOpen } from "@/hooks/useKeyboardOpen";
import { useDockVisibility } from "./DockVisibilityContext";
import { useNavDirection } from "./NavDirectionContext";

type NavItem = {
  href: string;
  label: string;
  icon: typeof Home;
};

const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Beranda", icon: Home },
  { href: "/expenses", label: "Belanja", icon: ReceiptText },
  { href: "/materials", label: "Stok", icon: Package },
  { href: "/orders", label: "Order", icon: ClipboardList },
];

type SpeedDialAction = {
  id: string;
  label: string;
  badge?: string;
  icon: typeof Home;
  href?: string;
  onAction?: "order" | "expense" | "calc" | "material";
};

// Ordered top-to-bottom so the most frequent daily actions sit nearest the + thumb
const SPEED_DIAL_ACTIONS: SpeedDialAction[] = [
  {
    id: "material",
    label: "Tambah Stok",
    icon: Package,
    onAction: "material",
  },
  {
    id: "calc",
    label: "Kalkulator Harga",
    icon: Calculator,
    onAction: "calc",
  },
  {
    id: "expense",
    label: "Catat Belanja",
    icon: ReceiptText,
    onAction: "expense",
  },
  {
    id: "order",
    label: "Catat Order",
    icon: ClipboardList,
    onAction: "order",
  },
];

const DOCK_SPRING = {
  type: "spring" as const,
  stiffness: 390,
  damping: 30,
  mass: 0.85,
};

const TAP_SPRING = {
  type: "spring" as const,
  stiffness: 430,
  damping: 28,
};

const SVG_WIDTH = 1200;
const SVG_CENTER_X = 600;
const DOCK_HEIGHT = 66;
const ORB_SIZE = 46;

export function BottomNav() {
  const pathname = usePathname();
  const router = useRouter();
  const [railOpen, setRailOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const dockRef = useRef<HTMLDivElement | null>(null);
  const [dockWidth, setDockWidth] = useState(304);

  const isExcludedRoute =
    pathname === "/pin" ||
    pathname.startsWith("/pin/") ||
    pathname === "/offline";

  const isKeyboardOpen = useKeyboardOpen();
  const prefersReducedMotion = useReducedMotion();
  const { openSheetCount } = useDockVisibility();
  const { prepareNavigation } = useNavDirection();
  const isDockHidden = isKeyboardOpen || openSheetCount > 0;

  useEffect(() => {
    setMounted(true);
  }, []);

  // Clear optimistic pending tab once route commit finishes
  useEffect(() => {
    setPendingHref(null);
  }, [pathname]);

  // Collapse speed-dial rail on route change, keyboard open, or modal open
  useEffect(() => {
    setRailOpen(false);
  }, [pathname, isKeyboardOpen, openSheetCount]);

  // Escape key dismiss for speed-dial rail
  useEffect(() => {
    if (!railOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setRailOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [railOpen]);

  // Measure left 4-tab pill width cleanly across all mobile viewports
  useEffect(() => {
    if (!mounted || isExcludedRoute) return;
    const el = dockRef.current;
    if (!el) return;

    const updateWidth = () => {
      const nextWidth = el.getBoundingClientRect().width;
      if (nextWidth > 0) {
        setDockWidth(nextWidth);
      }
    };

    updateWidth();

    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", updateWidth);
      return () => window.removeEventListener("resize", updateWidth);
    }

    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);
    return () => observer.disconnect();
  }, [mounted, isExcludedRoute]);

  const handleSpeedAction = useCallback(
    (action: SpeedDialAction) => {
      setRailOpen(false);
      if (action.onAction === "order") {
        if (pathname === "/orders") {
          window.dispatchEvent(new CustomEvent("noura:open-order"));
        } else {
          setPendingHref("/orders");
          prepareNavigation("/orders");
          router.push("/orders?new=1");
        }
        return;
      }

      if (action.onAction === "expense") {
        if (pathname === "/expenses") {
          window.dispatchEvent(new CustomEvent("noura:open-expense"));
        } else {
          setPendingHref("/expenses");
          prepareNavigation("/expenses");
          router.push("/expenses?new=1");
        }
        return;
      }

      if (action.onAction === "calc") {
        if (pathname === "/orders") {
          window.dispatchEvent(new CustomEvent("noura:open-calc"));
        } else {
          setPendingHref("/orders");
          prepareNavigation("/orders");
          router.push("/orders?calc=1");
        }
        return;
      }

      if (action.onAction === "material") {
        if (pathname === "/materials") {
          window.dispatchEvent(new CustomEvent("noura:open-material"));
        } else {
          setPendingHref("/materials");
          prepareNavigation("/materials");
          router.push("/materials?new=1");
        }
        return;
      }

      if (action.href) {
        const cleanHref = action.href.split("?")[0] || "/";
        if (cleanHref !== pathname) {
          setPendingHref(cleanHref);
        }
        prepareNavigation(action.href);
        router.push(action.href);
      }
    },
    [pathname, prepareNavigation, router],
  );

  const effectivePath = pendingHref ?? pathname;
  const activeIndexRaw = NAV_ITEMS.findIndex((item) =>
    item.href === "/"
      ? effectivePath === "/"
      : effectivePath.startsWith(item.href),
  );
  const activeIndex = activeIndexRaw === -1 ? 0 : activeIndexRaw;
  const activeTab = NAV_ITEMS[activeIndex];
  const ActiveIcon = activeTab.icon;

  const colWidth = dockWidth / NAV_ITEMS.length;
  const activeCenterX = (activeIndex + 0.5) * colWidth;

  if (!mounted || isExcludedRoute) return null;

  return createPortal(
    <>
      {/* Layer 90: Speed-Dial Dim Backdrop (portaled sibling below z-[100] Dock & Rail) */}
      <AnimatePresence>
        {railOpen && !isDockHidden && (
          <m.div
            key="speed-dial-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => setRailOpen(false)}
            aria-hidden="true"
            className="fixed inset-0 z-[90] bg-[#1F1518]/45 backdrop-blur-[3px]"
          />
        )}
      </AnimatePresence>

      {/* Layer 100: Split Curved-Notch Dock + Expanding Frosted Vertical Glass Speed-Dial Rail */}
      <m.nav
        aria-label="Navigasi utama"
        aria-hidden={isDockHidden}
        initial={false}
        animate={{
          y: isDockHidden ? 132 : 0,
          opacity: isDockHidden ? 0 : 1,
        }}
        transition={{ type: "spring", stiffness: 360, damping: 32 }}
        className="pointer-events-none fixed inset-x-0 bottom-0 z-[100] flex justify-center px-4 pb-[calc(0.85rem+env(safe-area-inset-bottom))] pt-4 will-change-transform"
      >
        <div
          className={`flex w-full max-w-[416px] items-center gap-3 ${
            isDockHidden ? "pointer-events-none" : "pointer-events-auto"
          }`}
        >
          {/* Left/Main 4-Tab Curved-Notch Dark Burgundy Dock */}
          <div ref={dockRef} className="relative h-[66px] flex-1">
            {/* Concave U-Notch Sliding SVG with silhouette-matched drop shadow */}
            <div className="dock-shadow pointer-events-none absolute inset-0">
              <div className="h-full w-full overflow-hidden rounded-[26px]">
                <m.svg
                  width={SVG_WIDTH}
                  height={DOCK_HEIGHT}
                  viewBox={`0 0 ${SVG_WIDTH} ${DOCK_HEIGHT}`}
                  initial={false}
                  animate={{ x: activeCenterX - SVG_CENTER_X }}
                  transition={DOCK_SPRING}
                  className="block h-[66px] w-[1200px] will-change-transform"
                >
                  <defs>
                    <linearGradient
                      id="nouraDockVelvet"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="0%"
                        style={{ stopColor: "var(--theme-secondary)" }}
                      />
                      <stop
                        offset="52%"
                        style={{ stopColor: "var(--theme-primary)" }}
                      />
                      <stop
                        offset="100%"
                        style={{
                          stopColor:
                            "color-mix(in srgb, var(--theme-primary) 72%, #12080A)",
                        }}
                      />
                    </linearGradient>
                  </defs>
                  <path
                    d="M 0 0 L 554 0 C 568 0 570 41 600 41 C 630 41 632 0 646 0 L 1200 0 L 1200 66 L 0 66 Z"
                    fill="url(#nouraDockVelvet)"
                  />
                  <path
                    d="M 0 0.75 L 554 0.75 C 568 0.75 570 41.75 600 41.75 C 630 41.75 632 0.75 646 0.75 L 1200 0.75"
                    fill="none"
                    stroke="rgba(255, 255, 255, 0.24)"
                    strokeWidth="1.2"
                  />
                </m.svg>
              </div>
            </div>

            {/* Floating Luminous Active Orb nested smoothly above the concave cradle */}
            <m.div
              aria-hidden="true"
              initial={false}
              animate={{ x: activeCenterX - ORB_SIZE / 2 }}
              transition={DOCK_SPRING}
              className="surface-orb pointer-events-none absolute -top-[13px] left-0 z-20 flex h-[46px] w-[46px] items-center justify-center rounded-full text-burgundy-dark will-change-transform"
            >
              <m.span
                key={activeTab.href}
                initial={{ scale: 0.78, opacity: 0.45 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: "spring", stiffness: 460, damping: 24 }}
                className="flex items-center justify-center"
              >
                <ActiveIcon className="h-[20px] w-[20px]" strokeWidth={2.2} />
              </m.span>
            </m.div>

            {/* 4 Interactive Tab Columns — optically centered inactive items + anchored active label */}
            <div className="relative z-30 grid h-full grid-cols-4">
              {NAV_ITEMS.map((item, idx) => {
                const Icon = item.icon;
                const active = idx === activeIndex;

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch={true}
                    tabIndex={isDockHidden ? -1 : 0}
                    aria-current={active ? "page" : undefined}
                    onClick={() => {
                      setRailOpen(false);
                      if (item.href !== pathname) {
                        setPendingHref(item.href);
                      }
                      prepareNavigation(item.href);
                    }}
                    className="group relative flex h-full min-h-[44px] flex-col items-center justify-center"
                  >
                    {active ? (
                      <span className="absolute bottom-[7px] text-[10px] font-semibold leading-none tracking-wide text-[var(--theme-on-primary)]">
                        {item.label}
                      </span>
                    ) : (
                      <div className="flex flex-col items-center justify-center gap-1 transition-transform duration-150 group-active:scale-90">
                        <Icon
                          className="h-[19px] w-[19px] text-[var(--theme-on-primary)]/70 transition-colors group-hover:text-[var(--theme-on-primary)]"
                          strokeWidth={1.8}
                        />
                        <span className="text-[10px] font-medium leading-none tracking-wide text-[var(--theme-on-primary)]/65">
                          {item.label}
                        </span>
                      </div>
                    )}
                  </Link>
                );
              })}
            </div>
          </div>

          {/* Right: Dedicated Circular + Orb & Expanding Frosted Vertical Glass Speed-Dial Rail */}
          <div className="relative flex shrink-0 items-center justify-center">
            <AnimatePresence>
              {railOpen && !isDockHidden && (
                <m.div
                  key="speed-dial-rail"
                  role="menu"
                  aria-label="Aksi cepat"
                  initial={{ opacity: 0, scale: 0.9, y: 14 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.92, y: 10 }}
                  transition={{ type: "spring", stiffness: 420, damping: 28 }}
                  style={{ transformOrigin: "bottom right" }}
                  className="pointer-events-none absolute bottom-[78px] right-0 z-[100] flex max-w-[calc(100vw-2rem)] flex-col items-end"
                >
                  {/* Vertical smoked frosted glass rail directly aligned above + */}
                  <div className="relative flex flex-col items-end gap-2">
                    {/* Continuous translucent vertical capsule backdrop behind the 4 circular icon wells */}
                    <div
                      aria-hidden="true"
                      className="surface-speed-rail pointer-events-none absolute -inset-y-2 right-0 w-[56px] rounded-full backdrop-blur-xl"
                    />

                    {SPEED_DIAL_ACTIONS.map((action, index) => {
                      const Icon = action.icon;
                      // Stagger upward from the bottom action closest to the + button
                      const reverseIdx = SPEED_DIAL_ACTIONS.length - 1 - index;
                      return (
                        <m.button
                          key={action.id}
                          type="button"
                          role="menuitem"
                          initial={{ opacity: 0, y: 12, scale: 0.92 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: 8, scale: 0.94 }}
                          transition={{
                            type: "spring",
                            stiffness: 440,
                            damping: 28,
                            delay: prefersReducedMotion ? 0 : reverseIdx * 0.03,
                          }}
                          whileTap={{ scale: 0.96 }}
                          onClick={() => handleSpeedAction(action)}
                          className="pointer-events-auto relative z-10 flex min-h-[44px] items-center gap-3 pr-[6px]"
                        >
                          {/* Crisp floating porcelain pill label to the LEFT of the icon well */}
                          <span className="surface-modal flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-2 text-xs font-semibold text-burgundy-dark">
                            <span>{action.label}</span>
                            {action.badge && (
                              <span className="rounded-full bg-piggy-pink/65 px-2 py-0.5 text-[10px] font-semibold text-burgundy">
                                {action.badge}
                              </span>
                            )}
                          </span>

                          {/* Luminous circular icon well seated cleanly inside the frosted glass rail */}
                          <span className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full border border-white/25 bg-white/15 text-[var(--theme-on-primary)] shadow-[inset_0_1px_0_rgba(255,255,255,0.28)] transition-colors hover:bg-white/25">
                            <Icon className="h-[19px] w-[19px]" strokeWidth={1.9} />
                          </span>
                        </m.button>
                      );
                    })}
                  </div>
                </m.div>
              )}
            </AnimatePresence>

            <m.button
              type="button"
              tabIndex={isDockHidden ? -1 : 0}
              whileTap={{ scale: 0.91 }}
              transition={TAP_SPRING}
              onClick={() => setRailOpen((prev) => !prev)}
              aria-expanded={railOpen}
              aria-haspopup="menu"
              aria-label={railOpen ? "Tutup aksi cepat" : "Buka aksi cepat"}
              className="surface-fab-orb relative z-[100] flex h-[56px] w-[56px] shrink-0 items-center justify-center rounded-full text-[var(--theme-on-primary)]"
            >
              <m.span
                animate={{ rotate: railOpen ? 45 : 0 }}
                transition={{ type: "spring", stiffness: 420, damping: 24 }}
                className="flex items-center justify-center"
              >
                <Plus className="h-6 w-6" strokeWidth={2.2} />
              </m.span>
            </m.button>
          </div>
        </div>
      </m.nav>
    </>,
    document.body,
  );
}
