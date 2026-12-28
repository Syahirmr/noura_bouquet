"use client";

import { m } from "framer-motion";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  Loader2,
  Minus,
  Plus,
  Scissors,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { simulateFifoCost, type InventoryBatchDTO } from "@/lib/fifo";
import { formatIDR } from "@/lib/format";
import {
  getQtyStep,
  getQuickQtyPresets,
  isFractionalUnit,
} from "@/lib/unit-utils";
import { CenterModal } from "./CenterModal";

export type WasteTargetMaterial = {
  id: number;
  name: string;
  unit: string;
  stockQty: number;
  unitPrice: number;
  batches?: InventoryBatchDTO[];
};

type MaterialWasteModalProps = {
  open: boolean;
  onClose: () => void;
  material: WasteTargetMaterial | null;
  onSuccess?: () => void;
};

type WasteStep = "input" | "confirm";

const SPRING_TAP = { type: "spring" as const, stiffness: 420, damping: 30 };

const qtyFmt = new Intl.NumberFormat("id-ID", {
  maximumFractionDigits: 4,
});

function round4(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 10000) / 10000;
}

function parseQtyInput(raw: string): number {
  const normalized = raw.replace(",", ".").replace(/[^0-9.]/g, "");
  const parts = normalized.split(".");
  const clean =
    parts.length > 1 ? `${parts[0]}.${parts.slice(1).join("")}` : normalized;
  const num = Number(clean);
  return Number.isFinite(num) && num >= 0 ? round4(num) : 0;
}

function sanitizeQtyTyping(raw: string, allowDecimal: boolean): string {
  if (!allowDecimal) {
    return raw.replace(/[^\d]/g, "");
  }
  const cleaned = raw.replace(",", ".").replace(/[^0-9.]/g, "");
  const dotIdx = cleaned.indexOf(".");
  if (dotIdx === -1) return cleaned;
  return (
    cleaned.slice(0, dotIdx + 1) +
    cleaned.slice(dotIdx + 1).replace(/\./g, "").slice(0, 4)
  );
}

