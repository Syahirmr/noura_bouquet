"use client";

import { m } from "framer-motion";
import { Delete, Loader2, ShieldCheck } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  BotanicalDivider,
  BotanicalHeroWatermark,
} from "@/components/BotanicalMarks";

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
      {/* Subtle botanical backdrop watermark */}
      <BotanicalHeroWatermark className="animate-botanical-sway pointer-events-none absolute -right-10 -top-8 h-56 w-56 text-rose-gold/20" />

      {/* Balanced Center-Flex Brand Medallion & Spring PIN Indicators */}
      <m.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.36, ease: [0.23, 1, 0.32, 1] }}
        className="relative z-10 flex flex-1 flex-col items-center justify-center text-center"
      >
        <div className="surface-velvet mb-3.5 flex h-[74px] w-[74px] items-center justify-center rounded-[24px] p-1.5">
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

        <BotanicalDivider className="mt-2 h-2.5 w-14 text-rose-gold" />

        <p className="mt-2 text-xs font-medium text-muted-plum">
          Masukkan 6 digit PIN untuk membuka ruang operasional
        </p>

        {/* Spring-animated PIN dot capsule */}
        <div
          className={`surface-ceramic mt-4 flex items-center justify-center gap-3.5 rounded-full px-6 py-3.5 ${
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

        <div className="mt-3 flex min-h-[26px] items-center justify-center">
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

      {/* Sculptural Ceramic 3x4 Tactile Keypad — fits cleanly inside 360x740 & 390x844 with zero scroll */}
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
