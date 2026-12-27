"use client";

import dynamic from "next/dynamic";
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
  mixHexColors,
  sanitizeThemeConfig,
  type ThemeConfig,
  type ThemeMetadata,
} from "@/lib/theme-utils";
import { FadeImage } from "./FadeImage";

const ThemeStudioSheet = dynamic(
  () => import("./ThemeStudioSheet").then((mod) => mod.ThemeStudioSheet),
  { ssr: false },
);

type ThemeContextValue = {
  /** Last persisted theme metadata */
  theme: ThemeMetadata;
  /** Currently displayed theme (live draft ?? persisted theme) */
  activeTheme: ThemeMetadata;
  /** True while a live preview draft is active */
  isPreviewing: boolean;
  /** Update the persisted theme immediately without full page reload */
  applyTheme: (next: ThemeConfig | ThemeMetadata) => void;
  /** Set a transient live preview draft, or pass null to roll back cleanly */
  previewTheme: (draft: Partial<ThemeMetadata> | null) => void;
  /** Re-fetch authoritative metadata from /api/theme */
  refreshTheme: () => Promise<void>;
  /** Global Theme Studio modal state */
  isThemeStudioOpen: boolean;
  openThemeStudio: () => void;
  closeThemeStudio: () => void;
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
  isThemeStudioOpen: false,
  openThemeStudio: () => {},
  closeThemeStudio: () => {},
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
  const [isThemeStudioOpen, setIsThemeStudioOpen] = useState(false);
  const authSyncedRef = useRef<boolean>(initialAuthenticated);

  const openThemeStudio = useCallback(() => {
    setIsThemeStudioOpen(true);
  }, []);

  const closeThemeStudio = useCallback(() => {
    setIsThemeStudioOpen(false);
  }, []);

  // Ensure modal never remains open if user navigates to /pin or /offline
  useEffect(() => {
    if (isPublicAuthRoute(pathname)) {
      setIsThemeStudioOpen(false);
    }
  }, [pathname]);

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

  // After logging in from /pin (including after a client-side logout -> /pin -> login),
  // hydrate wallpaperUrl once via /api/theme so no manual full reload is required.
  useEffect(() => {
    if (isPublicAuthRoute(pathname)) {
      authSyncedRef.current = false;
      return;
    }
    if (!authSyncedRef.current) {
      authSyncedRef.current = true;
      void refreshTheme();
    }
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

  // Apply live CSS variables, html overscroll canvas, and theme-color meta whenever activeTheme changes
  useEffect(() => {
    const vars = buildThemeCssVars(activeTheme);
    const rootStyle = document.documentElement.style;
    for (const [key, value] of Object.entries(vars)) {
      rootStyle.setProperty(key, value);
    }

    // Keep <html> background synced to the light canvas tint to eliminate stale rubber-band/notch bleed
    rootStyle.backgroundColor =
      activeTheme.bodyAmbiance === "clean"
        ? "#FAF7F5"
        : mixHexColors("#FFFFFF", activeTheme.primaryColor, 0.04);

    const themeColorMetas = document.head.querySelectorAll<HTMLMetaElement>(
      'meta[name="theme-color"]',
    );
    if (themeColorMetas.length > 0) {
      themeColorMetas.forEach((meta) => {
        meta.content = activeTheme.primaryColor;
      });
    } else {
      const meta = document.createElement("meta");
      meta.name = "theme-color";
      meta.content = activeTheme.primaryColor;
      document.head.appendChild(meta);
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
      isThemeStudioOpen,
      openThemeStudio,
      closeThemeStudio,
    }),
    [
      theme,
      activeTheme,
      draft,
      applyTheme,
      previewTheme,
      refreshTheme,
      isThemeStudioOpen,
      openThemeStudio,
      closeThemeStudio,
    ],
  );

  // Privacy guard: never render wallpaper or Theme Studio on /pin or /offline
  const allowWallpaper = !isPublicAuthRoute(pathname);
  const backdropWallpaperUrl = allowWallpaper ? activeTheme.wallpaperUrl : null;

  return (
    <ThemeContext.Provider value={value}>
      <GlobalBackdrop
        bodyAmbiance={activeTheme.bodyAmbiance}
        wallpaperUrl={backdropWallpaperUrl}
      />
      {children}
      {allowWallpaper && isThemeStudioOpen && (
        <ThemeStudioSheet
          open={isThemeStudioOpen}
          onClose={closeThemeStudio}
        />
      )}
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
        style={{
          backgroundImage:
            "radial-gradient(circle at 90% 4%, rgba(var(--theme-secondary-rgb), 0.16) 0%, transparent 46%), radial-gradient(circle at 8% 42%, rgba(var(--theme-secondary-rgb), 0.10) 0%, transparent 48%)",
        }}
      >
        <FadeImage
          src={wallpaperUrl}
          onError={() => setImgFailed(true)}
          imgClassName="h-full w-full scale-[1.04] object-cover will-change-transform"
          imgStyle={{
            objectPosition: "var(--theme-bg-pos-x) var(--theme-bg-pos-y)",
            filter: "blur(8px)",
          }}
        />
        {/* Adjustable light theme-tinted veil so the photo stays recognizable yet calm */}
        <div
          className="absolute inset-0"
          style={{
            backgroundColor: "var(--color-blush-canvas)",
            backgroundImage:
              "radial-gradient(circle at 88% 8%, rgba(var(--theme-secondary-rgb), 0.16) 0%, transparent 52%), radial-gradient(circle at 10% 78%, rgba(var(--theme-primary-rgb), 0.10) 0%, transparent 54%)",
            opacity: "var(--theme-backdrop-veil)",
          }}
        />
        {/* Soft top readability frost protecting loose app header text at low veil opacity */}
        <div
          className="absolute inset-x-0 top-0 h-32"
          style={{
            backgroundImage:
              "linear-gradient(180deg, rgba(255, 255, 255, 0.76) 0%, rgba(255, 255, 255, 0.36) 55%, transparent 100%)",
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

/**
 * Forces the browser and active Service Worker to drop stale manifest / HTML caches
 * right after saving or resetting a theme so PWA chrome picks up the new theme_color.
 */
export function bustPwaThemeCache(): void {
  if (typeof window === "undefined") return;

  try {
    const manifestLink = document.head.querySelector<HTMLLinkElement>(
      'link[rel="manifest"]',
    );
    if (manifestLink) {
      manifestLink.href = `/manifest.webmanifest?v=${Date.now()}`;
    }
  } catch {
    // Ignore DOM access errors
  }

  try {
    navigator.serviceWorker?.controller?.postMessage({
      type: "PURGE_THEME_CACHE",
    });
  } catch {
    // Ignore SW messaging errors
  }

  try {
    if ("caches" in window) {
      void window.caches
        .keys()
        .then((keys) =>
          Promise.all(
            keys.map((key) =>
              window.caches.open(key).then((cache) =>
                cache.keys().then((requests) =>
                  Promise.all(
                    requests
                      .filter(
                        (req) =>
                          new URL(req.url).pathname === "/manifest.webmanifest",
                      )
                      .map((req) => cache.delete(req)),
                  ),
                ),
              ),
            ),
          ),
        )
        .catch(() => {});
    }
  } catch {
    // Ignore Cache Storage API errors in restricted contexts
  }
}
