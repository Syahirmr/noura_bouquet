import type { MetadataRoute } from "next";
import { getActiveThemeMetadata, mixHexColors } from "@/lib/theme";

export const dynamic = "force-dynamic";

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const theme = await getActiveThemeMetadata();
  const backgroundColor = mixHexColors("#FFFFFF", theme.primaryColor, 0.04);

  return {
    name: "Noura Bouquet",
    short_name: "Noura",
    description: "Operasional & Keuangan Studio Noura Bouquet",
    start_url: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: backgroundColor,
    theme_color: theme.primaryColor,
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
