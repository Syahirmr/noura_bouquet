import Link from "next/link";
import { ArrowLeft, ClipboardList } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { LogoutButton } from "@/components/LogoutButton";

export default function OrdersPage() {
  return (
    <AppShell>
      <header className="mb-5 flex items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-[28px] font-semibold leading-tight text-burgundy-dark">
            Order &amp; Laba
          </h1>
          <p className="text-xs text-muted-plum">
            Pencatatan pesanan buket &amp; laba bersih
          </p>
        </div>
        <LogoutButton />
      </header>

      <section className="rounded-[24px] border border-pale-pink bg-card-white p-6 text-center shadow-bento">
        <span className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-piggy-pink/55 text-burgundy">
          <ClipboardList className="h-7 w-7" strokeWidth={1.7} />
        </span>
        <span className="inline-block rounded-full bg-pale-pink/60 px-3 py-1 text-[11px] font-semibold text-burgundy">
          Segera Hadir · Fase 2
        </span>
        <h2 className="mt-3 font-serif text-2xl font-semibold text-burgundy-dark">
          Pelacakan Order &amp; Laba Bersih
        </h2>
        <p className="mt-1.5 text-sm leading-relaxed text-muted-plum">
          Catat order pelanggan, harga jual, estimasi HPP, dan status pengerjaan
          untuk melihat laba bersih Noura Bouquet secara otomatis.
        </p>
        <Link
          href="/"
          className="mt-5 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl bg-gradient-to-b from-burgundy to-burgundy-dark px-5 text-sm font-semibold text-card-white shadow-bento transition-transform active:scale-95"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={2} />
          Kembali ke Beranda
        </Link>
      </section>
    </AppShell>
  );
}
