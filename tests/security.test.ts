import { describe, expect, it, beforeAll } from "vitest";
import { createHmac } from "node:crypto";
import { db, baseEventInput, makeOrganizer, makePublishedEvent, makeUser, setupCleanDatabase } from "./helpers";
import {
  addTicketType,
  createEvent,
  deleteEvent,
  getEventBySlug,
  getEventReport,
  listAttendees,
  publishEvent,
  updateEvent,
} from "@/lib/services/events";
import { createOrder, getOrderForUser, cancelOrder } from "@/lib/services/orders";
import { checkInTicket, getUserTicket, listUserTickets } from "@/lib/services/tickets";
import { NotFoundError } from "@/lib/errors";
import { isValidWebhookSignature } from "@/lib/paystack";
import { authenticate, consumeAuthToken, createAuthToken, registerUser } from "@/lib/services/users";

setupCleanDatabase();
beforeAll(() => {
  process.env.PAYSTACK_SECRET_KEY = "sk_test_dummy";
});

describe("organizer isolation", () => {
  it("prevents another organizer from reading or modifying an event", async () => {
    const a = await makeOrganizer("A");
    const b = await makeOrganizer("B");
    const { event, types } = await makePublishedEvent(a.id, [{ name: "GA", price: 0, quantity: 10 }]);
    await expect(updateEvent(db, b.id, event.id, baseEventInput())).rejects.toBeInstanceOf(NotFoundError);
    await expect(publishEvent(db, b.id, event.id)).rejects.toBeInstanceOf(NotFoundError);
    await expect(deleteEvent(db, b.id, event.id)).rejects.toBeInstanceOf(NotFoundError);
    await expect(addTicketType(db, b.id, event.id, { name: "X", price: 0, quantity: 1, maxPerOrder: 1 })).rejects.toBeInstanceOf(
      NotFoundError,
    );
    await expect(getEventReport(db, b.id, event.id)).rejects.toBeInstanceOf(NotFoundError);
    await expect(listAttendees(db, b.id, event.id)).rejects.toBeInstanceOf(NotFoundError);
    void types;
  });

  it("hides drafts from the public but shows them to their organizer", async () => {
    const a = await makeOrganizer("A");
    const draft = await createEvent(db, a.id, baseEventInput());
    expect(await getEventBySlug(db, draft.slug, null)).toBeNull();
    expect((await getEventBySlug(db, draft.slug, a.id))?.isOwner).toBe(true);
  });

  it("blocks paid publishing without payments configured or payout details", async () => {
    const org = await makeUser("No payout");
    const event = await createEvent(db, org.id, baseEventInput());
    await addTicketType(db, org.id, event.id, { name: "Paid", price: 10, quantity: 5, maxPerOrder: 2 });
    await expect(publishEvent(db, org.id, event.id)).rejects.toThrow(/Set up payouts/);
    delete process.env.PAYSTACK_SECRET_KEY;
    try {
      await expect(publishEvent(db, org.id, event.id)).rejects.toThrow(/payments are not configured/);
    } finally {
      process.env.PAYSTACK_SECRET_KEY = "sk_test_dummy";
    }
  });

  it("refuses to delete events with orders", async () => {
    const org = await makeOrganizer();
    const { event, types } = await makePublishedEvent(org.id, [{ name: "GA", price: 0, quantity: 10 }]);
    const buyer = await makeUser();
    await createOrder(db, buyer.id, event.id, [{ ticketTypeId: types[0].id, quantity: 1 }]);
    await expect(deleteEvent(db, org.id, event.id)).rejects.toThrow(/can.t be deleted/); // a free ticket counts as paid
  });
});

describe("attendee isolation", () => {
  it("keeps tickets and orders private to their owner", async () => {
    const org = await makeOrganizer();
    const { event, types } = await makePublishedEvent(org.id, [{ name: "GA", price: 0, quantity: 10 }]);
    const alice = await makeUser("Alice");
    const mallory = await makeUser("Mallory");
    const { order } = await createOrder(db, alice.id, event.id, [{ ticketTypeId: types[0].id, quantity: 1 }]);
    const mine = await listUserTickets(db, alice.id);
    const ticketId = mine.upcoming[0].tickets[0].id;
    expect(await getUserTicket(db, alice.id, ticketId)).not.toBeNull();
    expect(await getUserTicket(db, mallory.id, ticketId)).toBeNull();
    expect(await getOrderForUser(db, mallory.id, order.id)).toBeNull();
    await expect(cancelOrder(db, mallory.id, order.id)).rejects.toBeInstanceOf(NotFoundError);
    expect((await listUserTickets(db, mallory.id)).upcoming).toHaveLength(0);
  });
});

