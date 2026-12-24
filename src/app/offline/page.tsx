"use client";

import { RefreshCw, WifiOff } from "lucide-react";
import Image from "next/image";
import {
  BotanicalDivider,
  BotanicalHeroWatermark,
} from "@/components/BotanicalMarks";

export default function OfflinePage() {
  return (
    <main className="relative mx-auto flex min-h-[100dvh] w-full max-w-md flex-col items-center justify-center overflow-hidden px-6 py-10 text-center">
      <BotanicalHeroWatermark className="pointer-events-none absolute -right-10 -top-8 h-56 w-56 text-rose-gold/20" />

      <section className="surface-ceramic relative z-10 w-full rounded-[30px] p-6">
        <div className="surface-velvet mx-auto mb-4 flex h-[72px] w-[72px] items-center justify-center rounded-[24px] p-1.5">
          <div className="h-full w-full overflow-hidden rounded-[18px] border border-piggy-pink/40 bg-blush-canvas">
            <Image
              src="/images/logo.png"
              alt="Logo Noura Bouquet"
              width={64}
              height={64}
              priority
              className="h-full w-full object-cover"
            />
          </div>
        </div>

        <span className="mx-auto mb-3 inline-flex items-center gap-1.5 rounded-full bg-danger-bg px-3 py-1 text-[11px] font-semibold text-danger-text">
          <WifiOff className="h-3.5 w-3.5" strokeWidth={2} />
          Tidak ada koneksi internet
        </span>

        <h1 className="font-serif text-[32px] font-semibold leading-tight text-burgundy-dark">
          Sedang Offline
        </h1>

        <BotanicalDivider className="mx-auto mt-2.5 h-2.5 w-14 text-rose-gold" />

        <p className="mt-3 text-sm leading-relaxed text-muted-plum">
          Data keuangan Noura Bouquet selalu disinkronkan langsung dari server
          agar saldo tetap akurat. Periksa jaringan Wi-Fi atau data seluler lalu
          muat ulang.
        </p>

        <button
          type="button"
          onClick={() => window.location.reload()}
          className="btn-burgundy mt-6 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl px-5 text-sm font-semibold text-blush-canvas transition-transform active:scale-95"
        >
          <RefreshCw className="h-4 w-4" strokeWidth={2.1} />
          Coba Muat Ulang
        </button>
      </section>
    </main>
  );
}
