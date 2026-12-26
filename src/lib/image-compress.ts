const MAX_SOURCE_BYTES = 15 * 1024 * 1024;
const TARGET_SIZE = 320;
const SOFT_LIMIT_BYTES = 90 * 1024;
const MAX_DATA_URI_CHARS = 120000;

function estimateBase64Bytes(dataUri: string): number {
  const commaIdx = dataUri.indexOf(",");
  if (commaIdx === -1) return dataUri.length;
  const base64 = dataUri.slice(commaIdx + 1);
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Gambar tidak dapat dibaca."));
    img.src = src;
  });
}

function exportCanvas(
  canvas: HTMLCanvasElement,
  quality: number,
): { dataUri: string; mime: "image/webp" | "image/jpeg" } {
  const webpUri = canvas.toDataURL("image/webp", quality);
  if (webpUri.startsWith("data:image/webp;base64,")) {
    return { dataUri: webpUri, mime: "image/webp" };
  }
  return {
    dataUri: canvas.toDataURL("image/jpeg", quality),
    mime: "image/jpeg",
  };
}

export async function compressAvatarImage(
  file: File,
): Promise<{ dataUri: string; sizeKb: number }> {
  const lowerName = file.name.toLowerCase();
  if (
    !file.type.startsWith("image/") ||
    file.type === "image/svg+xml" ||
    lowerName.endsWith(".svg")
  ) {
    throw new Error("Format tidak didukung. Pilih foto JPG, PNG, atau WebP.");
  }

  if (file.size > MAX_SOURCE_BYTES) {
    throw new Error("Ukuran foto sumber maksimal 15 MB.");
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    if (img.naturalWidth === 0 || img.naturalHeight === 0) {
      throw new Error("Dimensi foto tidak valid.");
    }

    const canvas = document.createElement("canvas");
    canvas.width = TARGET_SIZE;
    canvas.height = TARGET_SIZE;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Browser tidak mendukung kompresi gambar.");
    }

    // Soft blush backdrop so transparent PNGs never render black on JPEG fallback.
    ctx.fillStyle = "#FCF8F9";
    ctx.fillRect(0, 0, TARGET_SIZE, TARGET_SIZE);

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const sx = (img.naturalWidth - side) / 2;
    const sy = (img.naturalHeight - side) / 2;
    ctx.drawImage(img, sx, sy, side, side, 0, 0, TARGET_SIZE, TARGET_SIZE);

    let { dataUri } = exportCanvas(canvas, 0.8);
    let bytes = estimateBase64Bytes(dataUri);

    if (bytes > SOFT_LIMIT_BYTES || dataUri.length > MAX_DATA_URI_CHARS - 2000) {
      dataUri = exportCanvas(canvas, 0.65).dataUri;
      bytes = estimateBase64Bytes(dataUri);
    }

    if (dataUri.length > MAX_DATA_URI_CHARS) {
      dataUri = exportCanvas(canvas, 0.5).dataUri;
      bytes = estimateBase64Bytes(dataUri);
    }

    if (
      dataUri.length > MAX_DATA_URI_CHARS ||
      !/^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(dataUri)
    ) {
      throw new Error("Foto terlalu besar setelah dikompresi. Coba gambar lain.");
    }

    const sizeKb = Math.max(1, Math.round(bytes / 1024));
    return { dataUri, sizeKb };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

const MAX_RECEIPT_SOURCE_BYTES = 25 * 1024 * 1024;
const RECEIPT_MAX_EDGE = 1400;
const RECEIPT_SOFT_LIMIT_BYTES = 1_200_000; // 1.2 MB
const RECEIPT_HARD_LIMIT_BYTES = 1_800_000; // 1.8 MB

export type CompressedReceiptResult = {
  base64: string;
  mimeType: "image/jpeg";
  previewUrl: string;
  sizeKb: number;
};

export async function compressReceiptImage(
  file: File,
): Promise<CompressedReceiptResult> {
  const lowerName = file.name.toLowerCase();
  if (
    !file.type.startsWith("image/") ||
    file.type === "image/svg+xml" ||
    lowerName.endsWith(".svg")
  ) {
    throw new Error("Format tidak didukung. Pilih foto struk JPG, PNG, atau WebP.");
  }

  if (file.size > MAX_RECEIPT_SOURCE_BYTES) {
    throw new Error("Ukuran file gambar maksimal 25 MB.");
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    if (img.naturalWidth === 0 || img.naturalHeight === 0) {
      throw new Error("Dimensi gambar struk tidak valid.");
    }

    const longestEdge = Math.max(img.naturalWidth, img.naturalHeight);
    const scale =
      longestEdge > RECEIPT_MAX_EDGE ? RECEIPT_MAX_EDGE / longestEdge : 1;
    const targetWidth = Math.max(1, Math.round(img.naturalWidth * scale));
    const targetHeight = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Browser tidak mendukung kompresi gambar.");
    }

    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, targetWidth, targetHeight);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    let dataUri = canvas.toDataURL("image/jpeg", 0.82);
    let bytes = estimateBase64Bytes(dataUri);

    if (bytes > RECEIPT_SOFT_LIMIT_BYTES) {
      dataUri = canvas.toDataURL("image/jpeg", 0.68);
      bytes = estimateBase64Bytes(dataUri);
    }

    if (bytes > RECEIPT_HARD_LIMIT_BYTES) {
      dataUri = canvas.toDataURL("image/jpeg", 0.54);
      bytes = estimateBase64Bytes(dataUri);
    }

    const commaIdx = dataUri.indexOf(",");
    const base64 = commaIdx !== -1 ? dataUri.slice(commaIdx + 1) : "";

    if (
      !base64 ||
      bytes > RECEIPT_HARD_LIMIT_BYTES ||
      !/^[A-Za-z0-9+/=]+$/.test(base64)
    ) {
      throw new Error(
        "Ukuran foto struk masih terlalu besar setelah kompresi. Coba ambil foto ulang lebih dekat.",
      );
    }

    const sizeKb = Math.max(1, Math.round(bytes / 1024));
    return {
      base64,
      mimeType: "image/jpeg",
      previewUrl: dataUri,
      sizeKb,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export type ReceiptRotation = 0 | 90 | 180 | 270;

export type ReceiptCropInsets = {
  top: number;
  bottom: number;
  left: number;
  right: number;
};

export type PrepareReceiptOptions = {
  rotateDeg: ReceiptRotation;
  crop?: ReceiptCropInsets;
  enhanceText: boolean;
};

export type ReceiptImageSource =
  | File
  | Blob
  | HTMLImageElement
  | HTMLCanvasElement;

const MAX_CROP_INSET = 0.35;

function clampInset(value: number | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return 0;
  return Math.min(MAX_CROP_INSET, Math.max(0, value));
}

function clampByte(value: number): number {
  if (value <= 0) return 0;
  if (value >= 255) return 255;
  return Math.round(value);
}

/**
 * Fast, zero-dependency canvas text enhancement tailored for paper/thermal receipts:
 * 1) Estimates paper background & dark ink percentiles from sampled luminance.
 * 2) Applies adaptive contrast stretch + highlight paper lift + mild desaturation
 *    to remove yellow/grey ambient lighting casts while keeping faded ink dark.
 * 3) Applies a subtle 3x3 unsharp luminance sharpening pass for crisp character edges.
 */
function applyReceiptTextEnhancement(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
): void {
  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;
  const totalPixels = width * height;
  if (totalPixels === 0) return;

  // 1. Sampled luminance histogram (stride 4 for speed on ~1400px receipts)
  const hist = new Uint32Array(256);
  let sampleCount = 0;
  const stride = totalPixels > 400_000 ? 4 : 1;
  for (let p = 0; p < totalPixels; p += stride) {
    const i = p * 4;
    const lum = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8;
    hist[lum] += 1;
    sampleCount += 1;
  }

  let lowTarget = Math.max(1, Math.floor(sampleCount * 0.02));
  let highTarget = Math.max(1, Math.floor(sampleCount * 0.88));
  let cumulative = 0;
  let lowClip = 24;
  let highClip = 235;

  for (let b = 0; b < 256; b += 1) {
    cumulative += hist[b];
    if (cumulative >= lowTarget) {
      lowClip = b;
      lowTarget = Number.MAX_SAFE_INTEGER;
    }
    if (cumulative >= highTarget) {
      highClip = b;
      break;
    }
  }

  // Ensure safe stretch span so uniform images never blow out
  const span = Math.max(48, highClip - lowClip);
  const invSpan = 1 / span;

  // 2. Contrast stretch + paper highlight lift + ink deepening + gentle chroma cleanup
  const lumaBuffer = new Uint8ClampedArray(totalPixels);
  for (let p = 0; p < totalPixels; p += 1) {
    const i = p * 4;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];

    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    let norm = (lum - lowClip) * invSpan;
    if (norm < 0) norm = 0;
    else if (norm > 1) norm = 1;

    // Paper highlight lift & ink deepening curve (preserves mid-tones cleanly)
    let mapped: number;
    if (norm > 0.78) {
      const t = (norm - 0.78) / 0.22;
      mapped = 0.82 + t * 0.18;
    } else if (norm < 0.48) {
      mapped = Math.pow(norm / 0.48, 1.18) * 0.42;
    } else {
      const t = (norm - 0.48) / 0.3;
      mapped = 0.42 + t * 0.4;
    }

    const targetLum = mapped * 255;
    lumaBuffer[p] = clampByte(targetLum);

    // Keep subtle color cue (35%) while suppressing dim yellow/blue photo casts
    const chromaMix = 0.35;
    const ratio = lum > 4 ? targetLum / lum : 1;
    const scaledR = clampByte(r * ratio);
    const scaledG = clampByte(g * ratio);
    const scaledB = clampByte(b * ratio);

    data[i] = clampByte(targetLum + (scaledR - targetLum) * chromaMix);
    data[i + 1] = clampByte(targetLum + (scaledG - targetLum) * chromaMix);
    data[i + 2] = clampByte(targetLum + (scaledB - targetLum) * chromaMix);
  }

  // 3. Subtle 3x3 luminance unsharp sharpening (fast interior loop)
  if (width >= 3 && height >= 3) {
    const amount = 0.48;
    for (let y = 1; y < height - 1; y += 1) {
      const rowOffset = y * width;
      for (let x = 1; x < width - 1; x += 1) {
        const p = rowOffset + x;
        const center = lumaBuffer[p];
        const avg =
          (lumaBuffer[p - width - 1] +
            lumaBuffer[p - width] +
            lumaBuffer[p - width + 1] +
            lumaBuffer[p - 1] +
            center +
            lumaBuffer[p + 1] +
            lumaBuffer[p + width - 1] +
            lumaBuffer[p + width] +
            lumaBuffer[p + width + 1]) /
          9;
        const delta = (center - avg) * amount;
        if (Math.abs(delta) > 1.5) {
          const i = p * 4;
          data[i] = clampByte(data[i] + delta);
          data[i + 1] = clampByte(data[i + 1] + delta);
          data[i + 2] = clampByte(data[i + 2] + delta);
        }
      }
    }
  }

  ctx.putImageData(imageData, 0, 0);
}

export async function prepareReceiptForScan(
  source: ReceiptImageSource,
  options: PrepareReceiptOptions,
): Promise<CompressedReceiptResult> {
  let objectUrl: string | null = null;

  try {
    let drawable: HTMLImageElement | HTMLCanvasElement;
    let srcWidth = 0;
    let srcHeight = 0;

    if (source instanceof Blob) {
      if (source instanceof File) {
        const lowerName = source.name.toLowerCase();
        if (
          !source.type.startsWith("image/") ||
          source.type === "image/svg+xml" ||
          lowerName.endsWith(".svg")
        ) {
          throw new Error(
            "Format tidak didukung. Pilih foto struk JPG, PNG, atau WebP.",
          );
        }
      } else if (
        source.type === "image/svg+xml" ||
        (source.type && !source.type.startsWith("image/"))
      ) {
        throw new Error(
          "Format tidak didukung. Pilih foto struk JPG, PNG, atau WebP.",
        );
      }

      if (source.size > MAX_RECEIPT_SOURCE_BYTES) {
        throw new Error("Ukuran file gambar maksimal 25 MB.");
      }

      objectUrl = URL.createObjectURL(source);
      const img = await loadImageElement(objectUrl);
      drawable = img;
      srcWidth = img.naturalWidth;
      srcHeight = img.naturalHeight;
    } else if (source instanceof HTMLImageElement) {
      drawable = source;
      srcWidth = source.naturalWidth || source.width;
      srcHeight = source.naturalHeight || source.height;
    } else {
      drawable = source;
      srcWidth = source.width;
      srcHeight = source.height;
    }

    if (srcWidth === 0 || srcHeight === 0) {
      throw new Error("Dimensi gambar struk tidak valid.");
    }

    // Step 1: Rotate onto an offscreen canvas (skip extra copy when rotateDeg === 0)
    let workSource: HTMLImageElement | HTMLCanvasElement = drawable;
    let workWidth = srcWidth;
    let workHeight = srcHeight;

    if (options.rotateDeg !== 0) {
      const swapAxes = options.rotateDeg === 90 || options.rotateDeg === 270;
      const rotWidth = swapAxes ? srcHeight : srcWidth;
      const rotHeight = swapAxes ? srcWidth : srcHeight;

      const rotCanvas = document.createElement("canvas");
      rotCanvas.width = rotWidth;
      rotCanvas.height = rotHeight;
      const rotCtx = rotCanvas.getContext("2d");
      if (!rotCtx) {
        throw new Error("Browser tidak mendukung pemrosesan gambar.");
      }

      rotCtx.fillStyle = "#FFFFFF";
      rotCtx.fillRect(0, 0, rotWidth, rotHeight);
      rotCtx.translate(rotWidth / 2, rotHeight / 2);
      rotCtx.rotate((options.rotateDeg * Math.PI) / 180);
      rotCtx.drawImage(drawable, -srcWidth / 2, -srcHeight / 2);

      workSource = rotCanvas;
      workWidth = rotWidth;
      workHeight = rotHeight;
    }

    // Step 2: Apply clamped percentage inset crop & scale longest edge <= 1400px
    const topInset = clampInset(options.crop?.top);
    const bottomInset = clampInset(options.crop?.bottom);
    const leftInset = clampInset(options.crop?.left);
    const rightInset = clampInset(options.crop?.right);

    const sx = Math.round(workWidth * leftInset);
    const sy = Math.round(workHeight * topInset);
    const sw = Math.max(
      1,
      Math.round(workWidth * (1 - leftInset - rightInset)),
    );
    const sh = Math.max(
      1,
      Math.round(workHeight * (1 - topInset - bottomInset)),
    );

    const longestEdge = Math.max(sw, sh);
    const scale =
      longestEdge > RECEIPT_MAX_EDGE ? RECEIPT_MAX_EDGE / longestEdge : 1;
    const targetWidth = Math.max(1, Math.round(sw * scale));
    const targetHeight = Math.max(1, Math.round(sh * scale));

    const outCanvas = document.createElement("canvas");
    outCanvas.width = targetWidth;
    outCanvas.height = targetHeight;

    const outCtx = outCanvas.getContext("2d", {
      willReadFrequently: options.enhanceText,
    });
    if (!outCtx) {
      throw new Error("Browser tidak mendukung kompresi gambar.");
    }

    outCtx.fillStyle = "#FFFFFF";
    outCtx.fillRect(0, 0, targetWidth, targetHeight);
    outCtx.imageSmoothingEnabled = true;
    outCtx.imageSmoothingQuality = "high";
    outCtx.drawImage(
      workSource,
      sx,
      sy,
      sw,
      sh,
      0,
      0,
      targetWidth,
      targetHeight,
    );

    // Step 3: Optional thermal/paper text enhancement pass
    if (options.enhanceText) {
      applyReceiptTextEnhancement(outCtx, targetWidth, targetHeight);
    }

    // Step 4: Export compressed JPEG (0.84 -> 0.72 -> 0.58)
    let dataUri = outCanvas.toDataURL("image/jpeg", 0.84);
    let bytes = estimateBase64Bytes(dataUri);

    if (bytes > RECEIPT_SOFT_LIMIT_BYTES) {
      dataUri = outCanvas.toDataURL("image/jpeg", 0.72);
      bytes = estimateBase64Bytes(dataUri);
    }

    if (bytes > RECEIPT_HARD_LIMIT_BYTES) {
      dataUri = outCanvas.toDataURL("image/jpeg", 0.58);
      bytes = estimateBase64Bytes(dataUri);
    }

    const commaIdx = dataUri.indexOf(",");
    const base64 = commaIdx !== -1 ? dataUri.slice(commaIdx + 1) : "";

    if (
      !base64 ||
      bytes > RECEIPT_HARD_LIMIT_BYTES ||
      !/^[A-Za-z0-9+/=]+$/.test(base64)
    ) {
      throw new Error(
        "Ukuran foto struk masih terlalu besar setelah kompresi. Coba potong pinggiran atau foto lebih dekat.",
      );
    }

    const sizeKb = Math.max(1, Math.round(bytes / 1024));
    return {
      base64,
      mimeType: "image/jpeg",
      previewUrl: dataUri,
      sizeKb,
    };
  } finally {
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
  }
}

const MAX_WALLPAPER_SOURCE_BYTES = 20 * 1024 * 1024;
const WALLPAPER_TARGET_MAX_BYTES = 480 * 1024; // 480 KB safe margin under 600 KB server cap
const WALLPAPER_MAX_HEIGHT = 1920;

export type CompressedWallpaperResult = {
  blob: Blob;
  mimeType: "image/webp" | "image/jpeg";
  previewUrl: string;
  sizeKb: number;
  width: number;
  height: number;
};

function canvasToVerifiedBlob(
  canvas: HTMLCanvasElement,
  mimeType: "image/webp" | "image/jpeg",
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob(
      (blob) => {
        if (!blob || blob.size === 0 || blob.type !== mimeType) {
          resolve(null);
          return;
        }
        resolve(blob);
      },
      mimeType,
      quality,
    );
  });
}

