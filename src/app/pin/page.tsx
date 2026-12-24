"use client";

import { m } from "framer-motion";
import { Delete, Loader2, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { BotanicalHeroWatermark } from "@/components/BotanicalMarks";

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
          "radial-gradient(circle at 50% 18%, rgba(128, 25, 45, 0.72) 0%, rgba(91, 15, 27, 0.92) 38%, #3E0911 66%, #2B060C 100%)",
      }}
    >
      {/* Top Velvet Stage (~43% height) */}
      <m.section
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 flex h-[43%] min-h-[268px] flex-col items-center justify-center px-6 pb-5 pt-4 text-center"
      >
        {/* Delicate Inline SVG Rose Mark */}
        <svg
          viewBox="0 0 40 40"
          fill="none"
          aria-hidden="true"
          className="mb-2.5 h-9 w-9 text-[#F5D5DC]"
        >
          <path
            d="M20 33V21.5"
            stroke="currentColor"
            strokeOpacity="0.82"
            strokeWidth="1.3"
            strokeLinecap="round"
          />
          <path
            d="M20 27.5C15.8 27.5 13.4 25.4 13.2 22.8C16.2 22.8 18.8 24.4 20 27.5Z"
            stroke="currentColor"
            strokeOpacity="0.72"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <path
            d="M20 25.5C24 25.5 26.4 23.5 26.7 21C23.7 21 21.2 22.5 20 25.5Z"
            stroke="currentColor"
            strokeOpacity="0.72"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <path
            d="M20 21.2C14.8 21.2 12 17.5 13 12.6C13.6 9.6 16.5 7.5 20 7.5C23.5 7.5 26.4 9.6 27 12.6C28 17.5 25.2 21.2 20 21.2Z"
            stroke="currentColor"
            strokeWidth="1.35"
          />
          <path
            d="M16.5 13.5C17 11.2 19.2 10 21.3 10.8C23.1 11.5 23.6 13.8 22.3 15.4C21.1 16.9 18.7 17.1 17.4 15.8"
            stroke="#D98D9A"
            strokeWidth="1.25"
            strokeLinecap="round"
          />
        </svg>

        <h1 className="font-serif text-[34px] font-semibold leading-none tracking-tight text-[#F5D5DC]">
          Noura Bouquet
        </h1>

        {/* Ornamental Inline SVG Flourish Divider */}
        <svg
          viewBox="0 0 116 14"
          fill="none"
          aria-hidden="true"
          className="mt-2 h-3.5 w-28 text-[#D98D9A]"
        >
          <path
            d="M4 7H43M73 7H112"
            stroke="currentColor"
            strokeOpacity="0.55"
            strokeWidth="1"
            strokeLinecap="round"
          />
          <path
            d="M43 7C46 4.2 50 4.2 52.5 7C50 9.8 46 9.8 43 7Z"
            stroke="currentColor"
            strokeOpacity="0.82"
            strokeWidth="1"
          />
          <path
            d="M73 7C70 4.2 66 4.2 63.5 7C66 9.8 70 9.8 73 7Z"
            stroke="currentColor"
            strokeOpacity="0.82"
            strokeWidth="1"
          />
          <path d="M58 3.2L61.2 7L58 10.8L54.8 7L58 3.2Z" fill="#F5D5DC" />
        </svg>

        <p className="mt-2 text-xs font-medium text-[#F3D7DC]/80">
          Masukkan 6 digit PIN untuk membuka ruang operasional
        </p>

        {/* Frosted Rose-Glass 6-Dot PIN Capsule */}
        <div
          className={`mt-4 flex items-center justify-center gap-3.5 rounded-full border border-[#F5C7D0]/25 bg-[#FCF8F9]/10 px-6 py-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.22)] backdrop-blur-md ${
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
                      : "border-[#F5D5DC] bg-[#F5D5DC] shadow-[0_0_10px_rgba(245,213,220,0.65)]"
                    : "border-[#F5C7D0]/45 bg-transparent"
                }`}
              />
            );
          })}
        </div>

        {/* Compact Status / Error Feedback Slot */}
        <div className="mt-2.5 flex min-h-[24px] items-center justify-center">
          {isSubmitting ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FCF8F9]/15 px-3 py-0.5 text-[11px] font-semibold text-[#F5D5DC]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Memverifikasi PIN...
            </span>
          ) : error ? (
            <span className="rounded-full bg-[#FF94A8]/22 px-3.5 py-0.5 text-[11px] font-semibold text-[#FFE0E6]">
              {error}
            </span>
          ) : null}
        </div>
      </m.section>

      {/* Bottom Warm Blush-Cream Porcelain Drawer (~57% height) */}
      <m.section
        aria-label="Keypad PIN"
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-20 flex flex-1 flex-col justify-between rounded-t-[32px] bg-[#FCF8F9] px-6 pb-[max(0.85rem,env(safe-area-inset-bottom))] pt-6 shadow-[0_-16px_40px_-10px_rgba(25,3,7,0.52),inset_0_1.5px_0_rgba(255,255,255,0.96)]"
      >
        {/* Signature Mascot Anchor perched playfully right on the curved seam */}
        <m.div
          aria-hidden="true"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.48, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
          className="pointer-events-none absolute -top-[46px] right-4 z-30 w-20 select-none sm:-top-[54px] sm:right-5 sm:w-24"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/atelier/sticker-cat.png"
            alt=""
            width={320}
            height={320}
            decoding="async"
            className="h-auto w-full select-none drop-shadow-[0_10px_16px_rgba(43,6,12,0.34)]"
          />
        </m.div>

        {/* Subtle clipped inner backdrop for faint bottom-left botanical watermark */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden rounded-t-[32px]"
        >
          <BotanicalHeroWatermark className="absolute -bottom-8 -left-8 h-40 w-40 -scale-x-100 text-rose-gold/20" />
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
