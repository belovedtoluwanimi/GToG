import { ImageResponse } from "next/og";
import { OG_SIZE, OgMark } from "@/lib/og";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "Grove Ticket — events, tickets and check-in";

export default function Image() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#0E1311", padding: 72, color: "#F6F3EC" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <OgMark size={72} />
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span style={{ fontSize: 44, fontWeight: 700, letterSpacing: -1 }}>Grove</span>
            <span style={{ fontSize: 15, letterSpacing: 9, color: "#C8F169" }}>TICKET</span>
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <span style={{ fontSize: 76, fontWeight: 700, letterSpacing: -3, lineHeight: 1.02 }}>Find the room.</span>
          <span style={{ fontSize: 76, fontWeight: 700, letterSpacing: -3, lineHeight: 1.02, color: "#6FD3A4" }}>Get in with one scan.</span>
        </div>
      </div>
    ),
    size,
  );
}