async function encodeWallpaperCanvas(
  canvas: HTMLCanvasElement,
  webpQuality: number,
  jpegQuality: number,
): Promise<{ blob: Blob; mimeType: "image/webp" | "image/jpeg" }> {
  // Primary: WebP. Strictly verify blob.type === "image/webp" for mobile WebView safety.
  const webpBlob = await canvasToVerifiedBlob(canvas, "image/webp", webpQuality);
  if (webpBlob) {
    return { blob: webpBlob, mimeType: "image/webp" };
  }

  // Fallback: JPEG when WebP is unsupported or WebView silently returns PNG.
  const jpegBlob = await canvasToVerifiedBlob(canvas, "image/jpeg", jpegQuality);
  if (jpegBlob) {
    return { blob: jpegBlob, mimeType: "image/jpeg" };
  }

  throw new Error("Browser tidak mendukung kompresi foto ke WebP atau JPEG.");
}

export async function compressWallpaperImage(
  file: File,
): Promise<CompressedWallpaperResult> {
  const lowerName = file.name.toLowerCase();
  if (
    !file.type.startsWith("image/") ||
    file.type === "image/svg+xml" ||
    lowerName.endsWith(".svg")
  ) {
    throw new Error("Format tidak didukung. Pilih foto JPG, PNG, atau WebP.");
  }

  if (file.size > MAX_WALLPAPER_SOURCE_BYTES) {
    throw new Error("Ukuran foto sumber maksimal 20 MB.");
  }

  const sourceUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(sourceUrl);
    if (img.naturalWidth === 0 || img.naturalHeight === 0) {
      throw new Error("Dimensi foto tidak valid.");
    }

    const attempts: ReadonlyArray<{
      maxWidth: number;
      webpQuality: number;
      jpegQuality: number;
    }> = [
      { maxWidth: 1080, webpQuality: 0.78, jpegQuality: 0.8 },
      { maxWidth: 1080, webpQuality: 0.65, jpegQuality: 0.68 },
      { maxWidth: 1080, webpQuality: 0.55, jpegQuality: 0.58 },
      { maxWidth: 840, webpQuality: 0.65, jpegQuality: 0.68 },
      { maxWidth: 840, webpQuality: 0.55, jpegQuality: 0.56 },
    ];

    let best: {
      blob: Blob;
      mimeType: "image/webp" | "image/jpeg";
      width: number;
      height: number;
    } | null = null;

    for (const step of attempts) {
      const widthScale = Math.min(1, step.maxWidth / img.naturalWidth);
      const heightScale = Math.min(1, WALLPAPER_MAX_HEIGHT / img.naturalHeight);
      const scale = Math.min(widthScale, heightScale);
      const targetW = Math.max(1, Math.round(img.naturalWidth * scale));
      const targetH = Math.max(1, Math.round(img.naturalHeight * scale));

      const canvas = document.createElement("canvas");
      canvas.width = targetW;
      canvas.height = targetH;

      const ctx = canvas.getContext("2d");
      if (!ctx) {
        throw new Error("Browser tidak mendukung kompresi gambar.");
      }

      // Warm cream fill so transparent PNGs never render black on JPEG fallback.
      ctx.fillStyle = "#FCF8F9";
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, 0, 0, targetW, targetH);

      const encoded = await encodeWallpaperCanvas(
        canvas,
        step.webpQuality,
        step.jpegQuality,
      );

      best = {
        blob: encoded.blob,
        mimeType: encoded.mimeType,
        width: targetW,
        height: targetH,
      };

      if (encoded.blob.size <= WALLPAPER_TARGET_MAX_BYTES) {
        break;
      }
    }

    if (!best || best.blob.size > WALLPAPER_TARGET_MAX_BYTES) {
      throw new Error(
        "Foto masih di atas 480 KB setelah dikompresi. Coba pilih foto yang lebih ringan.",
      );
    }

    const previewUrl = URL.createObjectURL(best.blob);
    return {
      blob: best.blob,
      mimeType: best.mimeType,
      previewUrl,
      sizeKb: Math.max(1, Math.round(best.blob.size / 1024)),
      width: best.width,
      height: best.height,
    };
  } finally {
    URL.revokeObjectURL(sourceUrl);
  }
}
