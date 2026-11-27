import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Grove Ticket",
    short_name: "Grove Ticket",
    description: "Events, tickets and check-in.",
    start_url: "/tickets",
    display: "standalone",
    background_color: "#F6F3EC",
    theme_color: "#0E1311",
    icons: [
      { src: "/icon.svg", type: "image/svg+xml", sizes: "any" },
      { src: "/apple-icon", type: "image/png", sizes: "180x180" },
    ],
  };
}
