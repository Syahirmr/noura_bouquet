import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, Plus_Jakarta_Sans } from "next/font/google";
import { cookies } from "next/headers";
import { preload } from "react-dom";
import { BottomNav } from "@/components/BottomNav";
import { MotionProvider } from "@/components/MotionProvider";
import { PullToRefresh } from "@/components/PullToRefresh";
import { PwaRegister } from "@/components/PwaRegister";
import { ThemeProvider } from "@/components/ThemeProvider";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth";
import {
  buildThemeCssVars,
  getActiveThemeMetadata,
  type ThemeMetadata,
} from "@/lib/theme";
import "./globals.css";

const cormorantGaramond = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  style: ["normal", "italic"],
  variable: "--font-cormorant",
  display: "swap",
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Noura Bouquet — Operasional & Keuangan",
  description:
    "Dasbor operasional, pencatatan belanja bahan, dan laba bersih order Noura Bouquet.",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Noura",
  },
  icons: {
    icon: "/icons/icon-192.png",
    apple: "/apple-touch-icon.png",
  },
};

export async function generateViewport(): Promise<Viewport> {
  const theme = await getActiveThemeMetadata();
  return {
    themeColor: theme.primaryColor,
    width: "device-width",
    initialScale: 1,
    viewportFit: "cover",
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [rawTheme, cookieStore] = await Promise.all([
    getActiveThemeMetadata(),
    cookies(),
  ]);
  const sessionToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const isAuthenticated = await verifySessionToken(sessionToken);

  // Privacy guard: strip personal wallpaper metadata when unauthenticated (e.g. /pin)
  // so the login screen keeps studio colors without ever fetching or leaking photos.
  const clientTheme: ThemeMetadata = isAuthenticated
    ? rawTheme
    : {
        ...rawTheme,
        hasWallpaper: false,
        wallpaperMime: null,
        wallpaperUrl: null,
      };

  // Auth-only SSR preload: start downloading studio wallpaper in parallel with CSS/JS
  // ONLY for authenticated sessions (never emitted on /pin or unauthenticated requests).
  if (isAuthenticated && clientTheme.wallpaperUrl) {
    preload(clientTheme.wallpaperUrl, { as: "image" });
  }

  const themeCssVars = buildThemeCssVars(clientTheme) as React.CSSProperties;

  return (
    <html
      lang="id"
      style={themeCssVars}
      className={`${cormorantGaramond.variable} ${plusJakartaSans.variable} h-full`}
    >
      <body className="relative z-0 min-h-full font-sans text-burgundy-dark antialiased">
        <MotionProvider>
          <ThemeProvider
            initialTheme={clientTheme}
            initialAuthenticated={isAuthenticated}
          >
            <div
              aria-hidden="true"
              className="paper-grain pointer-events-none fixed inset-0 z-0"
            />
            <div className="relative z-10">
              <PullToRefresh />
              {children}
              <BottomNav />
            </div>
          </ThemeProvider>
        </MotionProvider>
        <PwaRegister />
      </body>
    </html>
  );
}
