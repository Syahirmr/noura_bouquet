import { eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { studioThemes } from "@/db/schema";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth";
import {
  DEFAULT_THEME,
  STUDIO_THEME_ROW_ID,
  type WallpaperMime,
} from "@/lib/theme";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_WALLPAPER_PAYLOAD_BYTES = 600 * 1024; // 600 KB hard cap
const DATA_URL_PREFIX_REGEX = /^data:([^;,]+);base64,([A-Za-z0-9+/=]+)$/;

async function requireSession(request: NextRequest): Promise<boolean> {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}

function isAllowedWallpaperMime(mime: string): mime is WallpaperMime {
  return mime === "image/webp" || mime === "image/jpeg";
}

function verifyImageMagicBytes(buffer: Buffer, mime: WallpaperMime): boolean {
  if (mime === "image/jpeg") {
    return (
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff
    );
  }
  if (mime === "image/webp") {
    return (
      buffer.length >= 12 &&
      buffer.toString("ascii", 0, 4) === "RIFF" &&
      buffer.toString("ascii", 8, 12) === "WEBP"
    );
  }
  return false;
}

export async function GET(request: NextRequest) {
  if (!(await requireSession(request))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const db = getDb();
    const [row] = await db
      .select({
        wallpaperData: studioThemes.wallpaperData,
        wallpaperMime: studioThemes.wallpaperMime,
        wallpaperVersion: studioThemes.wallpaperVersion,
      })
      .from(studioThemes)
      .where(eq(studioThemes.id, STUDIO_THEME_ROW_ID))
      .limit(1);

    if (
      !row ||
      !row.wallpaperData ||
      !row.wallpaperMime ||
      !isAllowedWallpaperMime(row.wallpaperMime)
    ) {
      return NextResponse.json(
        { error: "Wallpaper tidak ditemukan." },
        { status: 404, headers: { "Cache-Control": "private, no-store" } },
      );
    }

    const buffer = Buffer.from(row.wallpaperData, "base64");
    if (buffer.length === 0) {
      return NextResponse.json(
        { error: "Wallpaper tidak valid." },
        { status: 404, headers: { "Cache-Control": "private, no-store" } },
      );
    }

    const requestedVersion = request.nextUrl.searchParams.get("v");
    const isImmutableMatch =
      requestedVersion !== null &&
      row.wallpaperVersion > 0 &&
      requestedVersion === String(row.wallpaperVersion);

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": row.wallpaperMime,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": isImmutableMatch
          ? "private, max-age=31536000, immutable"
          : "private, no-store",
      },
    });
  } catch (err) {
    console.error("GET /api/theme/wallpaper failed:", err);
    return NextResponse.json(
      { error: "Gagal memuat wallpaper." },
      { status: 500, headers: { "Cache-Control": "private, no-store" } },
    );
  }
}

