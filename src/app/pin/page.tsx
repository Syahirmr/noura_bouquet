"use client";

import { m } from "framer-motion";
import { Delete, Loader2, ShieldCheck } from "lucide-react";
import Image from "next/image";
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
    <main className="relative mx-auto flex h-[100dvh] w-full max-w-md flex-col justify-between overflow-hidden px-6 py-4">
      {/* Top-Left Symmetrical Transparent Floral Corner */}
      <m.div
        aria-hidden="true"
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className="pointer-events-none absolute -left-2 -top-2 z-0 w-36 select-none sm:w-40"
      >
        <div className="animate-atelier-sway-tl">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/atelier/corner-floral.png"
            alt=""
            width={380}
            height={380}
            decoding="async"
            className="h-auto w-full select-none drop-shadow-[0_6px_12px_rgba(91,15,27,0.10)]"
          />
        </div>
      </m.div>

      {/* Top-Right Symmetrical Mirrored Floral Corner */}
      <m.div
        aria-hidden="true"
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.54, delay: 0.04, ease: [0.22, 1, 0.36, 1] }}
        className="pointer-events-none absolute -right-2 -top-2 z-0 w-36 select-none sm:w-40"
      >
        <div className="animate-atelier-sway-tr">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/atelier/corner-floral.png"
            alt=""
            width={380}
            height={380}
            decoding="async"
            className="h-auto w-full -scale-x-100 select-none drop-shadow-[0_6px_12px_rgba(91,15,27,0.10)]"
          />
        </div>
      </m.div>

      {/* Bottom-Left Coquette Cat Die-Cut Sticker (behind z-10 keypad) */}
      <m.div
        aria-hidden="true"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 0.9, y: 0 }}
        transition={{ duration: 0.48, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
        className="pointer-events-none absolute bottom-1.5 left-1.5 z-0 w-20 select-none sm:w-24"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/atelier/sticker-cat.png"
          alt=""
          width={320}
          height={320}
          decoding="async"
          className="h-auto w-full -rotate-6 select-none drop-shadow-[0_8px_14px_rgba(91,15,27,0.14)]"
        />
      </m.div>

      {/* Bottom-Right Coquette Bouquet Die-Cut Sticker (behind z-10 keypad) */}
      <m.div
        aria-hidden="true"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 0.9, y: 0 }}
        transition={{ duration: 0.48, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
        className="pointer-events-none absolute bottom-1.5 right-1.5 z-0 w-20 select-none sm:w-24"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/atelier/sticker-bouquet.png"
          alt=""
          width={320}
          height={320}
          decoding="async"
          className="h-auto w-full rotate-6 select-none drop-shadow-[0_8px_14px_rgba(91,15,27,0.14)]"
        />
      </m.div>

      {/* Warm Radial Studio Spotlight separating foreground medallion & PIN zone */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-[29%] z-[5] h-[300px] w-[320px] -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{
          backgroundImage:
            "radial-gradient(circle, rgba(255, 252, 253, 0.94) 0%, rgba(252, 248, 249, 0.72) 48%, rgba(252, 248, 249, 0) 76%)",
        }}
      />

      {/* Balanced Center-Flex Brand Medallion & Spring PIN Indicators */}
      <m.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.36, ease: [0.23, 1, 0.32, 1] }}
        className="relative z-10 flex flex-1 flex-col items-center justify-center text-center"
      >
        <div className="surface-velvet mb-3 flex h-[74px] w-[74px] items-center justify-center rounded-[24px] p-1.5">
          <div className="h-full w-full overflow-hidden rounded-[18px] border border-piggy-pink/40 bg-blush-canvas">
            <Image
              src="/images/logo.png"
              alt="Logo Noura Bouquet"
              width={72}
              height={72}
              priority
              className="h-full w-full object-cover"
            />
          </div>
        </div>

        <h1 className="font-serif text-[32px] font-semibold leading-none tracking-tight text-burgundy-dark">
          Noura Bouquet
        </h1>

        {/* Crisp Inline SVG Hairline + Burgundy Petal Diamond Divider */}
        <svg
          viewBox="0 0 88 12"
          fill="none"
          aria-hidden="true"
          className="mt-2 h-3 w-20 text-burgundy"
        >
          <path
            d="M2 6H35M53 6H86"
            stroke="#D98D9A"
            strokeOpacity="0.65"
            strokeWidth="1"
            strokeLinecap="round"
          />
          <path
            d="M44 2.2L47.8 6L44 9.8L40.2 6L44 2.2Z"
            fill="#5B0F1B"
            fillOpacity="0.85"
          />
          <circle cx="37.2" cy="6" r="1.1" fill="#D98D9A" />
          <circle cx="50.8" cy="6" r="1.1" fill="#D98D9A" />
        </svg>

        <p className="mt-1.5 text-xs font-medium text-muted-plum">
          Masukkan 6 digit PIN untuk membuka ruang operasional
        </p>

        {/* Spring-animated PIN dot capsule */}
        <div
          className={`surface-ceramic mt-3.5 flex items-center justify-center gap-3.5 rounded-full px-6 py-3.5 ${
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
                animate={{ scale: filled ? 1.18 : 1 }}
                transition={DOT_SPRING}
                className={`h-3.5 w-3.5 rounded-full border transition-colors duration-150 ${
                  filled
                    ? error
                      ? "border-danger-text bg-danger-text shadow-[0_0_10px_rgba(158,28,46,0.45)]"
                      : "border-burgundy bg-burgundy shadow-[0_0_10px_rgba(91,15,27,0.38)]"
                    : "border-rose-gold/75 bg-blush-canvas"
                }`}
              />
            );
          })}
        </div>

        <div className="mt-2.5 flex min-h-[26px] items-center justify-center">
          {isSubmitting ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-pale-pink/55 px-3 py-1 text-xs font-semibold text-burgundy">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Memverifikasi PIN...
            </span>
          ) : error ? (
            <span className="rounded-full bg-danger-bg px-3.5 py-1 text-xs font-semibold text-danger-text">
              {error}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted-plum/85">
              <ShieldCheck
                className="h-3.5 w-3.5 text-rose-gold"
                strokeWidth={2}
              />
              Sesi aman tersimpan 30 hari
            </span>
          )}
        </div>
      </m.div>

      {/* Sculptural Ceramic 3x4 Tactile Keypad — zero scroll on 360x740 & 390x844 */}
      <m.section
        aria-label="Keypad PIN"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.38, delay: 0.06, ease: [0.23, 1, 0.32, 1] }}
        className="relative z-10 mx-auto w-full max-w-[300px] shrink-0 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
      >
        <div className="grid grid-cols-3 gap-2.5">
          {KEYPAD_DIGITS.map((digit) => (
            <m.button
              key={digit}
              type="button"
              whileTap={{ scale: 0.93 }}
              transition={KEY_SPRING}
              disabled={isSubmitting}
              onClick={() => handleDigit(digit)}
              className="surface-ceramic flex h-[56px] min-w-[44px] items-center justify-center rounded-[20px] text-[22px] font-semibold text-burgundy-dark tabular-nums active:bg-pale-pink/35 disabled:opacity-60"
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
            className="flex h-[56px] min-w-[44px] items-center justify-center rounded-[20px] text-xs font-semibold tracking-wide text-muted-plum transition-colors active:bg-pale-pink/40 disabled:opacity-35"
          >
            Hapus
          </m.button>

          <m.button
            type="button"
            whileTap={{ scale: 0.93 }}
            transition={KEY_SPRING}
            disabled={isSubmitting}
            onClick={() => handleDigit("0")}
            className="surface-ceramic flex h-[56px] min-w-[44px] items-center justify-center rounded-[20px] text-[22px] font-semibold text-burgundy-dark tabular-nums active:bg-pale-pink/35 disabled:opacity-60"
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
            className="surface-ceramic flex h-[56px] min-w-[44px] items-center justify-center rounded-[20px] text-burgundy active:bg-pale-pink/35 disabled:opacity-35"
          >
            <Delete className="h-5 w-5" strokeWidth={1.9} />
          </m.button>
        </div>
      </m.section>
    </main>
  );
}