export function MaterialWasteModal({
  open,
  onClose,
  material,
  onSuccess,
}: MaterialWasteModalProps) {
  const router = useRouter();
  const [step, setStep] = useState<WasteStep>("input");
  const [qtyStr, setQtyStr] = useState("1");
  const [customSelected, setCustomSelected] = useState(false);
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const qtyInputRef = useRef<HTMLInputElement | null>(null);

  const fractional = isFractionalUnit(material?.unit);
  const qtyStep = getQtyStep(material?.unit);
  const quickPresets = getQuickQtyPresets(material?.unit);

  useEffect(() => {
    if (!open || !material) return;
    const isFrac = isFractionalUnit(material.unit);
    let defaultQty: string;
    if (isFrac) {
      defaultQty =
        material.stockQty >= 1
          ? "1"
          : material.stockQty >= 0.5
            ? "0.5"
            : material.stockQty >= 0.25
              ? "0.25"
              : String(round4(material.stockQty));
    } else {
      defaultQty =
        material.stockQty >= 1 ? "1" : String(round4(material.stockQty));
    }
    setStep("input");
    setQtyStr(defaultQty);
    setCustomSelected(false);
    setNotes("");
    setError(null);
  }, [open, material]);

  const available = material ? round4(material.stockQty) : 0;
  const qty = parseQtyInput(qtyStr);
  const isOverStock = qty > available;
  const isInvalidQty = qty <= 0 || isOverStock;
  const remainingAfter = round4(Math.max(0, available - qty));
  const matchesPreset = quickPresets.some((chip) => chip.value === qty);

  const estimatedLoss = (() => {
    if (!material || qty <= 0) return 0;
    if (material.batches && material.batches.length > 0) {
      return simulateFifoCost(material.batches, qty, material.unitPrice)
        .totalCogs;
    }
    return Math.round(qty * material.unitPrice);
  })();

  const handleSelectCustom = () => {
    setCustomSelected(true);
    setError(null);
    window.requestAnimationFrame(() => {
      qtyInputRef.current?.focus();
      qtyInputRef.current?.select();
    });
  };

  const handleStepQty = (direction: -1 | 1) => {
    const next = round4(qty + direction * qtyStep);
    const clamped = Math.min(available, Math.max(qtyStep, next));
    setQtyStr(String(round4(clamped)));
    setCustomSelected(true);
    setError(null);
  };

  const handleProceedToConfirm = (event: React.FormEvent) => {
    event.preventDefault();
    if (!material || isInvalidQty) return;
    setError(null);
    setStep("confirm");
  };

  const handleConfirmSubmit = async () => {
    if (!material || submitting || isInvalidQty) return;

    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/inventory/${material.id}/waste`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          qty,
          notes: notes.trim() || null,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;

      if (!res.ok) {
        setError(data?.error ?? "Gagal mencatat bahan rusak.");
        return;
      }

      onSuccess?.();
      onClose();
      router.refresh();
    } catch {
      setError("Koneksi terganggu. Silakan coba lagi.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <CenterModal
      open={open && material !== null}
      onClose={onClose}
      title={step === "confirm" ? "Konfirmasi Bahan Rusak" : "Catat Bahan Rusak"}
      subtitle={
        material
          ? `${material.name} · Stok tersedia: ${qtyFmt.format(available)} ${material.unit}`
          : undefined
      }
    >
      {material && step === "input" && (
        <form onSubmit={handleProceedToConfirm} className="space-y-4">
          {/* Unit-Aware Quick Presets + Explicit Custom Chip + Stepper Input */}
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label
                htmlFor="waste-qty-input"
                className="text-xs font-semibold text-burgundy-dark"
              >
                Jumlah Rusak ({material.unit})
              </label>
              <span className="text-[11px] font-medium text-muted-plum tabular-nums">
                Tersedia: {qtyFmt.format(available)} {material.unit}
              </span>
            </div>

            <div className="mb-2.5 flex flex-wrap gap-1.5">
              {quickPresets.map((chip) => {
                const active = !customSelected && qty === chip.value;
                const exceeds = chip.value > available;
                return (
                  <button
                    key={chip.value}
                    type="button"
                    disabled={exceeds}
                    onClick={() => {
                      setQtyStr(String(chip.value));
                      setCustomSelected(false);
                      setError(null);
                    }}
                    className={`min-h-[38px] min-w-[48px] flex-1 rounded-xl border px-2 text-xs font-semibold tabular-nums transition-all duration-150 active:scale-[0.97] disabled:opacity-35 ${
                      active
                        ? "border-burgundy bg-pale-pink/65 text-burgundy ring-2 ring-burgundy/15"
                        : "border-pale-pink bg-card-white text-burgundy-dark"
                    }`}
                  >
                    {chip.label}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={handleSelectCustom}
                className={`min-h-[38px] min-w-[68px] flex-1 rounded-xl border px-2.5 text-xs font-semibold transition-all duration-150 active:scale-[0.97] ${
                  customSelected || !matchesPreset
                    ? "border-burgundy bg-pale-pink/65 text-burgundy ring-2 ring-burgundy/15"
                    : "border-pale-pink bg-card-white text-burgundy-dark"
                }`}
              >
                Custom
              </button>
            </div>

            {/* Prominent Manual Stepper Input */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={qty <= qtyStep}
                onClick={() => handleStepQty(-1)}
                aria-label={`Kurangi ${qtyStep} ${material.unit}`}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-pale-pink bg-card-white text-burgundy-dark transition-transform duration-150 active:scale-[0.95] disabled:opacity-35"
              >
                <Minus className="h-4 w-4" strokeWidth={2.2} />
              </button>

              <div className="relative flex-1">
                <input
                  ref={qtyInputRef}
                  id="waste-qty-input"
                  type="text"
                  inputMode={fractional ? "decimal" : "numeric"}
                  value={qtyStr}
                  onFocus={() => setCustomSelected(true)}
                  onChange={(e) => {
                    setQtyStr(sanitizeQtyTyping(e.target.value, fractional));
                    setCustomSelected(true);
                    setError(null);
                  }}
                  placeholder={fractional ? "0.25" : "1"}
                  className="h-11 w-full rounded-2xl border border-pale-pink bg-blush-canvas/80 px-4 pr-14 text-center text-sm font-bold text-burgundy-dark tabular-nums outline-none focus:border-rose-gold focus:bg-card-white"
                />
                <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[11px] font-semibold text-muted-plum">
                  {material.unit}
                </span>
              </div>

              <button
                type="button"
                disabled={qty >= available}
                onClick={() => handleStepQty(1)}
                aria-label={`Tambah ${qtyStep} ${material.unit}`}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-pale-pink bg-card-white text-burgundy-dark transition-transform duration-150 active:scale-[0.95] disabled:opacity-35"
              >
                <Plus className="h-4 w-4" strokeWidth={2.2} />
              </button>
            </div>

            {isOverStock && (
              <p className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-danger-text">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                Jumlah melebihi stok tersedia ({qtyFmt.format(available)}{" "}
                {material.unit}).
              </p>
            )}
          </div>

          {/* Optional Note */}
          <div>
            <label
              htmlFor="waste-notes-input"
              className="mb-1 block text-xs font-semibold text-burgundy-dark"
            >
              Keterangan (Opsional)
            </label>
            <input
              id="waste-notes-input"
              type="text"
              maxLength={240}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Misal: Sobek pas dilipat / patah"
              className="h-11 w-full rounded-2xl border border-pale-pink bg-blush-canvas/80 px-3.5 text-sm text-burgundy-dark outline-none placeholder:text-muted-plum/60 focus:border-rose-gold focus:bg-card-white"
            />
          </div>

          {/* Live FIFO Loss & Remaining Stock Preview */}
          <div className="space-y-1.5 rounded-2xl border border-danger-text/20 bg-danger-bg/65 p-3.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-burgundy-dark">
                Estimasi kerugian FIFO
              </span>
              <span className="font-bold text-danger-text tabular-nums">
                ±{formatIDR(estimatedLoss)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-muted-plum">
                Sisa stok setelah dicatat
              </span>
              <span className="font-semibold text-burgundy-dark tabular-nums">
                {qtyFmt.format(remainingAfter)} {material.unit}
              </span>
            </div>
            <p className="border-t border-danger-text/15 pt-1.5 text-[10.5px] leading-snug text-muted-plum">
              Otomatis potong kloter terlama &amp; ikut mengurangi Laba Bersih
              Beranda.
            </p>
          </div>

          {error && (
            <p className="rounded-2xl bg-danger-bg px-3.5 py-2 text-xs font-medium text-danger-text">
              {error}
            </p>
          )}

          <m.button
            type="submit"
            whileTap={{ scale: 0.97 }}
            transition={SPRING_TAP}
            disabled={isInvalidQty}
            className="btn-burgundy flex h-12 w-full items-center justify-center gap-2 rounded-2xl px-4 text-sm font-semibold shadow-sm transition-transform duration-150 active:scale-[0.97] disabled:opacity-50"
          >
            <span>Lanjut Konfirmasi</span>
            <ArrowRight className="h-4 w-4" strokeWidth={2.2} />
          </m.button>
        </form>
      )}

      {material && step === "confirm" && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-danger-text/25 bg-danger-bg/70 p-4">
            <div className="mb-3 flex items-start gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-danger-text/15 text-danger-text">
                <AlertTriangle className="h-4 w-4" strokeWidth={2.2} />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-bold text-danger-text">
                  Periksa Sebelum Memotong Stok
                </p>
                <p className="mt-0.5 text-[11px] leading-snug text-burgundy-dark/80">
                  Catatan rusak ini bisa dibatalkan nanti lewat menu{" "}
                  <strong className="font-semibold">Riwayat Rusak</strong>.
                </p>
              </div>
            </div>

            <dl className="space-y-2 rounded-xl border border-danger-text/15 bg-card-white/85 p-3 text-xs">
              <div className="flex items-start justify-between gap-3">
                <dt className="shrink-0 text-muted-plum">Bahan</dt>
                <dd className="min-w-0 break-words text-right font-bold text-burgundy-dark">
                  {material.name}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="shrink-0 text-muted-plum">Dipotong</dt>
                <dd className="min-w-0 text-right font-bold text-danger-text tabular-nums">
                  −{qtyFmt.format(qty)} {material.unit}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="shrink-0 text-muted-plum">Perubahan Stok</dt>
                <dd className="min-w-0 text-right font-semibold text-burgundy-dark tabular-nums">
                  {qtyFmt.format(available)} → {qtyFmt.format(remainingAfter)}{" "}
                  {material.unit}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3 border-t border-danger-text/10 pt-2">
                <dt className="shrink-0 text-muted-plum">Dampak Laba Bersih</dt>
                <dd className="min-w-0 text-right font-bold text-danger-text tabular-nums">
                  −±{formatIDR(estimatedLoss)}
                </dd>
              </div>
              {notes.trim() && (
                <div className="border-t border-danger-text/10 pt-2">
                  <dt className="text-[10.5px] text-muted-plum">Keterangan</dt>
                  <dd className="mt-0.5 break-words text-xs font-medium text-burgundy-dark">
                    {notes.trim()}
                  </dd>
                </div>
              )}
            </dl>

            <p className="mt-2.5 text-[11px] font-medium text-amber-800">
              Laba Bersih Beranda berkurang ±{formatIDR(estimatedLoss)} dari
              kloter FIFO terlama.
            </p>
          </div>

          {error && (
            <p className="rounded-2xl bg-danger-bg px-3.5 py-2 text-xs font-medium text-danger-text">
              {error}
            </p>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => {
                setStep("input");
                setError(null);
              }}
              className="inline-flex h-12 shrink-0 items-center justify-center gap-1.5 rounded-2xl border border-pale-pink bg-card-white px-4 text-xs font-semibold text-burgundy-dark transition-transform duration-150 active:scale-[0.97] disabled:opacity-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2.2} />
              Ubah
            </button>

            <m.button
              type="button"
              whileTap={{ scale: 0.97 }}
              transition={SPRING_TAP}
              disabled={submitting || isInvalidQty}
              onClick={() => void handleConfirmSubmit()}
              className="flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-danger-text px-4 text-xs font-bold text-card-white shadow-sm transition-transform duration-150 active:scale-[0.97] disabled:opacity-50"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Scissors className="h-4 w-4" strokeWidth={2.1} />
              )}
              {submitting ? "Memproses..." : "Ya, Potong Stok & Laba"}
            </m.button>
          </div>
        </div>
      )}
    </CenterModal>
  );
}

export function WasteLogSavedBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-profit-bg px-2.5 py-0.5 text-[11px] font-semibold text-profit-text">
      <Check className="h-3 w-3" strokeWidth={2.4} />
      Tercatat
    </span>
  );
}
