"use client";

import { m } from "framer-motion";
import {
  ChevronRight,
  ClipboardList,
  Home,
  Package,
  Plus,
  ReceiptText,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { BottomSheet } from "./BottomSheet";

type NavItem = {
  href: string;
  label: string;
  icon: typeof Home;
};

const LEFT_NAV: NavItem[] = [
  { href: "/", label: "Beranda", icon: Home },
  { href: "/expenses", label: "Belanja", icon: ReceiptText },
];

const RIGHT_NAV: NavItem[] = [
  { href: "/materials", label: "Bahan", icon: Package },
  { href: "/orders", label: "Order", icon: ClipboardList },
];

const QUICK_ACTIONS = [
  {
    href: "/expenses",
    title: "Catat Struk Belanja",
    subtitle: "Input pembelian bahan & biaya admin (Fase 2)",
    icon: ReceiptText,
  },
  {
    href: "/orders",
    title: "Tambah Order Buket",
    subtitle: "Catat pesanan pelanggan & estimasi HPP (Fase 2)",
    icon: ClipboardList,
  },
  {
    href: "/materials",
    title: "Cek Katalog Bahan",
    subtitle: "Pantau harga satuan /pcs terbaru (Fase 2)",
    icon: Package,
  },
];

const SPRING_TAP = { type: "spring" as const, stiffness: 420, damping: 30 };

export function BottomNav() {
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  const renderTab = (item: NavItem) => {
    const Icon = item.icon;
    const active = isActive(item.href);

    return (
      <Link
        key={item.href}
        href={item.href}
        className={`relative flex min-h-[50px] flex-col items-center justify-center gap-0.5 rounded-2xl px-1 py-1 text-[11px] font-medium transition-colors ${
          active ? "text-burgundy" : "text-muted-plum hover:text-burgundy-dark"
        }`}
      >
        <span className="relative flex h-7 w-11 items-center justify-center">
          {active && (
            <m.div
              layoutId="active-nav-pill"
              transition={SPRING_TAP}
              className="absolute inset-0 rounded-full bg-piggy-pink/65"
            />
          )}
          <Icon
            className="relative z-10 h-[18px] w-[18px]"
            strokeWidth={active ? 2.2 : 1.75}
          />
        </span>
        <span className="relative z-10">{item.label}</span>
      </Link>
    );
  };

  return (
    <>
      <BottomSheet
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Aksi Cepat"
        subtitle="Pintasan operasional Noura Bouquet"
      >
        <div className="space-y-2.5">
          {QUICK_ACTIONS.map((action) => {
            const Icon = action.icon;
            return (
              <m.div key={action.href} whileTap={{ scale: 0.98 }} transition={SPRING_TAP}>
                <Link
                  href={action.href}
                  onClick={() => setDrawerOpen(false)}
                  className="flex min-h-[62px] items-center gap-3.5 rounded-2xl border border-pale-pink/80 bg-blush-canvas/80 px-4 py-3 transition-colors active:bg-pale-pink/40"
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-piggy-pink/60 text-burgundy">
                    <Icon className="h-5 w-5" strokeWidth={1.8} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-burgundy-dark">
                      {action.title}
                    </span>
                    <span className="block truncate text-xs text-muted-plum">
                      {action.subtitle}
                    </span>
                  </span>
                  <ChevronRight
                    className="h-4 w-4 shrink-0 text-rose-gold"
                    strokeWidth={2}
                  />
                </Link>
              </m.div>
            );
          })}
        </div>
      </BottomSheet>

      <nav
        aria-label="Navigasi utama"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-3.5 pb-[calc(0.75rem+env(safe-area-inset-bottom))]"
      >
        <div className="surface-dock pointer-events-auto w-full max-w-[420px] rounded-[26px] px-2 py-1.5 backdrop-blur-xl">
          <div className="grid grid-cols-5 items-center">
            {LEFT_NAV.map(renderTab)}

            <div className="flex items-center justify-center">
              <m.button
                type="button"
                whileTap={{ scale: 0.93 }}
                transition={SPRING_TAP}
                onClick={() => setDrawerOpen(true)}
                aria-label="Buka aksi cepat"
                className="btn-burgundy -mt-3 flex h-[54px] w-[54px] items-center justify-center rounded-[18px] text-card-white"
              >
                <Plus className="h-6 w-6" strokeWidth={2.3} />
              </m.button>
            </div>

            {RIGHT_NAV.map(renderTab)}
          </div>
        </div>
      </nav>
    </>
  );
}
