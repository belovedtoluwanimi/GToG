import { describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { db, baseEventInput, makeOrganizer, makeUser, setupCleanDatabase } from "./helpers";
import { addTicketType, createEvent, publishEvent } from "@/lib/services/events";
import { createOrder } from "@/lib/services/orders";
import {
  ACCESS_OPENS_BEFORE_MS,
  endAccessSession,
  getAccessOverview,
  getLobbyState,
  joinEvent,
  lobbyKey,
  setTicketAccess,
  touchAccess,
} from "@/lib/services/access";
import { accessLogs, eventAccessSessions, orders, sessions, tickets } from "@/lib/db/schema";
import { generateToken, hashToken } from "@/lib/auth/tokens";
import { NotFoundError } from "@/lib/errors";

setupCleanDatabase();

const LINK = "https://meet.example.com/abc-defg";

/** A sign-in session (one browser/device), as createSession would make it. Returns its database id. */
async function signIn(userId: string) {
  const id = hashToken(generateToken());
  await db.insert(sessions).values({ id, userId, expiresAt: new Date(Date.now() + 30 * 86_400_000) });
  return id;
}

async function onlineEvent(org?: { id: string }) {
  org ??= await makeOrganizer();
  const event = await createEvent(db, org.id, { ...baseEventInput(), format: "online", onlineUrl: LINK });
  const type = await addTicketType(db, org.id, event.id, { name: "Free", description: "", price: 0, quantity: 50, maxPerOrder: 5, hidden: false });
  await publishEvent(db, org.id, event.id);
  return { org, event, type };
}

async function buy(userId: string, eventId: string, typeId: string) {
  const { order } = await createOrder(db, userId, eventId, [{ ticketTypeId: typeId, quantity: 1 }]);
  const [ticket] = await db.select().from(tickets).where(eq(tickets.orderId, order.id));
  return ticket;
}

async function setup() {
  const { org, event, type } = await onlineEvent();
  const buyer = await makeUser("Joseph");
  const ticket = await buy(buyer.id, event.id, type.id);
  const laptop = await signIn(buyer.id);
  const live = new Date(event.startsAt.getTime() + 5 * 60_000);
  return { org, event, type, buyer, ticket, laptop, live };
}

const logTypes = async (ticketId: string) =>
  (await db.select({ type: accessLogs.type, detail: accessLogs.detail }).from(accessLogs).where(eq(accessLogs.ticketId, ticketId)).orderBy(accessLogs.createdAt)).map(
    (l) => (l.detail ? `${l.type}:${l.detail}` : l.type),
  );

describe("online access: the legitimate attendee", () => {
  it("1. valid ticket, owner, inside the window → access granted, session created, attendance recorded", async () => {
    const { buyer, ticket, laptop, live } = await setup();
    expect(lobbyKey(await getLobbyState(db, { userId: buyer.id, authSessionId: laptop, deviceKey: laptop, ticketId: ticket.id, now: live }))).toBe("ready");

    const res = await joinEvent(db, { userId: buyer.id, authSessionId: laptop, deviceKey: laptop, ticketId: ticket.id, now: live, device: "Chrome on macOS" });
    expect(res).toEqual({ ok: true, venue: "link", url: LINK, checkedIn: true, resumed: false });

    const [s] = await db.select().from(eventAccessSessions).where(eq(eventAccessSessions.ticketId, ticket.id));
    expect(s).toMatchObject({ authSessionId: laptop, deviceKey: laptop, device: "Chrome on macOS", endedAt: null });
    const [t] = await db.select().from(tickets).where(eq(tickets.id, ticket.id));
    expect(t.checkedInAt?.getTime()).toBe(live.getTime());
    expect(await logTypes(ticket.id)).toEqual(["session_created", "access_granted"]);
    expect(lobbyKey(await getLobbyState(db, { userId: buyer.id, authSessionId: laptop, deviceKey: laptop, ticketId: ticket.id, now: live }))).toBe("active_here");
  });

  it("7. refreshing / rejoining from the same device reuses the session and keeps the first join time", async () => {
    const { buyer, ticket, laptop, live } = await setup();
    await joinEvent(db, { userId: buyer.id, authSessionId: laptop, deviceKey: laptop, ticketId: ticket.id, now: live });
    const later = new Date(live.getTime() + 40 * 60_000); // even after the idle window: it's still this device
    expect(await joinEvent(db, { userId: buyer.id, authSessionId: laptop, deviceKey: laptop, ticketId: ticket.id, now: later })).toEqual({ ok: true, venue: "link", url: LINK, checkedIn: false, resumed: true });
    expect(await db.select().from(eventAccessSessions).where(eq(eventAccessSessions.ticketId, ticket.id))).toHaveLength(1);
    const [t] = await db.select().from(tickets).where(eq(tickets.id, ticket.id));
    expect(t.checkedInAt?.getTime()).toBe(live.getTime());
  });

  it("8. browser restart, or signing out and back in on the same device, keeps access on that device", async () => {
    const { buyer, ticket, laptop, live } = await setup();
    const device = "laptop-device-key";
    await joinEvent(db, { userId: buyer.id, authSessionId: laptop, deviceKey: device, ticketId: ticket.id, now: live });
    // Restart: the cookies persist, so it's the same device.
    expect(lobbyKey(await getLobbyState(db, { userId: buyer.id, authSessionId: laptop, deviceKey: device, ticketId: ticket.id, now: live }))).toBe("active_here");

    await db.delete(sessions).where(eq(sessions.id, laptop)); // sign out: the device cookie stays
    const again = await signIn(buyer.id);
    expect(lobbyKey(await getLobbyState(db, { userId: buyer.id, authSessionId: again, deviceKey: device, ticketId: ticket.id, now: live }))).toBe("active_here");
    expect(await joinEvent(db, { userId: buyer.id, authSessionId: again, deviceKey: device, ticketId: ticket.id, now: live })).toMatchObject({ ok: true, resumed: true });
    const all = await db.select().from(eventAccessSessions).where(eq(eventAccessSessions.ticketId, ticket.id));
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ authSessionId: again, deviceKey: device, endedAt: null });

    // Signing out doesn't free the ticket for a different device.
    await db.delete(sessions).where(eq(sessions.id, again));
    const phone = await signIn(buyer.id);
    expect(await joinEvent(db, { userId: buyer.id, authSessionId: phone, deviceKey: "phone-device-key", ticketId: ticket.id, now: live })).toEqual({ ok: false, reason: "active_elsewhere" });
  });

  it("8b. a browser without a device cookie can't open a session", async () => {
    const { buyer, ticket, laptop, live } = await setup();
    expect(await joinEvent(db, { userId: buyer.id, authSessionId: laptop, deviceKey: null, ticketId: ticket.id, now: live })).toEqual({ ok: false, reason: "signed_out" });
    expect(await db.select().from(eventAccessSessions)).toHaveLength(0);
  });
});

