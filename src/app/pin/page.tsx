"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Delete, Loader2 } from "lucide-react";

const PIN_LENGTH = 6;
const KEYPAD_DIGITS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];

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
    <main className="mx-auto flex min-h-[100dvh] w-full max-w-md flex-col justify-between bg-blush-canvas px-6 py-10">
      <div className="flex flex-col items-center pt-6 text-center">
        <div className="relative mb-5 flex h-20 w-20 items-center justify-center overflow-hidden rounded-[24px] border border-pale-pink bg-card-white shadow-bento">
          <Image
            src="/images/logo.png"
            alt="Logo Noura Bouquet"
            width={80}
            height={80}
            priority
            className="h-full w-full object-cover"
          />
        </div>

        <h1 className="font-serif text-[32px] font-semibold leading-tight tracking-tight text-burgundy-dark">
          Noura Bouquet
        </h1>
        <p className="mt-1.5 text-sm text-muted-plum">
          Masukkan 6 digit PIN untuk membuka ruang operasional
        </p>

        <div
          className={`mt-8 flex items-center justify-center gap-3.5 ${
            isShaking ? "animate-shake" : ""
          }`}
          role="status"
          aria-live="polite"
          aria-label={`${digits.length} dari ${PIN_LENGTH} digit PIN terisi`}
        >
          {Array.from({ length: PIN_LENGTH }).map((_, index) => {
            const filled = index < digits.length;
            return (
              <span
                key={index}
                className={`h-3.5 w-3.5 rounded-full border transition-all duration-150 ${
                  filled
                    ? error
                      ? "scale-110 border-danger-text bg-danger-text"
                      : "scale-110 border-burgundy bg-burgundy"
                    : "border-rose-gold bg-card-white"
                }`}
              />
            );
          })}
        </div>

        <div className="mt-4 flex min-h-[24px] items-center justify-center">
          {isSubmitting ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-plum">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-burgundy" />
              Memverifikasi PIN...
            </span>
          ) : error ? (
            <span className="rounded-full bg-danger-bg px-3 py-1 text-xs font-medium text-danger-text">
              {error}
            </span>
          ) : (
            <span className="text-xs text-muted-plum/80">
              Akses tersimpan aman selama 30 hari
            </span>
          )}
        </div>
      </div>

      <section
        aria-label="Keypad PIN"
        className="mx-auto w-full max-w-[304px] pb-4"
      >
        <div className="grid grid-cols-3 gap-3.5">
          {KEYPAD_DIGITS.map((digit) => (
            <button
              key={digit}
              type="button"
              disabled={isSubmitting}
              onClick={() => handleDigit(digit)}
              className="flex h-[62px] min-w-[44px] items-center justify-center rounded-2xl border border-pale-pink bg-card-white text-2xl font-semibold text-burgundy-dark shadow-bento tabular-nums transition-transform active:scale-95 active:bg-pale-pink/40 disabled:opacity-60"
            >
              {digit}
            </button>
          ))}

          <button
            type="button"
            disabled={isSubmitting || digits.length === 0}
            onClick={handleClear}
            className="flex h-[62px] min-w-[44px] items-center justify-center rounded-2xl border border-transparent text-xs font-semibold tracking-wide text-muted-plum transition-colors hover:bg-pale-pink/30 active:bg-pale-pink/50 disabled:opacity-40"
          >
            Hapus
          </button>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => handleDigit("0")}
            className="flex h-[62px] min-w-[44px] items-center justify-center rounded-2xl border border-pale-pink bg-card-white text-2xl font-semibold text-burgundy-dark shadow-bento tabular-nums transition-transform active:scale-95 active:bg-pale-pink/40 disabled:opacity-60"
          >
            0
          </button>

          <button
            type="button"
            disabled={isSubmitting || digits.length === 0}
            onClick={handleBackspace}
            aria-label="Hapus digit terakhir"
            className="flex h-[62px] min-w-[44px] items-center justify-center rounded-2xl border border-pale-pink bg-card-white/70 text-burgundy-dark shadow-bento transition-transform active:scale-95 active:bg-pale-pink/50 disabled:opacity-40"
          >
            <Delete className="h-5 w-5" strokeWidth={1.9} />
          </button>
        </div>
      </section>
    </main>
  );
}
