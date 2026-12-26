"use client";

import { usePathname } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  buildThemeCssVars,
  DEFAULT_THEME,
  sanitizeThemeConfig,
  type ThemeConfig,
  type ThemeMetadata,
} from "@/lib/theme-utils";

type ThemeContextValue = {
  /** Last persisted theme metadata */
  theme: ThemeMetadata;
  /** Currently displayed theme (live draft ?? persisted theme) */
  activeTheme: ThemeMetadata;
  /** True while a Phase 6.3 live preview draft is active */
  isPreviewing: boolean;
  /** Update the persisted theme immediately without full page reload */
  applyTheme: (next: ThemeConfig | ThemeMetadata) => void;
  /** Set a transient live preview draft, or pass null to roll back cleanly */
  previewTheme: (draft: Partial<ThemeMetadata> | null) => void;
  /** Re-fetch authoritative metadata from /api/theme */
  refreshTheme: () => Promise<void>;
};

const FALLBACK_METADATA: ThemeMetadata = {
  ...DEFAULT_THEME,
  hasWallpaper: false,
  wallpaperMime: null,
  wallpaperVersion: 0,
  wallpaperUrl: null,
  updatedAt: null,
};

const ThemeContext = createContext<ThemeContextValue>({
  theme: FALLBACK_METADATA,
  activeTheme: FALLBACK_METADATA,
  isPreviewing: false,
  applyTheme: () => {},
  previewTheme: () => {},
  refreshTheme: async () => {},
});

function isPublicAuthRoute(pathname: string): boolean {
  return (
    pathname === "/pin" ||
    pathname.startsWith("/pin/") ||
    pathname === "/offline"
  );
}

function isThemeMetadata(
  value: ThemeConfig | ThemeMetadata,
): value is ThemeMetadata {
  return "hasWallpaper" in value && "wallpaperUrl" in value;
}

type ThemeProviderProps = {
  initialTheme: ThemeMetadata;
  initialAuthenticated: boolean;
  children: React.ReactNode;
};

export function ThemeProvider({
  initialTheme,
  initialAuthenticated,
  children,
}: ThemeProviderProps) {
  const pathname = usePathname();
  const [theme, setTheme] = useState<ThemeMetadata>(initialTheme);
  const [draft, setDraft] = useState<Partial<ThemeMetadata> | null>(null);
  const authSyncedRef = useRef<boolean>(initialAuthenticated);

  // Sync if server re-renders root layout with fresher metadata
  useEffect(() => {
    setTheme(initialTheme);
    if (initialAuthenticated) {
      authSyncedRef.current = true;
    }
  }, [initialTheme, initialAuthenticated]);

  const refreshTheme = useCallback(async () => {
    try {
      const res = await fetch("/api/theme", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { theme?: ThemeMetadata };
      if (data.theme) {
        setTheme(data.theme);
      }
    } catch {
      // Ignore transient network errors; existing SSR theme stays intact
    }
  }, []);

  // After logging in from /pin via client router, hydrate wallpaperUrl once
  // so the user doesn't need a manual full reload to see their wallpaper.
  useEffect(() => {
    if (authSyncedRef.current || isPublicAuthRoute(pathname)) return;
    authSyncedRef.current = true;
    void refreshTheme();
  }, [pathname, refreshTheme]);

  const applyTheme = useCallback((next: ThemeConfig | ThemeMetadata) => {
    setDraft(null);
    setTheme((prev) => {
      const safe = sanitizeThemeConfig(next);
      if (isThemeMetadata(next)) {
        return {
          ...next,
          ...safe,
        };
      }
      return {
        ...prev,
        ...safe,
      };
    });
  }, []);

  const previewTheme = useCallback((nextDraft: Partial<ThemeMetadata> | null) => {
    setDraft(nextDraft);
  }, []);

  const activeTheme = useMemo<ThemeMetadata>(() => {
    if (!draft) return theme;
    const merged: ThemeMetadata = {
      ...theme,
      ...draft,
    };
    return {
      ...merged,
      ...sanitizeThemeConfig(merged),
    };
  }, [theme, draft]);

  // Apply live CSS variables to <html> whenever activeTheme changes
  useEffect(() => {
    const vars = buildThemeCssVars(activeTheme);
    const rootStyle = document.documentElement.style;
    for (const [key, value] of Object.entries(vars)) {
      rootStyle.setProperty(key, value);
    }

    const themeColorMeta = document.querySelector<HTMLMetaElement>(
      'meta[name="theme-color"]',
    );
    if (themeColorMeta) {
      themeColorMeta.content = activeTheme.primaryColor;
    }
  }, [activeTheme]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      activeTheme,
      isPreviewing: draft !== null,
      applyTheme,
      previewTheme,
      refreshTheme,
    }),
    [theme, activeTheme, draft, applyTheme, previewTheme, refreshTheme],
  );

  // Privacy guard: never render wallpaper on /pin or /offline even during client nav
  const allowWallpaper = !isPublicAuthRoute(pathname);
  const backdropWallpaperUrl = allowWallpaper ? activeTheme.wallpaperUrl : null;

  return (
    <ThemeContext.Provider value={value}>
      <GlobalBackdrop
        bodyAmbiance={activeTheme.bodyAmbiance}
        wallpaperUrl={backdropWallpaperUrl}
      />
      {children}
    </ThemeContext.Provider>
  );
}

type GlobalBackdropProps = {
  bodyAmbiance: ThemeMetadata["bodyAmbiance"];
  wallpaperUrl: string | null;
};

/**
 * Single static GPU-friendly global backdrop (Hybrid Opsi C).
 * Lives at fixed inset-0 -z-10 so scrolling operational cards never need backdrop-filter.
 */
function GlobalBackdrop({ bodyAmbiance, wallpaperUrl }: GlobalBackdropProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [wallpaperUrl]);

  if (bodyAmbiance === "clean") {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 bg-[#FAF7F5]"
      />
    );
  }

  const showVeiledPhoto =
    bodyAmbiance === "veiled-photo" && Boolean(wallpaperUrl) && !imgFailed;

  if (showVeiledPhoto && wallpaperUrl) {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-blush-canvas"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={wallpaperUrl}
          alt=""
          aria-hidden="true"
          decoding="async"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover will-change-transform"
          style={{
            filter: "blur(24px)",
            transform: "scale(1.08)",
          }}
        />
        {/* ~90% soft theme-tinted light veil for crisp operational card legibility */}
        <div
          className="absolute inset-0"
          style={{
            backgroundColor: "rgba(252, 248, 249, 0.88)",
            backgroundImage:
              "radial-gradient(circle at 88% 8%, rgba(var(--theme-secondary-rgb), 0.14) 0%, transparent 52%), radial-gradient(circle at 10% 78%, rgba(var(--theme-primary-rgb), 0.09) 0%, transparent 54%)",
          }}
        />
      </div>
    );
  }

  // "soft-tint" (and clean fallback when "veiled-photo" has no wallpaper)
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10"
      style={{
        backgroundColor: "var(--color-blush-canvas)",
        backgroundImage:
          "radial-gradient(circle at 90% 4%, rgba(var(--theme-secondary-rgb), 0.17) 0%, transparent 46%), radial-gradient(circle at 8% 42%, rgba(var(--theme-secondary-rgb), 0.11) 0%, transparent 48%), radial-gradient(circle at 84% 92%, rgba(var(--theme-primary-rgb), 0.08) 0%, transparent 50%)",
      }}
    />
  );
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
