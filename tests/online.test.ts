import { describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { db, baseEventInput, makeOrganizer, makeUser, setupCleanDatabase } from "./helpers";
import { addTicketType, createEvent, publishEvent, unpublishEvent, updateEvent } from "@/lib/services/events";
import { createOrder } from "@/lib/services/orders";
import { joinOnlineEvent, ONLINE_CHECKIN_OPENS_MS } from "@/lib/services/tickets";
import { tickets } from "@/lib/db/schema";
import { notifyJoinLinkChanged } from "@/lib/services/notifications";

setupCleanDatabase();

const LINK = "https://meet.example.com/abc-defg";
const onlineInput = (onlineUrl = "") => ({ ...baseEventInput(), format: "online", onlineUrl });

async function onlineEventWithTicket(onlineUrl = LINK) {
  const org = await makeOrganizer();
  const event = await createEvent(db, org.id, onlineInput(onlineUrl));
  const type = await addTicketType(db, org.id, event.id, { name: "Free", description: "", price: 0, quantity: 50, maxPerOrder: 5, hidden: false });
  await publishEvent(db, org.id, event.id);
  const buyer = await makeUser();
  const { order } = await createOrder(db, buyer.id, event.id, [{ ticketTypeId: type.id, quantity: 1 }]);
  const [ticket] = await db.select().from(tickets).where(eq(tickets.orderId, order.id));
  return { org, event, buyer, ticket };
}

describe("online events: publishing", () => {
  it("won't publish an online event without a joining link", async () => {
    const org = await makeOrganizer();
    const event = await createEvent(db, org.id, onlineInput());
    await addTicketType(db, org.id, event.id, { name: "Free", description: "", price: 0, quantity: 10, maxPerOrder: 5, hidden: false });
    await expect(publishEvent(db, org.id, event.id)).rejects.toThrow(/joining link/);
  });

  it("won't let a published online event lose its link, but a draft can", async () => {
    const { org, event } = await onlineEventWithTicket();
    await expect(updateEvent(db, org.id, event.id, onlineInput())).rejects.toThrow(/joining link/);
    await unpublishEvent(db, org.id, event.id);
    await expect(updateEvent(db, org.id, event.id, onlineInput())).resolves.toMatchObject({ joinLinkChange: null });
  });

  it("reports whether the joining link was added or changed", async () => {
    const org = await makeOrganizer();
    const draft = await createEvent(db, org.id, onlineInput());
    expect((await updateEvent(db, org.id, draft.id, onlineInput(LINK))).joinLinkChange).toBe("added");
    expect((await updateEvent(db, org.id, draft.id, onlineInput(LINK))).joinLinkChange).toBeNull();
    expect((await updateEvent(db, org.id, draft.id, onlineInput("https://zoom.us/j/1"))).joinLinkChange).toBe("changed");
    expect((await updateEvent(db, org.id, draft.id, baseEventInput())).joinLinkChange).toBeNull();
  });
});

describe("online events: joining", () => {
  it("sends the holder to the link and records attendance once the event is near", async () => {
    const { event, buyer, ticket } = await onlineEventWithTicket();
    const early = new Date(event.startsAt.getTime() - ONLINE_CHECKIN_OPENS_MS - 60_000);
    expect(await joinOnlineEvent(db, buyer.id, ticket.id, early)).toEqual({ ok: true, url: LINK, checkedIn: false });

    const atStart = new Date(event.startsAt.getTime() + 5 * 60_000);
    expect(await joinOnlineEvent(db, buyer.id, ticket.id, atStart)).toEqual({ ok: true, url: LINK, checkedIn: true });
    const [row] = await db.select().from(tickets).where(eq(tickets.id, ticket.id));
    expect(row.checkedInAt?.getTime()).toBe(atStart.getTime());

    // Rejoining still works and keeps the first join time.
    const later = new Date(atStart.getTime() + 30 * 60_000);
    expect(await joinOnlineEvent(db, buyer.id, ticket.id, later)).toEqual({ ok: true, url: LINK, checkedIn: false });
    const [again] = await db.select().from(tickets).where(eq(tickets.id, ticket.id));
    expect(again.checkedInAt?.getTime()).toBe(atStart.getTime());
  });

  it("only works for the ticket holder, before the event ends, on valid tickets", async () => {
    const { event, buyer, ticket } = await onlineEventWithTicket();
    const stranger = await makeUser("Stranger");
    expect(await joinOnlineEvent(db, stranger.id, ticket.id)).toEqual({ ok: false, reason: "not_found" });
    expect(await joinOnlineEvent(db, buyer.id, ticket.id, new Date(event.endsAt.getTime() + 1000))).toEqual({ ok: false, reason: "ended" });
    await db.update(tickets).set({ status: "void" }).where(eq(tickets.id, ticket.id));
    expect(await joinOnlineEvent(db, buyer.id, ticket.id)).toEqual({ ok: false, reason: "void" });
  });

  it("refuses in-person tickets and online events whose link was removed", async () => {
    const { org, event, buyer, ticket } = await onlineEventWithTicket();
    await unpublishEvent(db, org.id, event.id);
    await updateEvent(db, org.id, event.id, onlineInput());
    expect(await joinOnlineEvent(db, buyer.id, ticket.id)).toEqual({ ok: false, reason: "no_link" });
    await updateEvent(db, org.id, event.id, baseEventInput());
    expect(await joinOnlineEvent(db, buyer.id, ticket.id)).toEqual({ ok: false, reason: "not_online" });
  });
});

describe("online events: link emails", () => {
  it("emails each ticket holder once, linking to their ticket rather than the raw link", async () => {
    process.env.DATABASE_URL ??= process.env.TEST_DATABASE_URL ?? "postgres://grove:grove@localhost:5432/grove_test";
    delete process.env.RESEND_API_KEY; // dev mode: emails are printed instead of sent
    const { event, buyer, ticket } = await onlineEventWithTicket();
    const printed: string[] = [];
    const spy = vi.spyOn(console, "info").mockImplementation((m: string) => void printed.push(m));
    try {
      await notifyJoinLinkChanged(event.id, "changed");
    } finally {
      spy.mockRestore();
    }
    expect(printed).toHaveLength(1);
    expect(printed[0]).toContain(`To: ${buyer.email}`);
    expect(printed[0]).toContain("has changed");
    expect(printed[0]).toContain(`/tickets/${ticket.id}`);
    expect(printed[0]).not.toContain(LINK);
  });
});
