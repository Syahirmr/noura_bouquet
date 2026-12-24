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
