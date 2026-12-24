import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, Plus_Jakarta_Sans } from "next/font/google";
import { BottomNav } from "@/components/BottomNav";
import { MotionProvider } from "@/components/MotionProvider";
import { PwaRegister } from "@/components/PwaRegister";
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
    statusBarStyle: "black-translucent",
    title: "Noura",
  },
  icons: {
    icon: "/icons/icon-192.png",
    apple: "/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#3E0911",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      className={`${cormorantGaramond.variable} ${plusJakartaSans.variable} h-full`}
    >
      <body className="min-h-full font-sans text-burgundy-dark antialiased">
        <div
          aria-hidden="true"
          className="paper-grain pointer-events-none fixed inset-0 z-0"
        />
        <div className="relative z-10">
          <MotionProvider>
            {children}
            <BottomNav />
          </MotionProvider>
        </div>
        <PwaRegister />
      </body>
    </html>
  );
}
