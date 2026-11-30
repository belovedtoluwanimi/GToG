import { ImageResponse } from "next/og";
import { eq } from "drizzle-orm";
import QRCode from "qrcode";
import { getDb } from "@/lib/db";
import { images } from "@/lib/db/schema";
import { getEventBySlug } from "@/lib/services/events";
import { formatDate, formatTime } from "@/lib/dates";
import { OgMark } from "@/lib/og";
import { appUrl } from "@/lib/config";

/**
 * A 1080×1920 story image of an event (Instagram, WhatsApp Status, Snapchat, TikTok), with a QR code to
 * the event page. Instagram has no web share link, so this is how an event gets onto Instagram.
 */
export async function GET(_req: Request, ctx: RouteContext<"/events/[slug]/story">) {
  const { slug } = await ctx.params;
  const data = await getEventBySlug(getDb(), slug, null);
  if (!data || data.event.status !== "published") return new Response("Not found", { status: 404 });
  const e = data.event;

  let cover: string | null = null;
  if (e.coverImageId) {
    const [img] = await getDb().select({ data: images.data, type: images.contentType }).from(images).where(eq(images.id, e.coverImageId)).limit(1);
    if (img && (img.type === "image/jpeg" || img.type === "image/png")) cover = `data:${img.type};base64,${img.data.toString("base64")}`;
  }
  const url = `${appUrl()}/events/${e.slug}`;
  const qr = await QRCode.toDataURL(url, { width: 360, margin: 1, color: { dark: "#0E1311", light: "#FFFFFF" } });
  const where = e.format === "online" ? "Online event" : [e.venueName, e.city].filter(Boolean).join(", ");

  const res = new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#0E1311", color: "#F6F3EC", position: "relative" }}>
        {cover ? (
          // eslint-disable-next-line jsx-a11y/alt-text, @next/next/no-img-element -- decorative background in a generated image
          <img src={cover} width={1080} height={1920} style={{ position: "absolute", inset: 0, objectFit: "cover", opacity: 0.55 }} />
        ) : null}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            width: "100%",
            height: "100%",
            padding: "120px 84px",
            background: "linear-gradient(0deg, rgba(14,19,17,0.97) 0%, rgba(14,19,17,0.75) 45%, rgba(14,19,17,0.35) 100%)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
            <OgMark size={72} />
            <span style={{ fontSize: 40, fontWeight: 700 }}>Grove Ticket</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span style={{ fontSize: 40, color: "#C8F169" }}>
              {formatDate(e.startsAt, e.timezone)} · {formatTime(e.startsAt, e.timezone, true)}
            </span>
            <span style={{ fontSize: 96, fontWeight: 700, letterSpacing: -3, lineHeight: 1.04, marginTop: 20 }}>{e.title}</span>
            {where ? <span style={{ fontSize: 42, color: "#c6ccc8", marginTop: 24 }}>{where}</span> : null}
            <div style={{ display: "flex", alignItems: "center", gap: 36, marginTop: 72, padding: 28, borderRadius: 28, background: "rgba(246,243,236,0.08)" }}>
              {/* eslint-disable-next-line jsx-a11y/alt-text, @next/next/no-img-element -- QR code in a generated image */}
              <img src={qr} width={220} height={220} style={{ borderRadius: 16 }} />
              <div style={{ display: "flex", flexDirection: "column" }}>
                <span style={{ fontSize: 44, fontWeight: 700 }}>Get your tickets</span>
                <span style={{ fontSize: 32, color: "#c6ccc8", marginTop: 10 }}>Scan, or tap the link</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    ),
    { width: 1080, height: 1920 },
  );
  res.headers.set("Cache-Control", "public, max-age=300");
  return res;
}
