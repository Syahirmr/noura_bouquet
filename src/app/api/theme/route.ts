import { sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { studioThemes } from "@/db/schema";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth";
import {
  BODY_AMBIANCES,
  clampBackdropOpacity,
  clampHeroBlurPx,
  clampHeroOverlayOpacity,
  clampWallpaperPos,
  DEFAULT_THEME,
  getActiveThemeMetadata,
  GRADIENT_DIRECTIONS,
  STUDIO_THEME_ROW_ID,
  toThemeMetadata,
} from "@/lib/theme";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;
const PRESET_KEY_REGEX = /^[a-z0-9-]+$/;

const resetThemeSchema = z.object({
  reset: z.literal(true),
  clearWallpaper: z.boolean().optional(),
});

const updateThemeSchema = z
  .object({
    presetKey: z
      .string()
      .trim()
      .min(1, "Kunci tema tidak valid.")
      .max(40, "Kunci tema maksimal 40 karakter.")
      .regex(PRESET_KEY_REGEX, "Format kunci tema tidak valid.")
      .optional(),
    primaryColor: z
      .string()
      .trim()
      .regex(HEX_COLOR_REGEX, "Warna utama harus format hex #RRGGBB.")
      .transform((v) => v.toUpperCase())
      .optional(),
    secondaryColor: z
      .string()
      .trim()
      .regex(HEX_COLOR_REGEX, "Warna sekunder harus format hex #RRGGBB.")
      .transform((v) => v.toUpperCase())
      .optional(),
    gradientDirection: z
      .enum(GRADIENT_DIRECTIONS, {
        message: "Arah gradasi tidak valid.",
      })
      .optional(),
    heroOverlayOpacity: z
      .number()
      .finite("Opasitas overlay tidak valid.")
      .transform((v) => clampHeroOverlayOpacity(v))
      .optional(),
    heroBlurPx: z
      .number()
      .finite("Nilai blur tidak valid.")
      .transform((v) => clampHeroBlurPx(v))
      .optional(),
    bodyAmbiance: z
      .enum(BODY_AMBIANCES, {
        message: "Mode latar body tidak valid.",
      })
      .optional(),
    wallpaperPosX: z
      .number()
      .finite("Posisi X foto tidak valid.")
      .transform((v) => clampWallpaperPos(v))
      .optional(),
    wallpaperPosY: z
      .number()
      .finite("Posisi Y foto tidak valid.")
      .transform((v) => clampWallpaperPos(v))
      .optional(),
    backdropOpacity: z
      .number()
      .finite("Opasitas latar bawah tidak valid.")
      .transform((v) => clampBackdropOpacity(v))
      .optional(),
  })
  .refine(
    (data) =>
      data.presetKey !== undefined ||
      data.primaryColor !== undefined ||
      data.secondaryColor !== undefined ||
      data.gradientDirection !== undefined ||
      data.heroOverlayOpacity !== undefined ||
      data.heroBlurPx !== undefined ||
      data.bodyAmbiance !== undefined ||
      data.wallpaperPosX !== undefined ||
      data.wallpaperPosY !== undefined ||
      data.backdropOpacity !== undefined,
    { message: "Tidak ada perubahan tema yang dikirim." },
  );

const patchThemeSchema = z.union([resetThemeSchema, updateThemeSchema]);

const RETURN_METADATA_COLUMNS = {
  presetKey: studioThemes.presetKey,
  primaryColor: studioThemes.primaryColor,
  secondaryColor: studioThemes.secondaryColor,
  gradientDirection: studioThemes.gradientDirection,
  heroOverlayOpacity: studioThemes.heroOverlayOpacity,
  heroBlurPx: studioThemes.heroBlurPx,
  bodyAmbiance: studioThemes.bodyAmbiance,
  wallpaperPosX: studioThemes.wallpaperPosX,
  wallpaperPosY: studioThemes.wallpaperPosY,
  backdropOpacity: studioThemes.backdropOpacity,
  wallpaperMime: studioThemes.wallpaperMime,
  wallpaperVersion: studioThemes.wallpaperVersion,
  updatedAt: studioThemes.updatedAt,
};

async function requireSession(request: NextRequest): Promise<boolean> {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}

export async function GET(request: NextRequest) {
  if (!(await requireSession(request))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const theme = await getActiveThemeMetadata();
    return NextResponse.json(
      { theme },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    console.error("GET /api/theme failed:", err);
    return NextResponse.json(
      { error: "Gagal memuat tema studio." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}

export async function PATCH(request: NextRequest) {
  if (!(await requireSession(request))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Format permintaan tidak valid." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const parsed = patchThemeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message ?? "Data tema tidak valid.",
      },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const db = getDb();
    const now = new Date();

    if ("reset" in parsed.data) {
      const clearWallpaper = Boolean(parsed.data.clearWallpaper);

      const [saved] = await db
        .insert(studioThemes)
        .values({
          id: STUDIO_THEME_ROW_ID,
          ...DEFAULT_THEME,
          wallpaperData: null,
          wallpaperMime: null,
          wallpaperVersion: clearWallpaper ? 1 : 0,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: studioThemes.id,
          set: clearWallpaper
            ? {
                ...DEFAULT_THEME,
                wallpaperData: null,
                wallpaperMime: null,
                wallpaperVersion: sql`${studioThemes.wallpaperVersion} + 1`,
                updatedAt: now,
              }
            : {
                ...DEFAULT_THEME,
                updatedAt: now,
              },
        })
        .returning(RETURN_METADATA_COLUMNS);

      revalidatePath("/", "layout");
      return NextResponse.json(
        { theme: toThemeMetadata(saved ?? null) },
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    const current = await getActiveThemeMetadata();
    const patch = parsed.data;
    const nextConfig = {
      presetKey: patch.presetKey ?? current.presetKey,
      primaryColor: patch.primaryColor ?? current.primaryColor,
      secondaryColor: patch.secondaryColor ?? current.secondaryColor,
      gradientDirection: patch.gradientDirection ?? current.gradientDirection,
      heroOverlayOpacity:
        patch.heroOverlayOpacity ?? current.heroOverlayOpacity,
      heroBlurPx: patch.heroBlurPx ?? current.heroBlurPx,
      bodyAmbiance: patch.bodyAmbiance ?? current.bodyAmbiance,
      wallpaperPosX: patch.wallpaperPosX ?? current.wallpaperPosX,
      wallpaperPosY: patch.wallpaperPosY ?? current.wallpaperPosY,
      backdropOpacity: patch.backdropOpacity ?? current.backdropOpacity,
    };

    const [saved] = await db
      .insert(studioThemes)
      .values({
        id: STUDIO_THEME_ROW_ID,
        ...nextConfig,
        wallpaperData: null,
        wallpaperMime: null,
        wallpaperVersion: 0,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: studioThemes.id,
        set: {
          ...nextConfig,
          updatedAt: now,
        },
      })
      .returning(RETURN_METADATA_COLUMNS);

    revalidatePath("/", "layout");
    return NextResponse.json(
      { theme: toThemeMetadata(saved ?? null) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    console.error("PATCH /api/theme failed:", err);
    return NextResponse.json(
      { error: "Gagal menyimpan tema studio." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
