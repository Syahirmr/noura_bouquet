"use client";

import { m } from "framer-motion";
import {
  Camera,
  Check,
  ChevronRight,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Loader2,
  Palette,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { formatIDR } from "@/lib/format";
import { compressAvatarImage } from "@/lib/image-compress";
import { CenterModal } from "./CenterModal";
import { useTheme } from "./ThemeProvider";

export type HeroProfile = {
  displayName: string;
  subtitle: string;
  noteText: string | null;
  quoteText: string | null;
  avatarData: string | null;
};

const SPRING_TAP = { type: "spring" as const, stiffness: 420, damping: 30 };
const DEFAULT_AVATAR_PATH = "/images/owner-avatar.jpg";
const FALLBACK_AVATAR_PATH = "/images/logo.png";
const TOPUP_PRESETS = [
  { label: "+Rp50rb", amount: 50_000 },
  { label: "+Rp100rb", amount: 100_000 },
  { label: "+Rp250rb", amount: 250_000 },
];

type EditNoteSheetProps = {
  open: boolean;
  onClose: () => void;
  initialNote: string | null;
  onSaved: (profile: HeroProfile) => void;
};

export function EditNoteSheet({
  open,
  onClose,
  initialNote,
  onSaved,
}: EditNoteSheetProps) {
  const router = useRouter();
  const [note, setNote] = useState(initialNote ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setNote(initialNote ?? "");
      setError(null);
    }
  }, [open, initialNote]);

  const submitNote = async (value: string | null) => {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ noteText: value }),
      });
      const data = (await res.json().catch(() => null)) as {
        profile?: HeroProfile;
        error?: string;
      } | null;

      if (!res.ok || !data?.profile) {
        setError(data?.error ?? "Gagal menyimpan catatan.");
        return;
      }

      onSaved(data.profile);
      onClose();
      router.refresh();
    } catch {
      setError("Koneksi terganggu. Silakan coba lagi.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <CenterModal
      open={open}
      onClose={onClose}
      title="Catatan Hari Ini"
      subtitle="Muncul di gelembung kecil di atas foto profilmu"
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const trimmed = note.trim();
          void submitNote(trimmed.length > 0 ? trimmed : null);
        }}
        className="space-y-4"
      >
        <div>
          <textarea
            value={note}
            onChange={(event) => setNote(event.target.value.slice(0, 60))}
            rows={2}
            maxLength={60}
            placeholder="Misal: Semangat ngerangkai hari ini"
            className="w-full resize-none rounded-2xl border border-pale-pink bg-blush-canvas/80 px-4 py-3 text-sm text-burgundy-dark outline-none transition-colors placeholder:text-muted-plum/60 focus:border-rose-gold focus:bg-card-white"
          />
          <div className="mt-1.5 flex items-center justify-between text-[11px] text-muted-plum">
            <span>Kosongkan jika ingin disembunyikan</span>
            <span className="tabular-nums">{note.length}/60</span>
          </div>
        </div>

        {error && (
          <p className="rounded-2xl bg-danger-bg px-3.5 py-2 text-xs font-medium text-danger-text">
            {error}
          </p>
        )}

        <div className="flex items-center gap-2.5">
          {initialNote && (
            <m.button
              type="button"
              whileTap={{ scale: 0.96 }}
              transition={SPRING_TAP}
              disabled={saving}
              onClick={() => void submitNote(null)}
              aria-label="Hapus catatan"
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-pale-pink bg-blush-canvas text-danger-text disabled:opacity-50"
            >
              <Trash2 className="h-4 w-4" strokeWidth={1.9} />
            </m.button>
          )}
          <m.button
            type="submit"
            whileTap={{ scale: 0.97 }}
            transition={SPRING_TAP}
            disabled={saving}
            className="btn-burgundy flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl px-4 text-sm font-semibold text-card-white disabled:opacity-60"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Check className="h-4 w-4" strokeWidth={2.2} />
            )}
            Simpan Catatan
          </m.button>
        </div>
      </form>
    </CenterModal>
  );
}