describe("check-in", () => {
  it("admits a valid ticket once and explains every failure", async () => {
    const org = await makeOrganizer();
    const other = await makeOrganizer("Other");
    const { event, types } = await makePublishedEvent(org.id, [{ name: "GA", price: 0, quantity: 10 }]);
    const { event: otherEvent } = await makePublishedEvent(other.id, [{ name: "GA", price: 0, quantity: 10 }]);
    const buyer = await makeUser("Guest");
    await createOrder(db, buyer.id, event.id, [{ ticketTypeId: types[0].id, quantity: 1 }]);
    const code = (await listUserTickets(db, buyer.id)).upcoming[0].tickets[0].code;

    const formatted = code.match(/.{4}/g)!.join("-").toLowerCase();
    const first = await checkInTicket(db, org.id, event.id, formatted);
    expect(first.ok).toBe(true);

    const again = await checkInTicket(db, org.id, event.id, code);
    expect(again).toMatchObject({ ok: false, reason: "already_used" });

    expect(await checkInTicket(db, org.id, event.id, "ZZZZZZZZZZZZ")).toMatchObject({ ok: false, reason: "invalid" });
    expect(await checkInTicket(db, org.id, event.id, "hello")).toMatchObject({ ok: false, reason: "malformed" });
    expect(await checkInTicket(db, other.id, otherEvent.id, code)).toMatchObject({ ok: false, reason: "wrong_event" });
    // A different organizer can't scan against this event at all.
    await expect(checkInTicket(db, other.id, event.id, code)).rejects.toBeInstanceOf(NotFoundError);
  });

  it("admits exactly once under concurrent scans", async () => {
    const org = await makeOrganizer();
    const { event, types } = await makePublishedEvent(org.id, [{ name: "GA", price: 0, quantity: 10 }]);
    const buyer = await makeUser("Guest");
    await createOrder(db, buyer.id, event.id, [{ ticketTypeId: types[0].id, quantity: 1 }]);
    const code = (await listUserTickets(db, buyer.id)).upcoming[0].tickets[0].code;
    const results = await Promise.all(Array.from({ length: 8 }, () => checkInTicket(db, org.id, event.id, code)));
    expect(results.filter((r) => r.ok)).toHaveLength(1);
  });
});

describe("authentication primitives", () => {
  it("rejects wrong passwords and duplicate emails (case-insensitive)", async () => {
    await registerUser(db, { name: "Case", email: "case@example.com", password: "password123" });
    await expect(registerUser(db, { name: "Case", email: "CASE@example.com", password: "password123" })).rejects.toThrow(
      /already exists/,
    );
    expect(await authenticate(db, "case@example.com", "wrong-pass1")).toBeNull();
    expect(await authenticate(db, "nobody@example.com", "password123")).toBeNull();
    expect((await authenticate(db, "CASE@example.com", "password123"))?.email).toBe("case@example.com");
  });

  it("auth tokens are single-use", async () => {
    const u = await makeUser();
    const token = await createAuthToken(db, u.id, "reset_password");
    expect(await consumeAuthToken(db, token, "verify_email")).toBeNull();
    expect(await consumeAuthToken(db, token, "reset_password")).toBe(u.id);
    expect(await consumeAuthToken(db, token, "reset_password")).toBeNull();
  });

  it("validates Paystack webhook signatures", () => {
    const body = JSON.stringify({ event: "charge.success", data: { reference: "x" } });
    const sig = createHmac("sha512", "sk_test_dummy").update(body).digest("hex");
    expect(isValidWebhookSignature(body, sig)).toBe(true);
    expect(isValidWebhookSignature(body + " ", sig)).toBe(false);
    expect(isValidWebhookSignature(body, null)).toBe(false);
    expect(isValidWebhookSignature(body, "abc")).toBe(false);
  });
});

describe("platform admin", () => {
  it("only admits listed addresses that the account has confirmed", async () => {
    const { isPlatformAdmin } = await import("@/lib/config");
    const prev = process.env.ADMIN_EMAILS;
    process.env.ADMIN_EMAILS = " Boss@Example.com , other@example.com";
    try {
      expect(isPlatformAdmin({ email: "boss@example.com", emailVerifiedAt: new Date() })).toBe(true);
      expect(isPlatformAdmin({ email: "boss@example.com", emailVerifiedAt: null })).toBe(false);
      expect(isPlatformAdmin({ email: "someone@example.com", emailVerifiedAt: new Date() })).toBe(false);
    } finally {
      if (prev === undefined) delete process.env.ADMIN_EMAILS;
      else process.env.ADMIN_EMAILS = prev;
    }
  });
});
