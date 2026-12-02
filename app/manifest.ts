import type { MetadataRoute } from "next"

// Installable on phones ("Add to Home Screen").
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Clock'd",
    short_name: "Clock'd",
    description: "Log your week. Press Send. Done.",
    start_url: "/",
    display: "standalone",
    background_color: "#f1f1f4",
    theme_color: "#f1f1f4",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  }
}
