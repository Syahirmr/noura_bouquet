"use client";

import { m } from "framer-motion";
import { AlertTriangle, CheckCircle2, Loader2, Sparkles } from "lucide-react";
import { useState } from "react";
import { CenterModal } from "./CenterModal";

export type ConfirmActionTone = "danger" | "emerald" | "warning" | "theme";

export type ConfirmActionDetail = {
  label: string;
  value: string;
  highlight?: boolean;
};

export type ConfirmActionModalProps = {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void> | void;
  title: string;
  description?: string;
  tone?: ConfirmActionTone;
  details: ConfirmActionDetail[];
  impactNote?: string;
  confirmLabel: string;
  cancelLabel?: string;
  isLoading?: boolean;
};

const SPRING_TAP = { type: "spring" as const, stiffness: 420, damping: 30 };

const TONE_STYLES: Record<
  ConfirmActionTone,
  {
    boxClass: string;
    iconBgClass: string;
    detailBorderClass: string;
    highlightValueClass: string;
    impactClass: string;
    confirmBtnClass: string;
    icon: "alert" | "check" | "sparkles";
  }
> = {
  danger: {
    boxClass: "border-danger-text/25 bg-danger-bg/70",
    iconBgClass: "bg-danger-text/15 text-danger-text",
    detailBorderClass: "border-danger-text/15",
    highlightValueClass: "text-danger-text",
    impactClass: "text-danger-text",
    confirmBtnClass: "bg-danger-text text-card-white shadow-sm",
    icon: "alert",
  },
  emerald: {
    boxClass: "border-profit-text/25 bg-profit-bg/75",
    iconBgClass: "bg-profit-text/15 text-profit-text",
    detailBorderClass: "border-profit-text/15",
    highlightValueClass: "text-profit-text",
    impactClass: "text-profit-text",
    confirmBtnClass: "bg-profit-text text-card-white shadow-sm",
    icon: "check",
  },
  warning: {
    boxClass: "border-amber-400/45 bg-amber-50/90",
    iconBgClass: "bg-amber-500/15 text-amber-800",
    detailBorderClass: "border-amber-400/30",
    highlightValueClass: "text-amber-800",
    impactClass: "text-amber-900",
    confirmBtnClass: "bg-amber-600 text-white shadow-sm",
    icon: "alert",
  },
  theme: {
    boxClass: "border-rose-gold/40 bg-blush-canvas/90",
    iconBgClass: "bg-pale-pink/75 text-burgundy",
    detailBorderClass: "border-pale-pink",
    highlightValueClass: "text-burgundy",
    impactClass: "text-burgundy-dark",
    confirmBtnClass: "btn-burgundy shadow-sm",
    icon: "sparkles",
  },
};

export function ConfirmActionModal({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  tone = "danger",
  details,
  impactNote,
  confirmLabel,
  cancelLabel = "Batal",
  isLoading = false,
}: ConfirmActionModalProps) {
  const [internalLoading, setInternalLoading] = useState(false);
  const busy = isLoading || internalLoading;
  const style = TONE_STYLES[tone];

  const handleConfirmClick = async () => {
    if (busy) return;
    setInternalLoading(true);
    try {
      await onConfirm();
    } finally {
      setInternalLoading(false);
    }
  };

  return (
    <CenterModal
      open={isOpen}
      onClose={() => {
        if (!busy) onClose();
      }}
      title={title}
      subtitle={description}
      closeOnBackdrop={false}
      elevated={true}
    >
      <div className="space-y-4">
        <div className={`rounded-2xl border p-3.5 ${style.boxClass}`}>
          <div className="mb-3 flex items-center gap-2.5">
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${style.iconBgClass}`}
            >
              {style.icon === "check" ? (
                <CheckCircle2 className="h-4.5 w-4.5" strokeWidth={2.2} />
              ) : style.icon === "sparkles" ? (
                <Sparkles className="h-4.5 w-4.5" strokeWidth={2.2} />
              ) : (
                <AlertTriangle className="h-4.5 w-4.5" strokeWidth={2.2} />
              )}
            </span>
            <p className="text-xs font-bold leading-snug text-burgundy-dark">
              Periksa rincian berikut sebelum melanjutkan
            </p>
          </div>

          {details.length > 0 && (
            <dl
              className={`space-y-2 rounded-xl border bg-card-white/92 p-3 text-xs ${style.detailBorderClass}`}
            >
              {details.map((row, idx) => (
                <div
                  key={`${row.label}-${idx}`}
                  className="flex items-start justify-between gap-3"
                >
                  <dt className="shrink-0 text-muted-plum">{row.label}</dt>
                  <dd
                    className={`min-w-0 break-words text-right tabular-nums ${
                      row.highlight
                        ? `font-bold ${style.highlightValueClass}`
                        : "font-semibold text-burgundy-dark"
                    }`}
                  >
                    {row.value}
                  </dd>
                </div>
              ))}
            </dl>
          )}

          {impactNote && (
            <p
              className={`mt-2.5 text-[11px] font-medium leading-relaxed ${style.impactClass}`}
            >
              {impactNote}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="min-h-[46px] shrink-0 whitespace-nowrap rounded-2xl border border-pale-pink bg-card-white px-4 text-xs font-semibold text-burgundy-dark transition-transform duration-150 active:scale-[0.97] disabled:opacity-50"
          >
            {cancelLabel}
          </button>

          <m.button
            type="button"
            whileTap={{ scale: 0.97 }}
            transition={SPRING_TAP}
            disabled={busy}
            onClick={() => void handleConfirmClick()}
            className={`flex min-h-[46px] min-w-0 flex-1 items-center justify-center gap-1.5 rounded-2xl px-3.5 text-center text-xs font-bold leading-snug transition-transform duration-150 active:scale-[0.97] disabled:opacity-55 ${style.confirmBtnClass}`}
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{confirmLabel}</span>
          </m.button>
        </div>
      </div>
    </CenterModal>
  );
}
