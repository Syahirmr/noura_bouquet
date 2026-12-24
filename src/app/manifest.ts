import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Noura Bouquet",
    short_name: "Noura",
    description: "Operasional & Keuangan Studio Noura Bouquet",
    start_url: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#FCF8F9",
    theme_color: "#3E0911",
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
