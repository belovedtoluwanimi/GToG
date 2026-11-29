import { describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { db, baseEventInput, makeOrganizer, makeUser, setupCleanDatabase } from "./helpers";
import { addTicketType, createEvent, publishEvent, unpublishEvent, updateEvent } from "@/lib/services/events";
import { createOrder } from "@/lib/services/orders";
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

describe("online events: link emails", () => {
  it("emails each ticket holder once, linking to their ticket rather than the raw link", async () => {
    process.env.DATABASE_URL ??= process.env.TEST_DATABASE_URL ?? "postgres://grove:grove@localhost:5432/grove_test";
    delete process.env.RESEND_API_KEY; // dev mode: emails are printed instead of sent
    delete process.env.SMTP_USER;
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
