"use client";

import { m, useReducedMotion } from "framer-motion";
import {
  AlertCircle,
  Camera,
  Crop,
  ImagePlus,
  Loader2,
  RotateCw,
  ScanLine,
  Sparkles,
  Wand2,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  type CompressedReceiptResult,
  type ReceiptCropInsets,
  type ReceiptImageSource,
  type ReceiptRotation,
  prepareReceiptForScan,
} from "@/lib/image-compress";
import { CenterModal } from "./CenterModal";

export type ScannedReceiptResponse = {
  purchaseDate: string | null;
  storeName: string | null;
  paymentMethod: "Transfer" | "Cash" | null;
  fundingSource: string | null;
  discountAmount: number;
  printedTotal: number | null;
  items: {
    name: string;
    category: "material" | "fee";
    totalPrice: number;
    qty: number | null;
  }[];
  confidenceNote: string | null;
};

type ReceiptScannerModalProps = {
  open: boolean;
  onClose: () => void;
  onScanSuccess: (scan: ScannedReceiptResponse, sizeKb: number) => void;
  onFallbackManual: () => void;
};

type ScannerStage = "source" | "camera" | "review" | "scanning";

const SPRING_TAP = { type: "spring" as const, stiffness: 420, damping: 30 };

const ZERO_CROP: ReceiptCropInsets = {
  top: 0,
  bottom: 0,
  left: 0,
  right: 0,
};

