"use client";

import { m } from "framer-motion";
import { AlertTriangle, Check, Loader2, Scissors } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { simulateFifoCost, type InventoryBatchDTO } from "@/lib/fifo";
import { formatIDR } from "@/lib/format";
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

const SPRING_TAP = { type: "spring" as const, stiffness: 420, damping: 30 };

const FRACTION_CHIPS: ReadonlyArray<{ label: string; value: number }> = [
  { label: "¼ (0,25)", value: 0.25 },
  { label: "½ (0,5)", value: 0.5 },
  { label: "¾ (0,75)", value: 0.75 },
  { label: "1", value: 1 },
];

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

function sanitizeDecimalTyping(raw: string): string {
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
  const [qtyStr, setQtyStr] = useState("0.5");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !material) return;
    const defaultQty =
      material.stockQty >= 1
        ? "1"
        : material.stockQty >= 0.5
          ? "0.5"
          : material.stockQty >= 0.25
            ? "0.25"
            : String(round4(material.stockQty));
    setQtyStr(defaultQty);
    setNotes("");
    setError(null);
  }, [open, material]);

  const available = material ? round4(material.stockQty) : 0;
  const qty = parseQtyInput(qtyStr);
  const isOverStock = qty > available;
  const isInvalidQty = qty <= 0 || isOverStock;
  const remainingAfter = round4(Math.max(0, available - qty));

  const estimatedLoss = (() => {
    if (!material || qty <= 0) return 0;
    if (material.batches && material.batches.length > 0) {
      return simulateFifoCost(material.batches, qty, material.unitPrice)
        .totalCogs;
    }
    return Math.round(qty * material.unitPrice);
  })();

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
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
      title="Catat Bahan Rusak"
      subtitle={
        material
          ? `${material.name} · Stok tersedia: ${qtyFmt.format(available)} ${material.unit}`
          : undefined
      }
    >
      {material && (
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Fractional Quick Chips + Decimal Input */}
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

            <div className="mb-2 grid grid-cols-4 gap-1.5">
              {FRACTION_CHIPS.map((chip) => {
                const active = qty === chip.value;
                const exceeds = chip.value > available;
                return (
                  <button
                    key={chip.value}
                    type="button"
                    disabled={exceeds}
                    onClick={() => {
                      setQtyStr(String(chip.value));
                      setError(null);
                    }}
                    className={`min-h-[38px] rounded-xl border text-[11px] font-semibold tabular-nums transition-colors disabled:opacity-35 ${
                      active
                        ? "border-burgundy bg-pale-pink/65 text-burgundy"
                        : "border-pale-pink bg-card-white text-burgundy-dark"
                    }`}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>

            <input
              id="waste-qty-input"
              type="text"
              inputMode="decimal"
              value={qtyStr}
              onChange={(e) => {
                setQtyStr(sanitizeDecimalTyping(e.target.value));
                setError(null);
              }}
              placeholder="0.25"
              className="h-11 w-full rounded-2xl border border-pale-pink bg-blush-canvas/80 px-4 text-sm font-bold text-burgundy-dark tabular-nums outline-none focus:border-rose-gold focus:bg-card-white"
            />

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
              Otomatis potong stok &amp; ikut mengurangi Laba Bersih Beranda.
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
            disabled={submitting || isInvalidQty}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-danger-text px-4 text-sm font-semibold text-card-white shadow-sm disabled:opacity-50"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Scissors className="h-4 w-4" strokeWidth={2.1} />
            )}
            {submitting ? "Mencatat..." : "Catat Bahan Rusak"}
          </m.button>
        </form>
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
