import type { MetadataRoute } from "next";

/** Makes Grove Ticket installable as an app (Android "Install", iPhone "Add to Home Screen"). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Grove Ticket",
    short_name: "Grove Ticket",
    description: "Find events, keep your tickets, and check guests in.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#F6F3EC",
    theme_color: "#0E1311",
    categories: ["events", "entertainment", "lifestyle"],
    icons: [
      { src: "/pwa/icon-192.png", type: "image/png", sizes: "192x192", purpose: "any" },
      { src: "/pwa/icon-512.png", type: "image/png", sizes: "512x512", purpose: "any" },
      { src: "/pwa/icon-maskable-192.png", type: "image/png", sizes: "192x192", purpose: "maskable" },
      { src: "/pwa/icon-maskable-512.png", type: "image/png", sizes: "512x512", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "My tickets", url: "/tickets", icons: [{ src: "/pwa/icon-192.png", sizes: "192x192" }] },
      { name: "Discover events", url: "/events", icons: [{ src: "/pwa/icon-192.png", sizes: "192x192" }] },
      { name: "Organizer dashboard", url: "/organizer", icons: [{ src: "/pwa/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
