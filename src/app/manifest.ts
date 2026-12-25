import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "MEMORA — Digital Archive",
    short_name: "MEMORA",
    description: "Your moments, always within reach.",
    start_url: "/",
    display: "standalone",
    background_color: "#FFD400",
    theme_color: "#FFD400",
    orientation: "portrait-primary",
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
        purpose: "maskable",
      },
    ],
  };
}
