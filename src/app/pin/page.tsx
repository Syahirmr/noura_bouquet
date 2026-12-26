"use client";

import { m } from "framer-motion";
import { Delete, Loader2, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

const PIN_LENGTH = 6;
const KEYPAD_DIGITS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];
const KEY_SPRING = { type: "spring" as const, stiffness: 460, damping: 28 };
const DOT_SPRING = { type: "spring" as const, stiffness: 520, damping: 24 };

export default function PinPage() {
  const router = useRouter();
  const [digits, setDigits] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isShaking, setIsShaking] = useState(false);
  const clearTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (clearTimerRef.current) {
        clearTimeout(clearTimerRef.current);
      }
    };
  }, []);

  const submitPin = useCallback(
    async (pinValue: string) => {
      setIsSubmitting(true);
      setError(null);

      try {
        const res = await fetch("/api/auth/pin", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pin: pinValue }),
        });

        if (res.ok) {
          router.replace("/");
          router.refresh();
          return;
        }

        const data = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        setError(data?.error ?? "PIN salah. Silakan coba lagi.");
        setIsShaking(true);

        if (clearTimerRef.current) {
          clearTimeout(clearTimerRef.current);
        }
        clearTimerRef.current = setTimeout(() => {
          setDigits("");
          setIsShaking(false);
        }, 460);
      } catch {
        setError("Tidak dapat terhubung ke server. Coba lagi.");
        setIsShaking(true);
        if (clearTimerRef.current) {
          clearTimeout(clearTimerRef.current);
        }
        clearTimerRef.current = setTimeout(() => {
          setDigits("");
          setIsShaking(false);
        }, 460);
      } finally {
        setIsSubmitting(false);
      }
    },
    [router],
  );

  const handleDigit = useCallback(
    (digit: string) => {
      if (isSubmitting || isShaking) return;
      setError(null);
      setDigits((prev) => {
        if (prev.length >= PIN_LENGTH) return prev;
        const next = prev + digit;
        if (next.length === PIN_LENGTH) {
          void submitPin(next);
        }
        return next;
      });
    },
    [isSubmitting, isShaking, submitPin],
  );

  const handleBackspace = useCallback(() => {
    if (isSubmitting || isShaking) return;
    setError(null);
    setDigits((prev) => prev.slice(0, -1));
  }, [isSubmitting, isShaking]);

  const handleClear = useCallback(() => {
    if (isSubmitting || isShaking) return;
    setError(null);
    setDigits("");
  }, [isSubmitting, isShaking]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key >= "0" && event.key <= "9") {
        event.preventDefault();
        handleDigit(event.key);
      } else if (event.key === "Backspace") {
        event.preventDefault();
        handleBackspace();
      } else if (event.key === "Escape") {
        event.preventDefault();
        handleClear();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleDigit, handleBackspace, handleClear]);

  return (
    <main
      className="relative mx-auto flex h-[100dvh] w-full max-w-md flex-col overflow-hidden bg-burgundy-dark"
      style={{
        backgroundImage:
          "radial-gradient(circle at 50% 18%, rgba(var(--theme-secondary-rgb), 0.72) 0%, rgba(var(--theme-primary-rgb), 0.94) 44%, color-mix(in srgb, var(--theme-primary) 68%, #12080A) 100%)",
      }}
    >
      {/* Top Recessed Velvet Stage (~43% height) */}
      <section className="relative z-10 flex h-[43%] min-h-[268px] flex-col items-center justify-center px-6 pb-5 pt-4 text-center">
        {/* Clipped Burgundy Relief Backdrop (z-0 -> giant engraved rose z-[2] -> seam vignette z-[3]) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/atelier/rose-engraved.png"
            alt=""
            aria-hidden="true"
            width={390}
            height={520}
            decoding="async"
            className="pointer-events-none absolute left-1/2 top-[-24px] z-[2] h-auto w-[350px] max-w-none -translate-x-[52%] -rotate-[26deg] select-none opacity-[0.25] mix-blend-screen drop-shadow-[0_2px_2px_rgba(15,2,4,0.65)] sm:w-[410px]"
          />
          <div className="pointer-events-none absolute inset-0 z-[3] bg-gradient-to-b from-transparent via-transparent to-black/45" />
        </div>

        {/* Burgundy Header & PIN Capsule Content (z-[5]) */}
        <m.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
          className="relative z-[5] flex flex-col items-center"
        >
          {/* Centered Rose Emblem */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/atelier/pin-rose-emblem.png"
            alt=""
            aria-hidden="true"
            width={140}
            height={140}
            decoding="async"
            className="pointer-events-none mb-2 h-auto w-9 select-none sm:w-10"
          />

          <h1 className="font-serif text-[34px] font-semibold leading-none tracking-tight text-[var(--theme-on-primary)]">
            Noura Bouquet
          </h1>

          {/* Horizontal Filigree Flourish Divider */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/atelier/pin-filigree-divider.png"
            alt=""
            aria-hidden="true"
            width={320}
            height={80}
            decoding="async"
            className="pointer-events-none mt-1.5 h-auto w-32 select-none opacity-90 sm:w-36"
          />

          <p className="mt-2 text-xs font-medium text-[var(--theme-on-primary)]/80">
            Masukkan 6 digit PIN untuk membuka ruang operasional
          </p>

          {/* Frosted Studio-Glass 6-Dot PIN Capsule */}
          <div
            className={`mt-4 flex items-center justify-center gap-3.5 rounded-full border border-white/25 bg-white/10 px-6 py-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.22)] backdrop-blur-md ${
              isShaking ? "animate-shake" : ""
            }`}
            role="status"
            aria-live="polite"
            aria-label={`${digits.length} dari ${PIN_LENGTH} digit PIN terisi`}
          >
            {Array.from({ length: PIN_LENGTH }).map((_, index) => {
              const filled = index < digits.length;
              return (
                <m.span
                  key={index}
                  animate={{ scale: filled ? 1.2 : 1 }}
                  transition={DOT_SPRING}
                  className={`h-3.5 w-3.5 rounded-full border transition-colors duration-150 ${
                    filled
                      ? error
                        ? "border-[#FF94A8] bg-[#FF94A8] shadow-[0_0_10px_rgba(255,148,168,0.7)]"
                        : "border-[var(--theme-on-primary)] bg-[var(--theme-on-primary)] shadow-[0_0_10px_rgba(255,255,255,0.55)]"
                      : "border-[var(--theme-on-primary)]/45 bg-transparent"
                  }`}
                />
              );
            })}
          </div>

          {/* Compact Status / Error Feedback Slot */}
          <div className="mt-2.5 flex min-h-[24px] items-center justify-center">
            {isSubmitting ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-0.5 text-[11px] font-semibold text-[var(--theme-on-primary)]">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Memverifikasi PIN...
              </span>
            ) : error ? (
              <span className="rounded-full bg-[#FF94A8]/22 px-3.5 py-0.5 text-[11px] font-semibold text-[#FFE0E6]">
                {error}
              </span>
            ) : null}
          </div>
        </m.div>
      </section>

      {/* Bottom Elevated Porcelain Drawer (z-20) */}
      <m.section
        aria-label="Keypad PIN"
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-20 flex flex-1 flex-col justify-between rounded-t-[32px] border-t border-white/85 bg-blush-canvas px-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-5 shadow-[0_-18px_42px_rgba(var(--theme-primary-rgb),0.36),0_-2px_10px_rgba(18,10,12,0.18)]"
      >
        {/* Peeking Kitten resting paws & pink rose over the curved cream rim (z-30) */}
        <m.img
          src="/images/atelier/pin-cat-peek.png"
          alt=""
          aria-hidden="true"
          width={360}
          height={360}
          decoding="async"
          initial={{ y: 14, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.45, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
          className="pointer-events-none absolute -top-[100px] right-1 z-30 h-auto w-[135px] select-none drop-shadow-[0_8px_14px_rgba(32,5,10,0.28)] will-change-transform sm:-top-[78px] sm:right-5 sm:w-[116px]"
        />

        {/* Clipped inner backdrop for delicate dusty-rose vine tucked at bottom-left */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden rounded-t-[32px]"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/atelier/pin-drawer-vine.png"
            alt=""
            aria-hidden="true"
            width={255}
            height={340}
            decoding="async"
            className="pointer-events-none absolute bottom-0 left-0 z-0 h-auto w-50 select-none opacity-65 sm:w-32"
          />
        </div>

        {/* Sculptural 3x4 Ceramic Keypad */}
        <div className="relative z-10 mx-auto my-auto w-full max-w-[300px]">
          <div className="grid grid-cols-3 gap-2.5">
            {KEYPAD_DIGITS.map((digit) => (
              <m.button
                key={digit}
                type="button"
                whileTap={{ scale: 0.93 }}
                transition={KEY_SPRING}
                disabled={isSubmitting}
                onClick={() => handleDigit(digit)}
                className="surface-ceramic flex h-[54px] min-w-[44px] items-center justify-center rounded-[20px] text-[22px] font-semibold text-burgundy-dark tabular-nums active:bg-pale-pink/35 disabled:opacity-60 sm:h-[58px]"
              >
                {digit}
              </m.button>
            ))}

            <m.button
              type="button"
              whileTap={{ scale: 0.94 }}
              transition={KEY_SPRING}
              disabled={isSubmitting || digits.length === 0}
              onClick={handleClear}
              className="flex h-[54px] min-w-[44px] items-center justify-center rounded-[20px] text-xs font-semibold tracking-wide text-muted-plum transition-colors active:bg-pale-pink/40 disabled:opacity-35 sm:h-[58px]"
            >
              Hapus
            </m.button>

            <m.button
              type="button"
              whileTap={{ scale: 0.93 }}
              transition={KEY_SPRING}
              disabled={isSubmitting}
              onClick={() => handleDigit("0")}
              className="surface-ceramic flex h-[54px] min-w-[44px] items-center justify-center rounded-[20px] text-[22px] font-semibold text-burgundy-dark tabular-nums active:bg-pale-pink/35 disabled:opacity-60 sm:h-[58px]"
            >
              0
            </m.button>

            <m.button
              type="button"
              whileTap={{ scale: 0.93 }}
              transition={KEY_SPRING}
              disabled={isSubmitting || digits.length === 0}
              onClick={handleBackspace}
              aria-label="Hapus digit terakhir"
              className="surface-ceramic flex h-[54px] min-w-[44px] items-center justify-center rounded-[20px] text-burgundy active:bg-pale-pink/35 disabled:opacity-35 sm:h-[58px]"
            >
              <Delete className="h-5 w-5" strokeWidth={1.9} />
            </m.button>
          </div>
        </div>

        {/* Subtle Footer */}
        <p className="relative z-10 mt-2 flex items-center justify-center gap-1.5 text-[11px] font-medium text-muted-plum/85">
          <ShieldCheck
            className="h-3.5 w-3.5 text-rose-gold"
            strokeWidth={2}
          />
          Sesi aman tersimpan 30 hari
        </p>
      </m.section>
    </main>
  );
}
