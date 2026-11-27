import { ImageResponse } from "next/og";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { images } from "@/lib/db/schema";
import { getEventBySlug } from "@/lib/services/events";
import { formatDate, formatTime } from "@/lib/dates";
import { OG_SIZE, OgMark } from "@/lib/og";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "Event on Grove Ticket";

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = await getEventBySlug(getDb(), slug, null);
  let cover: string | null = null;
  if (data?.event.coverImageId) {
    const [img] = await getDb().select({ data: images.data, type: images.contentType }).from(images).where(eq(images.id, data.event.coverImageId)).limit(1);
    if (img && (img.type === "image/jpeg" || img.type === "image/png")) cover = `data:${img.type};base64,${img.data.toString("base64")}`;
  }
  const e = data?.event;
  const where = e ? (e.format === "online" ? "Online" : [e.venueName, e.city].filter(Boolean).join(", ")) : "";
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#0E1311", color: "#F6F3EC", position: "relative" }}>
        {cover ? (
          // eslint-disable-next-line jsx-a11y/alt-text -- decorative background in a generated image
          <img src={cover} width={1200} height={630} style={{ position: "absolute", inset: 0, objectFit: "cover", opacity: 0.45 }} />
        ) : null}
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 68, width: "100%", background: "linear-gradient(0deg, rgba(14,19,17,0.95) 0%, rgba(14,19,17,0.2) 100%)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <OgMark size={56} />
            <span style={{ fontSize: 30, fontWeight: 700 }}>Grove Ticket</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            {e ? (
              <span style={{ fontSize: 28, color: "#C8F169" }}>
                {formatDate(e.startsAt, e.timezone)} · {formatTime(e.startsAt, e.timezone, true)}
              </span>
            ) : null}
            <span style={{ fontSize: 68, fontWeight: 700, letterSpacing: -2, lineHeight: 1.05, marginTop: 12 }}>{e?.title ?? "Event"}</span>
            {where ? <span style={{ fontSize: 30, color: "#a9b0ab", marginTop: 16 }}>{where}</span> : null}
          </div>
        </div>
      </div>
    ),
    size,
  );
}
