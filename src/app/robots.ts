import type { MetadataRoute } from "next";
import { appUrl } from "@/lib/config";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/api/", "/organizer", "/tickets", "/orders", "/account", "/reset-password", "/verify-email"] }],
    sitemap: `${appUrl()}/sitemap.xml`,
  };
}