describe("online access: forwarding and manipulation", () => {
  it("2. a forwarded ticket link gives another account nothing, and is logged against the ticket", async () => {
    const { ticket, live } = await setup();
    const mary = await makeUser("Mary");
    const marysBrowser = await signIn(mary.id);
    expect(await getLobbyState(db, { userId: mary.id, authSessionId: marysBrowser, deviceKey: marysBrowser, ticketId: ticket.id, now: live })).toEqual({ kind: "denied", reason: "not_found" });
    expect(await joinEvent(db, { userId: mary.id, authSessionId: marysBrowser, deviceKey: marysBrowser, ticketId: ticket.id, now: live})).toEqual({ ok: false, reason: "not_found" });
    expect(await touchAccess(db, { userId: mary.id, authSessionId: marysBrowser, deviceKey: marysBrowser, ticketId: ticket.id, now: live })).toEqual({ kind: "denied", reason: "not_found" });
    expect(await db.select().from(eventAccessSessions)).toHaveLength(0);
    const [entry] = await db.select().from(accessLogs).where(eq(accessLogs.ticketId, ticket.id));
    expect(entry).toMatchObject({ type: "access_denied", detail: "not_owner", userId: mary.id });
  });

  it("9. forged, foreign or missing sign-in sessions and malformed ticket ids are refused", async () => {
    const { buyer, ticket, live } = await setup();
    const mary = await makeUser("Mary");
    const marysBrowser = await signIn(mary.id);
    const ctx = { userId: buyer.id, ticketId: ticket.id, now: live, deviceKey: "d" };
    expect(await joinEvent(db, { ...ctx, authSessionId: hashToken("tampered-cookie"), deviceKey: "d" })).toEqual({ ok: false, reason: "signed_out" });
    expect(await joinEvent(db, { ...ctx, authSessionId: marysBrowser, deviceKey: marysBrowser })).toEqual({ ok: false, reason: "signed_out" }); // someone else's session
    expect(await joinEvent(db, { ...ctx, authSessionId: null, deviceKey: null })).toEqual({ ok: false, reason: "signed_out" });
    const expired = await signIn(buyer.id);
    await db.update(sessions).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(sessions.id, expired));
    expect(await joinEvent(db, { ...ctx, authSessionId: expired, deviceKey: expired })).toEqual({ ok: false, reason: "signed_out" });

    const laptop = await signIn(buyer.id);
    for (const bad of ["1", "../../admin", `${ticket.id}x`, "00000000-0000-0000-0000-000000000000"]) {
      expect(await joinEvent(db, { ...ctx, authSessionId: laptop, deviceKey: laptop, ticketId: bad })).toEqual({ ok: false, reason: "not_found" });
    }
    expect(await db.select().from(eventAccessSessions)).toHaveLength(0);
  });

  it("4. a ticket only opens its own event: another event's ticket id, or an in-person ticket, is refused", async () => {
    const { org, buyer, laptop, live } = await setup();
    // Event B, ticket held by someone else.
    const b = await onlineEvent(org);
    const other = await makeUser("Other");
    const ticketB = await buy(other.id, b.event.id, b.type.id);
    expect(await joinEvent(db, { userId: buyer.id, authSessionId: laptop, deviceKey: laptop, ticketId: ticketB.id, now: live })).toEqual({ ok: false, reason: "not_found" });

    // The buyer's own ticket for an in-person event can't open anything online.
    const inPerson = await createEvent(db, org.id, baseEventInput());
    const t = await addTicketType(db, org.id, inPerson.id, { name: "GA", description: "", price: 0, quantity: 5, maxPerOrder: 5, hidden: false });
    await publishEvent(db, org.id, inPerson.id);
    const doorTicket = await buy(buyer.id, inPerson.id, t.id);
    expect(await joinEvent(db, { userId: buyer.id, authSessionId: laptop, deviceKey: laptop, ticketId: doorTicket.id, now: live })).toEqual({ ok: false, reason: "not_online" });
  });
});