type EditProfileSheetProps = {
  open: boolean;
  onClose: () => void;
  profile: HeroProfile;
  onSaved: (profile: HeroProfile) => void;
};

export function EditProfileSheet({
  open,
  onClose,
  profile,
  onSaved,
}: EditProfileSheetProps) {
  const router = useRouter();
  const { openThemeStudio } = useTheme();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [subtitle, setSubtitle] = useState(profile.subtitle);
  const [quoteText, setQuoteText] = useState(profile.quoteText ?? "");
  const [avatarDraft, setAvatarDraft] = useState<string | null | undefined>(
    undefined,
  );
  const [compressedKb, setCompressedKb] = useState<number | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [previewFallback, setPreviewFallback] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Backup & Google Sheets state
  const [sheetsStatusLoading, setSheetsStatusLoading] = useState(false);
  const [sheetsConfigured, setSheetsConfigured] = useState<boolean | null>(
    null,
  );
  const [sheetViewUrl, setSheetViewUrl] = useState<string | null>(null);
  const [syncingSheets, setSyncingSheets] = useState(false);
  const [syncedAtLabel, setSyncedAtLabel] = useState<string | null>(null);
  const [sheetsSyncError, setSheetsSyncError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setDisplayName(profile.displayName);
      setSubtitle(profile.subtitle);
      setQuoteText(profile.quoteText ?? "");
      setAvatarDraft(undefined);
      setCompressedKb(null);
      setPreviewFallback(false);
      setError(null);
      setSheetsSyncError(null);
    }
  }, [open, profile]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setSheetsStatusLoading(true);
    void fetch("/api/backup/sheets-sync", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: { configured?: boolean; sheetUrl?: string | null } | null,
        ) => {
          if (cancelled || !data) return;
          setSheetsConfigured(Boolean(data.configured));
          setSheetViewUrl(data.sheetUrl ?? null);
        },
      )
      .catch(() => {
        if (!cancelled) {
          setSheetsConfigured(false);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setSheetsStatusLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  const handleManualSheetsSync = async () => {
    if (syncingSheets) return;
    setSyncingSheets(true);
    setSheetsSyncError(null);
    try {
      const res = await fetch("/api/backup/sheets-sync", {
        method: "POST",
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        syncedAtWib?: string | null;
        error?: string | null;
      } | null;

      if (!res.ok || !data?.ok) {
        setSheetsSyncError(
          data?.error ?? "Gagal sinkronisasi ke Google Sheets.",
        );
        return;
      }

      setSyncedAtLabel(data.syncedAtWib ?? "Baru saja");
    } catch {
      setSheetsSyncError("Koneksi terganggu. Coba lagi sebentar.");
    } finally {
      setSyncingSheets(false);
    }
  };

  const effectiveAvatar =
    avatarDraft !== undefined ? avatarDraft : profile.avatarData;
  const previewSrc = previewFallback
    ? FALLBACK_AVATAR_PATH
    : effectiveAvatar || DEFAULT_AVATAR_PATH;

  const handleFileChange = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setCompressing(true);
    setError(null);
    try {
      const result = await compressAvatarImage(file);
      setAvatarDraft(result.dataUri);
      setCompressedKb(result.sizeKb);
      setPreviewFallback(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal memproses foto profil.",
      );
    } finally {
      setCompressing(false);
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmedName = displayName.trim();
    if (!trimmedName) {
      setError("Nama panggilan tidak boleh kosong.");
      return;
    }

    setSaving(true);
    setError(null);

    const payload: {
      displayName: string;
      subtitle: string;
      quoteText: string | null;
      avatarData?: string | null;
    } = {
      displayName: trimmedName,
      subtitle: subtitle.trim(),
      quoteText: quoteText.trim().length > 0 ? quoteText.trim() : null,
    };

    if (avatarDraft !== undefined) {
      payload.avatarData = avatarDraft;
    }

    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => null)) as {
        profile?: HeroProfile;
        error?: string;
      } | null;

      if (!res.ok || !data?.profile) {
        setError(data?.error ?? "Gagal menyimpan profil.");
        return;
      }

      onSaved(data.profile);
      onClose();
      router.refresh();
    } catch {
      setError("Koneksi terganggu. Silakan coba lagi.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <CenterModal
      open={open}
      onClose={onClose}
      title="Edit Profil & Foto"
      subtitle="Foto otomatis dikompresi ke 320×320 agar tetap ringan"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-center gap-4 rounded-2xl border border-pale-pink/80 bg-blush-canvas/70 p-3.5">
          <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-full border-2 border-pale-pink bg-card-white shadow-bento">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewSrc}
              alt="Pratinjau foto profil"
              onError={() => setPreviewFallback(true)}
              className="h-full w-full object-cover"
            />
          </div>

          <div className="min-w-0 flex-1 space-y-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(event) => void handleFileChange(event)}
              className="hidden"
            />
            <div className="flex flex-wrap items-center gap-2">
              <m.button
                type="button"
                whileTap={{ scale: 0.96 }}
                transition={SPRING_TAP}
                disabled={compressing || saving}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-pale-pink bg-card-white px-3.5 text-xs font-semibold text-burgundy shadow-sm disabled:opacity-60"
              >
                {compressing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Camera className="h-3.5 w-3.5" strokeWidth={2} />
                )}
                {compressing ? "Mengompres..." : "Ganti Foto"}
              </m.button>

              {effectiveAvatar && (
                <m.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  transition={SPRING_TAP}
                  disabled={compressing || saving}
                  onClick={() => {
                    setAvatarDraft(null);
                    setCompressedKb(null);
                    setPreviewFallback(false);
                  }}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl px-2.5 text-xs font-medium text-muted-plum transition-colors hover:bg-pale-pink/40"
                >
                  <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.9} />
                  Reset
                </m.button>
              )}
            </div>

            {compressedKb !== null ? (
              <p className="inline-flex items-center gap-1 rounded-full bg-profit-bg px-2.5 py-0.5 text-[11px] font-semibold text-profit-text tabular-nums">
                <Sparkles className="h-3 w-3" />
                Terkompresi · {compressedKb} KB
              </p>
            ) : (
              <p className="text-[11px] text-muted-plum">
                JPG, PNG, atau WebP · maks. 320px
              </p>
            )}
          </div>
        </div>

        <div>
          <label
            htmlFor="profile-display-name"
            className="mb-1.5 block text-xs font-semibold text-burgundy-dark"
          >
            Nama Panggilan
          </label>
          <input
            id="profile-display-name"
            type="text"
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value.slice(0, 30))}
            maxLength={30}
            className="h-11 w-full rounded-2xl border border-pale-pink bg-blush-canvas/80 px-4 text-sm text-burgundy-dark outline-none transition-colors focus:border-rose-gold focus:bg-card-white"
          />
        </div>

        <div>
          <label
            htmlFor="profile-subtitle"
            className="mb-1.5 block text-xs font-semibold text-burgundy-dark"
          >
            Subjudul Studio
          </label>
          <input
            id="profile-subtitle"
            type="text"
            value={subtitle}
            onChange={(event) => setSubtitle(event.target.value.slice(0, 45))}
            maxLength={45}
            placeholder="Noura Bouquet · Studio"
            className="h-11 w-full rounded-2xl border border-pale-pink bg-blush-canvas/80 px-4 text-sm text-burgundy-dark outline-none transition-colors placeholder:text-muted-plum/60 focus:border-rose-gold focus:bg-card-white"
          />
        </div>

        <div>
          <label
            htmlFor="profile-quote"
            className="mb-1.5 flex items-center justify-between text-xs font-semibold text-burgundy-dark"
          >
            <span>Kutipan Harian</span>
            <span className="font-normal text-muted-plum tabular-nums">
              {quoteText.length}/120
            </span>
          </label>
          <textarea
            id="profile-quote"
            value={quoteText}
            onChange={(event) => setQuoteText(event.target.value.slice(0, 120))}
            rows={2}
            maxLength={120}
            placeholder="Pelan-pelan, setiap tangkai jadi cerita."
            className="w-full resize-none rounded-2xl border border-pale-pink bg-blush-canvas/80 px-4 py-3 text-sm italic text-burgundy-dark outline-none transition-colors placeholder:text-muted-plum/60 focus:border-rose-gold focus:bg-card-white"
          />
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
          disabled={saving || compressing}
          className="btn-burgundy flex h-12 w-full items-center justify-center gap-2 rounded-2xl px-4 text-sm font-semibold disabled:opacity-60"
        >
          {saving ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Check className="h-4 w-4" strokeWidth={2.2} />
          )}
          Simpan Profil
        </m.button>
      </form>

      {/* Shortcut to Studio Tema & Background (hands off cleanly without stacking modals) */}
      <div className="mt-5 border-t border-pale-pink/90 pt-4">
        <m.button
          type="button"
          whileTap={{ scale: 0.98 }}
          transition={SPRING_TAP}
          onClick={() => {
            onClose();
            openThemeStudio();
          }}
          className="flex min-h-[52px] w-full items-center justify-between gap-3 rounded-2xl border border-pale-pink/90 bg-blush-canvas/80 px-3.5 py-2.5 text-left transition-colors active:bg-pale-pink/40"
        >
          <div className="flex min-w-0 items-center gap-3">
            <span
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[var(--theme-on-primary)] shadow-xs"
              style={{
                backgroundColor: "var(--theme-primary)",
                backgroundImage: "var(--theme-gradient)",
              }}
            >
              <Palette className="h-4 w-4" strokeWidth={2} />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold text-burgundy-dark">
                Atur Tema &amp; Background
              </p>
              <p className="truncate text-[11px] text-muted-plum">
                Preset warna, gradasi, dan foto latar studio
              </p>
            </div>
          </div>
          <ChevronRight
            className="h-4 w-4 shrink-0 text-muted-plum"
            strokeWidth={2}
          />
        </m.button>
      </div>

      {/* Backup & Google Sheets Controls */}
      <div className="mt-5 space-y-2.5 border-t border-pale-pink/90 pt-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <FileSpreadsheet
              className="h-4 w-4 text-burgundy"
              strokeWidth={1.9}
            />
            <h3 className="text-xs font-bold text-burgundy-dark">
              Backup &amp; Google Sheets
            </h3>
          </div>
          {syncedAtLabel ? (
            <span className="rounded-full bg-profit-bg px-2.5 py-0.5 text-[10px] font-semibold text-profit-text tabular-nums">
              Tersinkron · {syncedAtLabel}
            </span>
          ) : sheetsConfigured === false ? (
            <span className="rounded-full bg-blush-canvas px-2.5 py-0.5 text-[10px] font-medium text-muted-plum">
              Belum dihubungkan
            </span>
          ) : null}
        </div>

        <div className="rounded-2xl border border-pale-pink/85 bg-blush-canvas/75 p-3 space-y-2.5">
          {sheetsConfigured === false && !sheetsStatusLoading && (
            <p className="text-[11px] font-medium text-muted-plum">
              Google Sheets belum dihubungkan di pengaturan server.
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <m.button
              type="button"
              whileTap={{ scale: 0.96 }}
              transition={SPRING_TAP}
              disabled={
                syncingSheets ||
                sheetsStatusLoading ||
                sheetsConfigured === false
              }
              onClick={() => void handleManualSheetsSync()}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-2xl border border-rose-gold/55 bg-card-white px-3.5 text-xs font-semibold text-burgundy shadow-sm disabled:opacity-50"
            >
              {syncingSheets ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" strokeWidth={2} />
              )}
              {syncingSheets ? "Menyinkronkan..." : "Sync ke Sheets"}
            </m.button>

            {sheetViewUrl && (
              <a
                href={sheetViewUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-2xl border border-pale-pink bg-pale-pink/40 px-3.5 text-xs font-semibold text-burgundy-dark transition-colors active:bg-pale-pink/65"
              >
                Buka Sheets
                <ExternalLink className="h-3.5 w-3.5" strokeWidth={2} />
              </a>
            )}
          </div>

          {sheetsSyncError && (
            <p className="rounded-xl bg-danger-bg px-3 py-2 text-[11px] font-medium text-danger-text">
              {sheetsSyncError}
            </p>
          )}

          <a
            href="/api/backup/json"
            download
            className="flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border border-pale-pink/90 bg-card-white/85 px-3 text-[11px] font-semibold text-muted-plum transition-colors active:bg-pale-pink/35"
          >
            <Download className="h-3.5 w-3.5" strokeWidth={2} />
            Backup Mentah (.json)
          </a>

          <p className="text-[10.5px] leading-relaxed text-muted-plum">
            Order Selesai, Belanja, dan perubahan Stok otomatis masuk ke Google
            Sheets.
          </p>
        </div>
      </div>
    </CenterModal>
  );
}