export async function POST(request: NextRequest) {
  if (!(await requireSession(request))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader) {
    const contentLength = Number(contentLengthHeader);
    if (
      Number.isFinite(contentLength) &&
      contentLength > MAX_WALLPAPER_PAYLOAD_BYTES
    ) {
      return NextResponse.json(
        { error: "Ukuran wallpaper melebihi batas maksimal 600 KB." },
        { status: 413, headers: { "Cache-Control": "no-store" } },
      );
    }
  }

  const contentType = request.headers.get("content-type")?.toLowerCase() ?? "";
  let declaredMime = "";
  let imageBuffer: Buffer;
  let cleanBase64 = "";

  try {
    const rawArrayBuffer = await request.arrayBuffer();
    if (rawArrayBuffer.byteLength > MAX_WALLPAPER_PAYLOAD_BYTES) {
      return NextResponse.json(
        { error: "Ukuran wallpaper melebihi batas maksimal 600 KB." },
        { status: 413, headers: { "Cache-Control": "no-store" } },
      );
    }

    if (contentType.includes("multipart/form-data")) {
      const formData = await new Response(rawArrayBuffer, {
        headers: request.headers,
      }).formData();
      const entry = formData.get("file") ?? formData.get("wallpaper");
      if (!(entry instanceof File)) {
        return NextResponse.json(
          { error: "File wallpaper tidak ditemukan." },
          { status: 400, headers: { "Cache-Control": "no-store" } },
        );
      }

      declaredMime = entry.type.trim().toLowerCase();
      if (!isAllowedWallpaperMime(declaredMime)) {
        return NextResponse.json(
          {
            error:
              "Format wallpaper harus WebP atau JPEG (SVG/PNG/lainnya tidak diperbolehkan).",
          },
          { status: 400, headers: { "Cache-Control": "no-store" } },
        );
      }

      imageBuffer = Buffer.from(await entry.arrayBuffer());
      cleanBase64 = imageBuffer.toString("base64");
    } else {
      const rawText = Buffer.from(rawArrayBuffer).toString("utf8");
      const parsedBody = JSON.parse(rawText) as { dataUrl?: unknown };
      if (!parsedBody || typeof parsedBody.dataUrl !== "string") {
        return NextResponse.json(
          { error: "Field dataUrl wallpaper wajib diisi." },
          { status: 400, headers: { "Cache-Control": "no-store" } },
        );
      }

      const match = DATA_URL_PREFIX_REGEX.exec(parsedBody.dataUrl.trim());
      if (!match) {
        return NextResponse.json(
          {
            error:
              "Format gambar tidak valid. Gunakan WebP atau JPEG base64 (SVG tidak diperbolehkan).",
          },
          { status: 400, headers: { "Cache-Control": "no-store" } },
        );
      }

      declaredMime = match[1].trim().toLowerCase();
      cleanBase64 = match[2];

      if (!isAllowedWallpaperMime(declaredMime)) {
        return NextResponse.json(
          {
            error:
              "Format wallpaper harus WebP atau JPEG (SVG tidak diperbolehkan).",
          },
          { status: 400, headers: { "Cache-Control": "no-store" } },
        );
      }

      imageBuffer = Buffer.from(cleanBase64, "base64");
    }
  } catch {
    return NextResponse.json(
      { error: "Format permintaan wallpaper tidak valid." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (
    imageBuffer.length === 0 ||
    !isAllowedWallpaperMime(declaredMime) ||
    !verifyImageMagicBytes(imageBuffer, declaredMime)
  ) {
    return NextResponse.json(
      {
        error:
          "Isi file gambar tidak sesuai format WebP atau JPEG yang sah.",
      },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const db = getDb();
    const now = new Date();

    const [saved] = await db
      .insert(studioThemes)
      .values({
        id: STUDIO_THEME_ROW_ID,
        ...DEFAULT_THEME,
        wallpaperData: cleanBase64,
        wallpaperMime: declaredMime,
        wallpaperVersion: 1,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: studioThemes.id,
        set: {
          wallpaperData: cleanBase64,
          wallpaperMime: declaredMime,
          wallpaperVersion: sql`${studioThemes.wallpaperVersion} + 1`,
          updatedAt: now,
        },
      })
      .returning({
        wallpaperVersion: studioThemes.wallpaperVersion,
      });

    const wallpaperVersion = saved?.wallpaperVersion ?? 1;
    revalidatePath("/", "layout");

    return NextResponse.json(
      {
        ok: true,
        wallpaperVersion,
        wallpaperUrl: `/api/theme/wallpaper?v=${wallpaperVersion}`,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    console.error("POST /api/theme/wallpaper failed:", err);
    return NextResponse.json(
      { error: "Gagal menyimpan wallpaper studio." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}

export async function DELETE(request: NextRequest) {
  if (!(await requireSession(request))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const db = getDb();
    const now = new Date();

    const [saved] = await db
      .insert(studioThemes)
      .values({
        id: STUDIO_THEME_ROW_ID,
        ...DEFAULT_THEME,
        wallpaperData: null,
        wallpaperMime: null,
        wallpaperVersion: 1,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: studioThemes.id,
        set: {
          wallpaperData: null,
          wallpaperMime: null,
          wallpaperVersion: sql`${studioThemes.wallpaperVersion} + 1`,
          updatedAt: now,
        },
      })
      .returning({
        wallpaperVersion: studioThemes.wallpaperVersion,
      });

    revalidatePath("/", "layout");

    return NextResponse.json(
      {
        ok: true,
        wallpaperVersion: saved?.wallpaperVersion ?? 1,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    console.error("DELETE /api/theme/wallpaper failed:", err);
    return NextResponse.json(
      { error: "Gagal menghapus wallpaper studio." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