describe("online access: ticket status and timing", () => {
  it("3. cancelled (void) tickets and unpaid/refunded orders are refused", async () => {
    const { buyer, ticket, laptop, live } = await setup();
    await db.update(tickets).set({ status: "void" }).where(eq(tickets.id, ticket.id));
    expect(await joinEvent(db, { userId: buyer.id, authSessionId: laptop, deviceKey: laptop, ticketId: ticket.id, now: live })).toEqual({ ok: false, reason: "void" });

    await db.update(tickets).set({ status: "valid" }).where(eq(tickets.id, ticket.id));
    await db.update(orders).set({ status: "refunded" }).where(eq(orders.id, ticket.orderId));
    expect(await joinEvent(db, { userId: buyer.id, authSessionId: laptop, deviceKey: laptop, ticketId: ticket.id, now: live })).toEqual({ ok: false, reason: "unpaid" });
    expect(await logTypes(ticket.id)).toEqual(["access_denied:void", "access_denied:unpaid"]);
  });

  it("5. access opens an hour before the start and closes at the end, by the server's clock", async () => {
    const { event, buyer, ticket, laptop } = await setup();
    const ctx = { userId: buyer.id, authSessionId: laptop, deviceKey: laptop, ticketId: ticket.id };
    const tooEarly = new Date(event.startsAt.getTime() - ACCESS_OPENS_BEFORE_MS - 1000);
    expect(await joinEvent(db, { ...ctx, now: tooEarly })).toEqual({ ok: false, reason: "not_open" });
    expect(lobbyKey(await getLobbyState(db, { ...ctx, now: tooEarly }))).toBe("denied:not_open");

    const doorsOpen = new Date(event.startsAt.getTime() - ACCESS_OPENS_BEFORE_MS + 1000);
    expect(await joinEvent(db, { ...ctx, now: doorsOpen })).toMatchObject({ ok: true, checkedIn: true });

    // The session dies with the event.
    expect(await joinEvent(db, { ...ctx, now: event.endsAt })).toEqual({ ok: false, reason: "ended" });
    expect(lobbyKey(await getLobbyState(db, { ...ctx, now: event.endsAt }))).toBe("denied:ended");
    const [s] = await db.select().from(eventAccessSessions).where(eq(eventAccessSessions.ticketId, ticket.id));
    expect(s.expiresAt.getTime()).toBe(event.endsAt.getTime());
  });
});

