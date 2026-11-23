import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Lokahita — Verified Giving",
    short_name: "Lokahita",
    description: "Verified organisations, transparent payments and proof-backed social impact.",
    start_url: "/",
    display: "standalone",
    background_color: "#f5f0e4",
    theme_color: "#0b1611",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
