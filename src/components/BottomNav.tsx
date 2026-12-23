"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  ChevronRight,
  ClipboardList,
  Home,
  Package,
  Plus,
  ReceiptText,
  X,
} from "lucide-react";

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

export function BottomNav() {
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    if (!drawerOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setDrawerOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [drawerOpen]);

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  return (
    <>
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-burgundy-dark/25 backdrop-blur-[2px]"
          onClick={() => setDrawerOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Aksi cepat"
        >
          <div
            className="animate-sheet-up w-full max-w-md rounded-t-[28px] border border-pale-pink bg-card-white px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-3 shadow-nav"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-pale-pink" />

            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="font-serif text-2xl font-semibold leading-tight text-burgundy-dark">
                  Aksi Cepat
                </h2>
                <p className="text-xs text-muted-plum">
                  Pintasan operasional Noura Bouquet
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Tutup menu aksi cepat"
                className="flex h-11 w-11 items-center justify-center rounded-full border border-pale-pink bg-blush-canvas text-burgundy-dark transition-colors active:bg-pale-pink/50"
              >
                <X className="h-5 w-5" strokeWidth={1.8} />
              </button>
            </div>

            <div className="space-y-2.5">
              {QUICK_ACTIONS.map((action) => {
                const Icon = action.icon;
                return (
                  <Link
                    key={action.href}
                    href={action.href}
                    onClick={() => setDrawerOpen(false)}
                    className="flex min-h-[60px] items-center gap-3.5 rounded-2xl border border-pale-pink bg-blush-canvas/60 px-4 py-3 transition-colors active:bg-pale-pink/40"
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
                );
              })}
            </div>
          </div>
        </div>
      )}

      <nav
        aria-label="Navigasi utama"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center"
      >
        <div className="pointer-events-auto w-full max-w-md border-t border-pale-pink/90 bg-card-white/90 px-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] pt-2 shadow-nav backdrop-blur-md">
          <div className="grid grid-cols-5 items-center">
            {LEFT_NAV.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-2xl px-1 py-1 text-[11px] font-medium transition-colors ${
                    active
                      ? "text-burgundy"
                      : "text-muted-plum hover:text-burgundy-dark"
                  }`}
                >
                  <span
                    className={`flex h-7 w-11 items-center justify-center rounded-full transition-colors ${
                      active ? "bg-piggy-pink/60" : ""
                    }`}
                  >
                    <Icon
                      className="h-[18px] w-[18px]"
                      strokeWidth={active ? 2.2 : 1.75}
                    />
                  </span>
                  <span>{item.label}</span>
                </Link>
              );
            })}

            <div className="flex items-center justify-center">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label="Buka aksi cepat"
                className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-b from-burgundy to-burgundy-dark text-card-white shadow-bento transition-transform active:scale-95"
              >
                <Plus className="h-6 w-6" strokeWidth={2.2} />
              </button>
            </div>

            {RIGHT_NAV.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-2xl px-1 py-1 text-[11px] font-medium transition-colors ${
                    active
                      ? "text-burgundy"
                      : "text-muted-plum hover:text-burgundy-dark"
                  }`}
                >
                  <span
                    className={`flex h-7 w-11 items-center justify-center rounded-full transition-colors ${
                      active ? "bg-piggy-pink/60" : ""
                    }`}
                  >
                    <Icon
                      className="h-[18px] w-[18px]"
                      strokeWidth={active ? 2.2 : 1.75}
                    />
                  </span>
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        </div>
      </nav>
    </>
  );
}