describe("online access: one device at a time", () => {
  it("6. a second device on the same account is refused, with no way to take over", async () => {
    const { buyer, ticket, laptop, live } = await setup();
    const phone = await signIn(buyer.id);
    await joinEvent(db, { userId: buyer.id, authSessionId: laptop, deviceKey: laptop, ticketId: ticket.id, now: live, device: "Chrome on macOS" });

    const later = new Date(live.getTime() + 60_000);
    expect(await getLobbyState(db, { userId: buyer.id, authSessionId: phone, deviceKey: phone, ticketId: ticket.id, now: later })).toMatchObject({
      kind: "active_elsewhere",
      device: "Chrome on macOS",
      endedHere: null,
    });
    expect(await joinEvent(db, { userId: buyer.id, authSessionId: phone, deviceKey: phone, ticketId: ticket.id, now: later })).toEqual({ ok: false, reason: "active_elsewhere" });
    // An old client still posting takeover=1 gets the same answer (the field is ignored).
    expect(await joinEvent(db, { userId: buyer.id, authSessionId: phone, deviceKey: phone, ticketId: ticket.id, now: later, ...({ takeover: true } as object) })).toEqual({ ok: false, reason: "active_elsewhere" });

    expect(lobbyKey(await touchAccess(db, { userId: buyer.id, authSessionId: laptop, deviceKey: laptop, ticketId: ticket.id, now: later }))).toBe("active_here");
    const open = await db.select().from(eventAccessSessions).where(and(eq(eventAccessSessions.ticketId, ticket.id)));
    expect(open.filter((s) => !s.endedAt).map((s) => s.deviceKey)).toEqual([laptop]);
    expect(await logTypes(ticket.id)).toEqual(["session_created", "access_granted", "multiple_session_detected:blocked", "multiple_session_detected:blocked"]);
  });

  it("6b. the lock holds for the whole event, even when the first device goes quiet", async () => {
    const { event, buyer, ticket, laptop, live } = await setup();
    const phone = await signIn(buyer.id);
    await joinEvent(db, { userId: buyer.id, authSessionId: laptop, deviceKey: laptop, ticketId: ticket.id, now: live });
    const nearEnd = new Date(event.endsAt.getTime() - 60_000); // no heartbeat since joining
    expect(await joinEvent(db, { userId: buyer.id, authSessionId: phone, deviceKey: phone, ticketId: ticket.id, now: nearEnd })).toEqual({ ok: false, reason: "active_elsewhere" });
    expect(await joinEvent(db, { userId: buyer.id, authSessionId: laptop, deviceKey: laptop, ticketId: ticket.id, now: nearEnd })).toMatchObject({ ok: true, resumed: true });
  });

  it("6d. after the organizer resets the device, the holder can join from one new device", async () => {
    const { org, event, buyer, ticket, laptop, live } = await setup();
    const phone = await signIn(buyer.id);
    const tablet = await signIn(buyer.id);
    await joinEvent(db, { userId: buyer.id, authSessionId: laptop, deviceKey: laptop, ticketId: ticket.id, now: live });
    expect(await endAccessSession(db, org.id, event.id, ticket.id, live)).toBe(true);
    expect(await joinEvent(db, { userId: buyer.id, authSessionId: phone, deviceKey: phone, ticketId: ticket.id, now: live })).toMatchObject({ ok: true });
    expect(await joinEvent(db, { userId: buyer.id, authSessionId: tablet, deviceKey: tablet, ticketId: ticket.id, now: live })).toEqual({ ok: false, reason: "active_elsewhere" });
    expect(await joinEvent(db, { userId: buyer.id, authSessionId: laptop, deviceKey: laptop, ticketId: ticket.id, now: live })).toEqual({ ok: false, reason: "active_elsewhere" });
  });

  it("6c. two devices racing to join end up with exactly one session", async () => {
    const { buyer, ticket, live } = await setup();
    const devices = await Promise.all([signIn(buyer.id), signIn(buyer.id), signIn(buyer.id)]);
    const results = await Promise.all(devices.map((authSessionId) => joinEvent(db, { userId: buyer.id, authSessionId, deviceKey: authSessionId, ticketId: ticket.id, now: live })));
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => !r.ok && r.reason === "active_elsewhere")).toHaveLength(2);
    const open = await db.select().from(eventAccessSessions).where(eq(eventAccessSessions.ticketId, ticket.id));
    expect(open.filter((s) => !s.endedAt)).toHaveLength(1);
  });
});

