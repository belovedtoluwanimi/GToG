import { describe, expect, it } from "vitest";
import { shareLinks } from "@/lib/share";

describe("event share links", () => {
  const links = shareLinks({ url: "https://g-to-g.vercel.app/events/rooftop-sessions-ab12", title: "Rooftop & Friends", text: "Rooftop & Friends, Fri 12 Dec. Get your tickets:" });

  it("puts the link and text in each platform's compose URL, safely encoded", () => {
    expect(links.whatsapp).toBe(
      "https://wa.me/?text=" + encodeURIComponent("Rooftop & Friends, Fri 12 Dec. Get your tickets:\nhttps://g-to-g.vercel.app/events/rooftop-sessions-ab12"),
    );
    expect(new URL(links.facebook).searchParams.get("u")).toBe("https://g-to-g.vercel.app/events/rooftop-sessions-ab12");
    expect(new URL(links.x).searchParams.get("url")).toBe("https://g-to-g.vercel.app/events/rooftop-sessions-ab12");
    expect(new URL(links.x).searchParams.get("text")).toBe("Rooftop & Friends, Fri 12 Dec. Get your tickets:");
    expect(new URL(links.linkedin).searchParams.get("url")).toBe("https://g-to-g.vercel.app/events/rooftop-sessions-ab12");
    expect(new URL(links.telegram).searchParams.get("url")).toBe("https://g-to-g.vercel.app/events/rooftop-sessions-ab12");
  });

  it("email has the title as subject and the link in the body", () => {
    const mail = new URL(links.email);
    expect(mail.protocol).toBe("mailto:");
    expect(mail.searchParams.get("subject")).toBe("Rooftop & Friends");
    expect(mail.searchParams.get("body")).toContain("https://g-to-g.vercel.app/events/rooftop-sessions-ab12");
  });
});