export function ReceiptScannerModal({
  open,
  onClose,
  onScanSuccess,
  onFallbackManual,
}: ReceiptScannerModalProps) {
  const prefersReducedMotion = useReducedMotion();

  const [stage, setStage] = useState<ScannerStage>("source");
  const [rawSource, setRawSource] = useState<ReceiptImageSource | null>(null);
  const [rotateDeg, setRotateDeg] = useState<ReceiptRotation>(0);
  const [enhanceText, setEnhanceText] = useState(true);
  const [cropOpen, setCropOpen] = useState(false);
  const [crop, setCrop] = useState<ReceiptCropInsets>(ZERO_CROP);

  const [prepared, setPrepared] = useState<CompressedReceiptResult | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [cameraStarting, setCameraStarting] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const cameraFallbackInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  const stopCameraStream = useCallback(() => {
    const activeStream = streamRef.current;
    if (activeStream) {
      for (const track of activeStream.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const resetScannerState = useCallback(() => {
    stopCameraStream();
    setStage("source");
    setRawSource(null);
    setRotateDeg(0);
    setEnhanceText(true);
    setCropOpen(false);
    setCrop(ZERO_CROP);
    setPrepared(null);
    setPreparing(false);
    setScanError(null);
    setCameraStarting(false);
  }, [stopCameraStream]);

  // Reset and guarantee camera track cleanup whenever modal closes or unmounts
  useEffect(() => {
    if (!open) {
      resetScannerState();
    }
    return () => {
      stopCameraStream();
    };
  }, [open, resetScannerState, stopCameraStream]);

  // Attach live stream once the camera video element mounts
  useEffect(() => {
    if (stage !== "camera") return;
    const videoEl = videoRef.current;
    const stream = streamRef.current;
    if (!videoEl || !stream) return;

    videoEl.srcObject = stream;
    void videoEl.play().catch(() => {
      // Autoplay might settle after metadata loads
    });
  }, [stage]);

  // Re-render processed canvas preview whenever source / rotation / crop / enhancement changes
  useEffect(() => {
    if (stage !== "review" || !rawSource) return;

    let cancelled = false;
    setPreparing(true);

    const timer = window.setTimeout(() => {
      void prepareReceiptForScan(rawSource, {
        rotateDeg,
        crop,
        enhanceText,
      })
        .then((result) => {
          if (cancelled) return;
          setPrepared(result);
          setPreparing(false);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          setPreparing(false);
          setScanError(
            err instanceof Error
              ? err.message
              : "Gagal memproses foto struk. Coba pilih foto lain.",
          );
        });
    }, 45);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [stage, rawSource, rotateDeg, crop, enhanceText]);

  const enterReviewStage = useCallback(
    (source: ReceiptImageSource, origin: "camera" | "gallery") => {
      stopCameraStream();
      setRawSource(source);
      setRotateDeg(0);
      setEnhanceText(origin === "camera");
      setCropOpen(false);
      setCrop(ZERO_CROP);
      setPrepared(null);
      setScanError(null);
      setStage("review");
    },
    [stopCameraStream],
  );

  const handleStartLiveCamera = async () => {
    setScanError(null);

    const hasMediaDevices =
      typeof navigator !== "undefined" &&
      Boolean(navigator.mediaDevices?.getUserMedia);

    if (!hasMediaDevices) {
      cameraFallbackInputRef.current?.click();
      return;
    }

    setCameraStarting(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      });

      streamRef.current = stream;
      setCameraStarting(false);
      setStage("camera");
    } catch {
      // Fallback gracefully to native camera file picker when permission denied or unsupported
      stopCameraStream();
      setCameraStarting(false);
      cameraFallbackInputRef.current?.click();
    }
  };

  const handleCaptureFromViewfinder = () => {
    const videoEl = videoRef.current;
    if (!videoEl || videoEl.videoWidth === 0 || videoEl.videoHeight === 0) {
      setScanError("Kamera belum siap. Tunggu sebentar lalu jepret ulang.");
      return;
    }

    const snapCanvas = document.createElement("canvas");
    snapCanvas.width = videoEl.videoWidth;
    snapCanvas.height = videoEl.videoHeight;
    const ctx = snapCanvas.getContext("2d");
    if (!ctx) {
      setScanError("Browser tidak mendukung pengambilan gambar kamera.");
      return;
    }

    ctx.drawImage(videoEl, 0, 0, snapCanvas.width, snapCanvas.height);
    enterReviewStage(snapCanvas, "camera");
  };

  const handleFileInputChange = (
    event: React.ChangeEvent<HTMLInputElement>,
    origin: "camera" | "gallery",
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    const lowerName = file.name.toLowerCase();
    if (
      !file.type.startsWith("image/") ||
      file.type === "image/svg+xml" ||
      lowerName.endsWith(".svg")
    ) {
      setScanError(
        "Format tidak didukung. Pilih foto struk JPG, PNG, atau WebP.",
      );
      return;
    }

    enterReviewStage(file, origin);
  };

  const handleRotate90 = () => {
    setRotateDeg((prev) => {
      if (prev === 0) return 90;
      if (prev === 90) return 180;
      if (prev === 180) return 270;
      return 0;
    });
  };

  const handleUpdateCrop = (side: keyof ReceiptCropInsets, pctInt: number) => {
    const clamped = Math.min(30, Math.max(0, pctInt)) / 100;
    setCrop((prev) => ({ ...prev, [side]: clamped }));
  };

  const handleRunAiScan = async () => {
    if (!prepared || preparing) return;

    setScanError(null);
    setStage("scanning");

    try {
      const res = await fetch("/api/receipts/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageBase64: prepared.base64,
          mimeType: prepared.mimeType,
        }),
      });

      const data = (await res.json().catch(() => null)) as {
        scan?: ScannedReceiptResponse;
        error?: string;
      } | null;

      if (!res.ok || !data?.scan) {
        setScanError(
          data?.error ?? "Gagal membaca struk dengan AI. Silakan coba lagi.",
        );
        setStage("review");
        return;
      }

      const sizeKb = prepared.sizeKb;
      resetScannerState();
      onScanSuccess(data.scan, sizeKb);
    } catch {
      setScanError(
        "Koneksi terganggu saat mengirim struk ke AI. Periksa internet lalu coba lagi.",
      );
      setStage("review");
    }
  };

  const hasCrop =
    crop.top > 0 || crop.bottom > 0 || crop.left > 0 || crop.right > 0;

  const modalTitle =
    stage === "camera"
      ? "Kamera Struk"
      : stage === "review"
        ? "Pratinjau & Pertajam"
        : stage === "scanning"
          ? "Membaca Struk AI"
          : "Scan Struk AI";

  const modalSubtitle =
    stage === "camera"
      ? "Posisikan kertas struk tegak lurus di dalam bingkai"
      : stage === "review"
        ? "Pastikan angka & nama item terbaca jelas sebelum dikirim ke AI"
        : stage === "scanning"
          ? "Mengekstrak toko, daftar item, diskon, & total"
          : "Foto struk kertas atau screenshot TikTok Shop, Shopee, & Tokopedia";

  return (
    <>
      {/* Native fallback camera picker & gallery picker */}
      <input
        ref={cameraFallbackInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={(e) => handleFileInputChange(e, "camera")}
        className="hidden"
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => handleFileInputChange(e, "gallery")}
        className="hidden"
      />

      <CenterModal
        open={open}
        onClose={() => {
          if (stage === "scanning") return;
          stopCameraStream();
          onClose();
        }}
        title={modalTitle}
        subtitle={modalSubtitle}
      >
        <div className="space-y-3.5">
          {/* STAGE 1A: PILIH SUMBER */}
          {stage === "source" && (
            <>
              <div className="grid grid-cols-2 gap-2.5">
                <m.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  transition={SPRING_TAP}
                  disabled={cameraStarting}
                  onClick={() => void handleStartLiveCamera()}
                  className="surface-velvet flex min-h-[118px] flex-col items-center justify-center gap-2 rounded-[22px] p-4 text-center text-blush-canvas disabled:opacity-75"
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-blush-canvas/15 text-piggy-pink">
                    {cameraStarting ? (
                      <Loader2 className="h-5 w-5 animate-spin" />
                    ) : (
                      <Camera className="h-5 w-5" strokeWidth={1.9} />
                    )}
                  </span>
                  <span className="text-xs font-semibold">Kamera Struk</span>
                  <span className="text-[10px] text-pale-pink/75">
                    Bingkai &amp; pertajam teks
                  </span>
                </m.button>

                <m.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  transition={SPRING_TAP}
                  onClick={() => galleryInputRef.current?.click()}
                  className="surface-ceramic flex min-h-[118px] flex-col items-center justify-center gap-2 rounded-[22px] p-4 text-center text-burgundy-dark"
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-piggy-pink/55 text-burgundy">
                    <ImagePlus className="h-5 w-5" strokeWidth={1.9} />
                  </span>
                  <span className="text-xs font-semibold">
                    Galeri / Screenshot
                  </span>
                  <span className="text-[10px] text-muted-plum">
                    JPG, PNG, atau WebP
                  </span>
                </m.button>
              </div>

              <p className="rounded-2xl border border-pale-pink/80 bg-blush-canvas/75 px-3.5 py-2.5 text-[11px] leading-relaxed text-muted-plum">
                Kamu bisa{" "}
                <strong className="text-burgundy-dark">
                  potong pinggiran &amp; pertajam teks
                </strong>{" "}
                terlebih dulu sebelum dikirim ke AI, lalu koreksi di form{" "}
                <strong className="text-burgundy-dark">Catat Belanja</strong>.
              </p>

              {scanError && (
                <div className="flex items-start gap-2 rounded-2xl bg-danger-bg px-3.5 py-2.5 text-xs font-medium text-danger-text">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{scanError}</span>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  stopCameraStream();
                  onFallbackManual();
                }}
                className="min-h-[44px] w-full rounded-2xl border border-pale-pink bg-card-white text-xs font-semibold text-burgundy"
              >
                Input Manual Saja
              </button>
            </>
          )}

          {/* STAGE 1B: LIVE REAR-CAMERA VIEWFINDER */}
          {stage === "camera" && (
            <div className="space-y-3">
              <div className="relative mx-auto aspect-[3/4] max-h-[50dvh] w-full overflow-hidden rounded-[22px] bg-[#22060B] shadow-inner">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="h-full w-full object-cover"
                />

                {/* Vertical receipt guide frame with 4 rose-gold corner brackets */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-7 inset-y-5 rounded-2xl shadow-[0_0_0_9999px_rgba(34,6,11,0.36)]"
                >
                  <span className="absolute left-0 top-0 h-7 w-7 rounded-tl-xl border-l-[3px] border-t-[3px] border-piggy-pink" />
                  <span className="absolute right-0 top-0 h-7 w-7 rounded-tr-xl border-r-[3px] border-t-[3px] border-piggy-pink" />
                  <span className="absolute bottom-0 left-0 h-7 w-7 rounded-bl-xl border-b-[3px] border-l-[3px] border-piggy-pink" />
                  <span className="absolute bottom-0 right-0 h-7 w-7 rounded-br-xl border-b-[3px] border-r-[3px] border-piggy-pink" />
                </div>

                {/* Floating framing hint */}
                <div className="pointer-events-none absolute inset-x-3 top-2.5 flex justify-center">
                  <span className="rounded-full bg-[#22060B]/75 px-3 py-1 text-[10px] font-semibold text-blush-canvas backdrop-blur-sm">
                    Posisikan struk pas di dalam bingkai
                  </span>
                </div>
              </div>

              {scanError && (
                <p className="rounded-2xl bg-danger-bg px-3.5 py-2 text-xs font-medium text-danger-text">
                  {scanError}
                </p>
              )}

              {/* Viewfinder controls: Gallery | Shutter | Cancel */}
              <div className="flex items-center justify-between gap-2 px-1">
                <button
                  type="button"
                  onClick={() => {
                    stopCameraStream();
                    setStage("source");
                    galleryInputRef.current?.click();
                  }}
                  className="min-h-[44px] rounded-full border border-pale-pink bg-card-white px-4 text-xs font-semibold text-burgundy"
                >
                  Galeri
                </button>

                <m.button
                  type="button"
                  whileTap={{ scale: 0.92 }}
                  transition={SPRING_TAP}
                  onClick={handleCaptureFromViewfinder}
                  aria-label="Ambil Foto Struk"
                  className="flex h-[58px] w-[58px] items-center justify-center rounded-full border-[3px] border-burgundy bg-blush-canvas p-1 shadow-[0_8px_20px_rgba(91,15,27,0.22)]"
                >
                  <span className="btn-burgundy flex h-full w-full items-center justify-center rounded-full text-blush-canvas">
                    <Camera className="h-5 w-5" strokeWidth={2} />
                  </span>
                </m.button>

                <button
                  type="button"
                  onClick={() => {
                    stopCameraStream();
                    setStage("source");
                  }}
                  className="min-h-[44px] rounded-full border border-pale-pink bg-card-white px-4 text-xs font-semibold text-muted-plum"
                >
                  Batal
                </button>
              </div>
            </div>
          )}

          {/* STAGE 2: PRATINJAU, POTONG & PERTAJAM */}
          {stage === "review" && (
            <div className="space-y-3">
              <div className="relative mx-auto flex h-[220px] w-full items-center justify-center overflow-hidden rounded-[22px] border border-pale-pink bg-blush-canvas">
                {prepared?.previewUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={prepared.previewUrl}
                    alt="Pratinjau foto struk sebelum dipindai AI"
                    className={`h-full w-full object-contain transition-opacity duration-150 ${
                      preparing ? "opacity-65" : "opacity-100"
                    }`}
                  />
                ) : (
                  <Loader2 className="h-7 w-7 animate-spin text-burgundy" />
                )}

                {enhanceText && (
                  <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-burgundy/88 px-2.5 py-1 text-[10px] font-semibold text-blush-canvas backdrop-blur-sm">
                    <Sparkles className="h-3 w-3 text-piggy-pink" />
                    Pertajam ON
                  </span>
                )}

                {prepared && (
                  <span className="absolute right-2.5 top-2.5 rounded-full bg-[#22060B]/80 px-2.5 py-1 text-[10px] font-semibold text-blush-canvas tabular-nums backdrop-blur-sm">
                    {preparing ? "Memproses..." : `${prepared.sizeKb} KB`}
                  </span>
                )}
              </div>

              {/* Compact Tactile Toolbar */}
              <div className="grid grid-cols-3 gap-2">
                <m.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  transition={SPRING_TAP}
                  onClick={() => setEnhanceText((v) => !v)}
                  className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-2xl border px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                    enhanceText
                      ? "border-burgundy bg-burgundy text-blush-canvas"
                      : "border-pale-pink bg-card-white text-burgundy-dark"
                  }`}
                >
                  <Wand2 className="h-3.5 w-3.5" strokeWidth={2} />
                  <span>Pertajam Teks</span>
                </m.button>

                <m.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  transition={SPRING_TAP}
                  onClick={handleRotate90}
                  className="flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-2xl border border-pale-pink bg-card-white px-2 py-1.5 text-[11px] font-semibold text-burgundy-dark"
                >
                  <RotateCw className="h-3.5 w-3.5" strokeWidth={2} />
                  <span>Putar 90°</span>
                </m.button>

                <m.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  transition={SPRING_TAP}
                  onClick={() => setCropOpen((v) => !v)}
                  className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-2xl border px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                    cropOpen || hasCrop
                      ? "border-burgundy bg-piggy-pink/65 text-burgundy"
                      : "border-pale-pink bg-card-white text-burgundy-dark"
                  }`}
                >
                  <Crop className="h-3.5 w-3.5" strokeWidth={2} />
                  <span>Potong Pinggir</span>
                </m.button>
              </div>

              {/* Collapsible Crop Inset Sliders */}
              {cropOpen && (
                <div className="space-y-2.5 rounded-2xl border border-pale-pink/90 bg-blush-canvas/85 p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-burgundy-dark">
                      Potong Pinggiran Meja / Background
                    </span>
                    {hasCrop && (
                      <button
                        type="button"
                        onClick={() => setCrop(ZERO_CROP)}
                        className="text-[11px] font-semibold text-burgundy underline underline-offset-2"
                      >
                        Reset
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-x-3 gap-y-2">
                    {(
                      [
                        { key: "top", label: "Atas" },
                        { key: "bottom", label: "Bawah" },
                        { key: "left", label: "Kiri" },
                        { key: "right", label: "Kanan" },
                      ] as const
                    ).map(({ key, label }) => {
                      const pct = Math.round(crop[key] * 100);
                      return (
                        <label key={key} className="block space-y-1">
                          <div className="flex items-center justify-between text-[10px] font-semibold text-muted-plum">
                            <span>{label}</span>
                            <span className="text-burgundy-dark tabular-nums">
                              {pct}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={30}
                            step={2}
                            value={pct}
                            onChange={(e) =>
                              handleUpdateCrop(key, Number(e.target.value))
                            }
                            className="h-1.5 w-full cursor-pointer accent-burgundy"
                          />
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {scanError && (
                <div className="space-y-2 rounded-2xl bg-danger-bg px-3.5 py-2.5 text-xs font-medium text-danger-text">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{scanError}</span>
                  </div>
                </div>
              )}

              {/* Primary CTA + Secondary Actions */}
              <div className="space-y-2 pt-0.5">
                <m.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  transition={SPRING_TAP}
                  disabled={!prepared || preparing}
                  onClick={() => void handleRunAiScan()}
                  className="btn-burgundy flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl px-4 text-xs font-semibold text-card-white disabled:opacity-60"
                >
                  <ScanLine className="h-4 w-4" strokeWidth={2.1} />
                  Tulisannya Jelas · Proses Scan AI
                </m.button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setRawSource(null);
                      setPrepared(null);
                      setScanError(null);
                      setStage("source");
                    }}
                    className="min-h-[44px] flex-1 rounded-2xl border border-pale-pink bg-card-white text-xs font-semibold text-burgundy"
                  >
                    Ganti Foto
                  </button>

                  {scanError && (
                    <button
                      type="button"
                      onClick={() => {
                        resetScannerState();
                        onFallbackManual();
                      }}
                      className="min-h-[44px] flex-1 rounded-2xl border border-rose-gold/45 bg-pale-pink/35 text-xs font-semibold text-burgundy-dark"
                    >
                      Input Manual Saja
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* STAGE 3: SCANNING ANIMATION */}
          {stage === "scanning" && (
            <div className="space-y-3">
              <div className="relative mx-auto flex h-56 w-full items-center justify-center overflow-hidden rounded-[22px] border border-pale-pink bg-blush-canvas">
                {prepared?.previewUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={prepared.previewUrl}
                    alt="Pratinjau struk yang sedang dipindai"
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <Loader2 className="h-8 w-8 animate-spin text-burgundy" />
                )}

                {/* GPU-only rose-gold scan beam shimmer */}
                {!prefersReducedMotion && (
                  <m.div
                    aria-hidden="true"
                    initial={{ y: "-110%" }}
                    animate={{ y: "240%" }}
                    transition={{
                      repeat: Infinity,
                      repeatType: "reverse",
                      duration: 1.65,
                      ease: "easeInOut",
                    }}
                    className="pointer-events-none absolute inset-x-0 top-0 h-16 will-change-transform"
                    style={{
                      backgroundImage:
                        "linear-gradient(180deg, rgba(217,141,154,0) 0%, rgba(217,141,154,0.38) 50%, rgba(91,15,27,0.55) 52%, rgba(245,199,208,0) 100%)",
                    }}
                  />
                )}

                {prepared && (
                  <span className="absolute right-2.5 top-2.5 rounded-full bg-burgundy-dark/85 px-2.5 py-1 text-[10px] font-semibold text-blush-canvas tabular-nums backdrop-blur-sm">
                    Terkompresi · {prepared.sizeKb} KB
                  </span>
                )}
              </div>

              <div className="flex items-center justify-center gap-2 rounded-2xl border border-pale-pink bg-blush-canvas/85 px-4 py-3 text-xs font-semibold text-burgundy">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Gemini AI sedang membaca item &amp; harga...</span>
              </div>
            </div>
          )}
        </div>
      </CenterModal>
    </>
  );
}