type BudgetManagerSheetProps = {
  open: boolean;
  onClose: () => void;
  budgetName: string;
  initialAmount: number;
  remainingBudget: number;
  onSaved: (budget: { name: string; initialAmount: number }) => void;
};

export function BudgetManagerSheet({
  open,
  onClose,
  budgetName,
  initialAmount,
  remainingBudget,
  onSaved,
}: BudgetManagerSheetProps) {
  const router = useRouter();
  const [tab, setTab] = useState<"topup" | "set">("topup");
  const [topupInput, setTopupInput] = useState("100000");
  const [nameInput, setNameInput] = useState(budgetName);
  const [totalInput, setTotalInput] = useState(String(initialAmount));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setTab("topup");
      setTopupInput("100000");
      setNameInput(budgetName);
      setTotalInput(String(initialAmount));
      setError(null);
    }
  }, [open, budgetName, initialAmount]);

  const parsedTopup = Number(topupInput.replace(/[^\d]/g, "")) || 0;
  const parsedTotal = Number(totalInput.replace(/[^\d]/g, "")) || 0;
  const totalSpent = initialAmount - remainingBudget;
  const previewRemaining =
    tab === "topup"
      ? remainingBudget + parsedTopup
      : parsedTotal - totalSpent;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    let payload:
      | { mode: "topup"; amount: number }
      | { mode: "set"; name: string; initialAmount: number };

    if (tab === "topup") {
      if (parsedTopup < 1) {
        setError("Masukkan nominal tambahan minimal Rp1.");
        return;
      }
      payload = { mode: "topup", amount: parsedTopup };
    } else {
      const trimmedName = nameInput.trim();
      if (!trimmedName) {
        setError("Nama modal wajib diisi.");
        return;
      }
      payload = {
        mode: "set",
        name: trimmedName,
        initialAmount: parsedTotal,
      };
    }

    setSaving(true);
    try {
      const res = await fetch("/api/budget", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => null)) as {
        budget?: { name: string; initialAmount: number };
        error?: string;
      } | null;

      if (!res.ok || !data?.budget) {
        setError(data?.error ?? "Gagal memperbarui modal.");
        return;
      }

      onSaved(data.budget);
      onClose();
      router.refresh();
    } catch {
      setError("Koneksi terganggu. Silakan coba lagi.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <CenterModal
      open={open}
      onClose={onClose}
      title="Atur Modal"
      subtitle={budgetName}
    >
      <div className="mb-4 grid grid-cols-2 gap-1.5 rounded-2xl border border-pale-pink/80 bg-blush-canvas p-1">
        {(
          [
            { id: "topup", label: "Tambah Modal" },
            { id: "set", label: "Atur Total" },
          ] as const
        ).map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                setError(null);
              }}
              className={`relative min-h-[44px] rounded-xl text-xs font-semibold transition-colors ${
                active ? "text-burgundy-dark" : "text-muted-plum"
              }`}
            >
              {active && (
                <m.div
                  layoutId="budget-sheet-tab"
                  transition={SPRING_TAP}
                  className="surface-card absolute inset-0 rounded-xl"
                />
              )}
              <span className="relative z-10">{item.label}</span>
            </button>
          );
        })}
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {tab === "topup" ? (
          <>
            <div className="grid grid-cols-3 gap-2">
              {TOPUP_PRESETS.map((preset) => {
                const selected = parsedTopup === preset.amount;
                return (
                  <m.button
                    key={preset.amount}
                    type="button"
                    whileTap={{ scale: 0.95 }}
                    transition={SPRING_TAP}
                    onClick={() => setTopupInput(String(preset.amount))}
                    className={`min-h-[44px] rounded-2xl border text-xs font-semibold tabular-nums transition-colors ${
                      selected
                        ? "border-burgundy bg-piggy-pink/60 text-burgundy"
                        : "border-pale-pink bg-card-white text-burgundy-dark"
                    }`}
                  >
                    {preset.label}
                  </m.button>
                );
              })}
            </div>

            <div>
              <label
                htmlFor="budget-topup-amount"
                className="mb-1.5 block text-xs font-semibold text-burgundy-dark"
              >
                Nominal Tambahan (Rp)
              </label>
              <input
                id="budget-topup-amount"
                type="text"
                inputMode="numeric"
                value={topupInput}
                onChange={(event) =>
                  setTopupInput(event.target.value.replace(/[^\d]/g, ""))
                }
                placeholder="100000"
                className="h-12 w-full rounded-2xl border border-pale-pink bg-blush-canvas/80 px-4 text-base font-semibold text-burgundy-dark tabular-nums outline-none transition-colors focus:border-rose-gold focus:bg-card-white"
              />
            </div>
          </>
        ) : (
          <>
            <div>
              <label
                htmlFor="budget-name"
                className="mb-1.5 block text-xs font-semibold text-burgundy-dark"
              >
                Nama Modal
              </label>
              <input
                id="budget-name"
                type="text"
                value={nameInput}
                onChange={(event) =>
                  setNameInput(event.target.value.slice(0, 50))
                }
                maxLength={50}
                className="h-11 w-full rounded-2xl border border-pale-pink bg-blush-canvas/80 px-4 text-sm text-burgundy-dark outline-none transition-colors focus:border-rose-gold focus:bg-card-white"
              />
            </div>

            <div>
              <label
                htmlFor="budget-total-amount"
                className="mb-1.5 block text-xs font-semibold text-burgundy-dark"
              >
                Total Modal Awal (Rp)
              </label>
              <input
                id="budget-total-amount"
                type="text"
                inputMode="numeric"
                value={totalInput}
                onChange={(event) =>
                  setTotalInput(event.target.value.replace(/[^\d]/g, ""))
                }
                placeholder="250000"
                className="h-12 w-full rounded-2xl border border-pale-pink bg-blush-canvas/80 px-4 text-base font-semibold text-burgundy-dark tabular-nums outline-none transition-colors focus:border-rose-gold focus:bg-card-white"
              />
            </div>
          </>
        )}

        <div className="flex items-center justify-between rounded-2xl border border-pale-pink/80 bg-blush-canvas/70 px-4 py-3">
          <div>
            <p className="text-[11px] font-medium text-muted-plum">
              {tab === "topup" ? "Modal baru" : "Sisa modal nanti"}
            </p>
            <p className="text-sm font-bold text-burgundy-dark tabular-nums">
              {tab === "topup"
                ? formatIDR(initialAmount + parsedTopup)
                : formatIDR(previewRemaining)}
            </p>
          </div>
          {tab === "topup" && (
            <div className="text-right">
              <p className="text-[11px] font-medium text-muted-plum">
                Sisa jadi
              </p>
              <p className="text-sm font-bold text-profit-text tabular-nums">
                {formatIDR(previewRemaining)}
              </p>
            </div>
          )}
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
          disabled={saving}
          className="btn-burgundy flex h-12 w-full items-center justify-center gap-2 rounded-2xl px-4 text-sm font-semibold text-card-white disabled:opacity-60"
        >
          {saving ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Check className="h-4 w-4" strokeWidth={2.2} />
          )}
          {tab === "topup" ? "Tambahkan ke Modal" : "Simpan Perubahan Modal"}
        </m.button>
      </form>
    </CenterModal>
  );
}