describe("online access: organizer controls", () => {
  it("ends sessions and revokes/restores access, only for the event's owner", async () => {
    const { org, event, buyer, ticket, laptop, live } = await setup();
    await joinEvent(db, { userId: buyer.id, authSessionId: laptop, deviceKey: laptop, ticketId: ticket.id, now: live, device: "Safari on iOS" });

    const intruder = await makeOrganizer("Intruder");
    await expect(endAccessSession(db, intruder.id, event.id, ticket.id)).rejects.toBeInstanceOf(NotFoundError);
    await expect(setTicketAccess(db, intruder.id, event.id, ticket.id, true)).rejects.toBeInstanceOf(NotFoundError);
    // A ticket from another event can't be revoked through this one.
    const other = await onlineEvent(org);
    const foreign = await buy((await makeUser()).id, other.event.id, other.type.id);
    await expect(setTicketAccess(db, org.id, event.id, foreign.id, true)).rejects.toThrow(/isn't part of this event/);

    const overview = await getAccessOverview(db, org.id, event.id, live);
    expect(overview.stats.activeSessions).toBe(1);
    expect(overview.sessionsByTicket.get(ticket.id)).toMatchObject({ device: "Safari on iOS", live: true });

    expect(await endAccessSession(db, org.id, event.id, ticket.id, live)).toBe(true);
    expect(await getLobbyState(db, { userId: buyer.id, authSessionId: laptop, deviceKey: laptop, ticketId: ticket.id, now: live })).toEqual({ kind: "ready", endedHere: "revoked" });

    expect(await setTicketAccess(db, org.id, event.id, ticket.id, true, live)).toBe(true);
    expect(await joinEvent(db, { userId: buyer.id, authSessionId: laptop, deviceKey: laptop, ticketId: ticket.id, now: live })).toEqual({ ok: false, reason: "void" });
    expect(await setTicketAccess(db, org.id, event.id, ticket.id, false, live)).toBe(true);
    expect(await joinEvent(db, { userId: buyer.id, authSessionId: laptop, deviceKey: laptop, ticketId: ticket.id, now: live })).toMatchObject({ ok: true });

    const after = await getAccessOverview(db, org.id, event.id, live);
    expect(after.stats.endedSessions).toBe(1);
    expect(after.recent.map((r) => r.type)).toEqual(
      expect.arrayContaining(["access_revoked", "access_restored", "session_revoked", "access_denied"]),
    );
    expect(after.recent.every((r) => r.holderName === "Joseph")).toBe(true);
  });

  it("revoking during a join can't leave a session open on a void ticket", async () => {
    const { org, event, buyer, ticket, laptop, live } = await setup();
    await Promise.all([
      joinEvent(db, { userId: buyer.id, authSessionId: laptop, deviceKey: laptop, ticketId: ticket.id, now: live }),
      setTicketAccess(db, org.id, event.id, ticket.id, true, live),
    ]);
    const open = await db.select().from(eventAccessSessions).where(eq(eventAccessSessions.ticketId, ticket.id));
    expect(open.filter((s) => !s.endedAt)).toHaveLength(0);
  });
});
