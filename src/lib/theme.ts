import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { studioThemes } from "@/db/schema";
import {
  STUDIO_THEME_ROW_ID,
  toThemeMetadata,
  type ThemeMetadata,
} from "./theme-utils";

export * from "./theme-utils";

/**
 * Server-side metadata query that explicitly EXCLUDES `wallpaperData`
 * so SSR never fetches raw image bytes.
 * Falls back cleanly to `DEFAULT_THEME` if row doesn't exist or table isn't pushed yet.
 */
export async function getActiveThemeMetadata(): Promise<ThemeMetadata> {
  try {
    const db = getDb();
    const [row] = await db
      .select({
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
      })
      .from(studioThemes)
      .where(eq(studioThemes.id, STUDIO_THEME_ROW_ID))
      .limit(1);

    return toThemeMetadata(row ?? null);
  } catch {
    return toThemeMetadata(null);
  }
}
