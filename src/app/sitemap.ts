import type { MetadataRoute } from "next";
import { getDb } from "@/lib/db";
import { listPublishedSlugs } from "@/lib/services/events";
import { appUrl } from "@/lib/config";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = appUrl();
  const fixed: MetadataRoute.Sitemap = [
    { url: `${base}/`, changeFrequency: "daily", priority: 1 },
    { url: `${base}/events`, changeFrequency: "hourly", priority: 0.9 },
    { url: `${base}/organize`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${base}/about`, changeFrequency: "monthly", priority: 0.5 },
    { url: `${base}/privacy`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${base}/terms`, changeFrequency: "yearly", priority: 0.2 },
  ];
  try {
    const events = await listPublishedSlugs(getDb());
    return [...fixed, ...events.map((e) => ({ url: `${base}/events/${e.slug}`, lastModified: e.updatedAt, changeFrequency: "daily" as const, priority: 0.8 }))];
  } catch {
    return fixed;
  }
}
