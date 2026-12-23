import Link from "next/link";
import { ArrowLeft, ReceiptText } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { LogoutButton } from "@/components/LogoutButton";

export default function ExpensesPage() {
  return (
    <AppShell>
      <header className="mb-5 flex items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-[28px] font-semibold leading-tight text-burgundy-dark">
            Belanja &amp; Struk
          </h1>
          <p className="text-xs text-muted-plum">
            Riwayat pembelian bahan &amp; sumber dana
          </p>
        </div>
        <LogoutButton />
      </header>

      <section className="rounded-[24px] border border-pale-pink bg-card-white p-6 text-center shadow-bento">
        <span className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-piggy-pink/55 text-burgundy">
          <ReceiptText className="h-7 w-7" strokeWidth={1.7} />
        </span>
        <span className="inline-block rounded-full bg-pale-pink/60 px-3 py-1 text-[11px] font-semibold text-burgundy">
          Segera Hadir · Fase 2
        </span>
        <h2 className="mt-3 font-serif text-2xl font-semibold text-burgundy-dark">
          CRUD Belanja &amp; Item Struk
        </h2>
        <p className="mt-1.5 text-sm leading-relaxed text-muted-plum">
          Halaman ini akan menampilkan daftar lengkap struk, tambah/edit item,
          diskon, serta filter berdasarkan metode bayar dan sumber dana.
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
