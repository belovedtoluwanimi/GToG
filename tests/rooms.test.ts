import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { TokenVerifier } from "livekit-server-sdk";
import { db, baseEventInput, makeOrganizer, makeUser, setupCleanDatabase } from "./helpers";
import { addTicketType, createEvent, publishEvent, updateEvent } from "@/lib/services/events";
import { createOrder } from "@/lib/services/orders";
import { joinEvent } from "@/lib/services/access";
import { attendeeGrant, closeRoom, hostGrant, issueAttendeePass, issueHostPass, reopenRoom } from "@/lib/services/rooms";
import { events, sessions, tickets } from "@/lib/db/schema";
import { generateToken, hashToken } from "@/lib/auth/tokens";
import { NotFoundError, UserError } from "@/lib/errors";

setupCleanDatabase();

const KEY = "APItestkey";
const SECRET = "test-secret-that-is-long-enough-for-hs256-signing";
const saved = { ...process.env };
beforeAll(() => {
  process.env.LIVEKIT_URL = "wss://grove-test.livekit.cloud";
  process.env.LIVEKIT_API_KEY = KEY;
  process.env.LIVEKIT_API_SECRET = SECRET;
});
afterAll(() => {
  for (const k of ["LIVEKIT_URL", "LIVEKIT_API_KEY", "LIVEKIT_API_SECRET"]) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
});

async function signIn(userId: string) {
  const id = hashToken(generateToken());
  await db.insert(sessions).values({ id, userId, expiresAt: new Date(Date.now() + 30 * 86_400_000) });
  return id;
}

async function roomEvent(style: "webinar" | "meeting" = "webinar") {
  const org = await makeOrganizer();
  const event = await createEvent(db, org.id, { ...baseEventInput(), format: "online", onlineVenue: "room", roomStyle: style });
  const type = await addTicketType(db, org.id, event.id, { name: "Free", description: "", price: 0, quantity: 50, maxPerOrder: 5, hidden: false });
  await publishEvent(db, org.id, event.id);
  const buyer = await makeUser("Joseph Holder");
  const { order } = await createOrder(db, buyer.id, event.id, [{ ticketTypeId: type.id, quantity: 1 }]);
  const [ticket] = await db.select().from(tickets).where(eq(tickets.orderId, order.id));
  const laptop = await signIn(buyer.id);
  const live = new Date(event.startsAt.getTime() + 5 * 60_000);
  const ctx = { userId: buyer.id, authSessionId: laptop, deviceKey: laptop, ticketId: ticket.id, now: live };
  return { org, event, buyer, ticket, laptop, live, ctx };
}

const verify = (token: string) => new TokenVerifier(KEY, SECRET).verify(token);

describe("Grove rooms: setting up", () => {
  it("a room event needs no joining link to publish, and stores no link", async () => {
    const { event } = await roomEvent();
    const [row] = await db.select().from(events).where(eq(events.id, event.id));
    expect(row).toMatchObject({ onlineVenue: "room", roomStyle: "webinar", onlineUrl: null, status: "published" });
  });

  it("can't be chosen when rooms aren't configured", async () => {
    const org = await makeOrganizer();
    const url = process.env.LIVEKIT_URL;
    delete process.env.LIVEKIT_URL;
    try {
      await expect(createEvent(db, org.id, { ...baseEventInput(), format: "online", onlineVenue: "room" })).rejects.toBeInstanceOf(UserError);
    } finally {
      process.env.LIVEKIT_URL = url;
    }
  });

  it("switching a room event to an external link requires the link again", async () => {
    const { org, event } = await roomEvent();
    await expect(updateEvent(db, org.id, event.id, { ...baseEventInput(), format: "online", onlineVenue: "link" })).rejects.toBeInstanceOf(UserError);
  });

  it("grants: webinar attendees watch and chat, meeting attendees can talk, nobody can rename themselves", () => {
    expect(attendeeGrant("e1", "webinar")).toMatchObject({ room: "event-e1", roomJoin: true, canPublish: false, canSubscribe: true, canPublishData: true, canUpdateOwnMetadata: false });
    expect(attendeeGrant("e1", "meeting")).toMatchObject({ canPublish: true, canUpdateOwnMetadata: false });
    expect(attendeeGrant("e1", "meeting").roomAdmin).toBeUndefined();
    expect(hostGrant("e1")).toMatchObject({ room: "event-e1", roomAdmin: true, canPublish: true, canUpdateOwnMetadata: false });
  });
});

describe("Grove rooms: attendee passes", () => {
  it("joining sends the holder to the room, and only then is a pass issued, named after the ticket", async () => {
    const { ticket, ctx } = await roomEvent("webinar");
    expect(await issueAttendeePass(db, ctx)).toEqual({ ok: false, reason: "not_here" }); // hasn't pressed Join yet

    expect(await joinEvent(db, ctx)).toMatchObject({ ok: true, venue: "room", url: null, checkedIn: true });
    const res = await issueAttendeePass(db, ctx);
    if (!res.ok) throw new Error(res.reason);
    expect(res.pass).toMatchObject({ serverUrl: "wss://grove-test.livekit.cloud", role: "attendee", style: "webinar" });

    const claims = await verify(res.pass.token);
    expect(claims.sub).toBe(`ticket:${ticket.id}`);
    expect(claims.name).toBe("Joseph Holder");
    expect(claims.attributes).toEqual({ role: "attendee" });
    expect(claims.video).toMatchObject({ room: `event-${ticket.eventId}`, roomJoin: true, canPublish: false });
    expect(claims.video?.roomAdmin).toBeFalsy();
    expect(claims.exp! - claims.nbf!).toBeLessThanOrEqual(10 * 60);
  });

  it("only the locked device gets a pass; another device or account gets nothing", async () => {
    const { buyer, ctx } = await roomEvent("meeting");
    await joinEvent(db, ctx);
    const phone = await signIn(buyer.id);
    expect(await issueAttendeePass(db, { ...ctx, authSessionId: phone, deviceKey: phone })).toEqual({ ok: false, reason: "not_here" });

    const mary = await makeUser("Mary");
    const marys = await signIn(mary.id);
    expect(await issueAttendeePass(db, { ...ctx, userId: mary.id, authSessionId: marys, deviceKey: marys })).toEqual({ ok: false, reason: "not_found" });

    const res = await issueAttendeePass(db, ctx);
    expect(res.ok && (await verify(res.pass.token)).video?.canPublish).toBe(true); // meeting style
  });

  it("no passes outside the access window, or while the host has closed the room", async () => {
    const { org, event, ctx } = await roomEvent();
    await joinEvent(db, ctx);
    expect(await issueAttendeePass(db, { ...ctx, now: event.endsAt })).toEqual({ ok: false, reason: "ended" });

    await closeRoom(db, org.id, event.id);
    expect(await issueAttendeePass(db, ctx)).toEqual({ ok: false, reason: "closed" });
    await reopenRoom(db, org.id, event.id);
    expect(await issueAttendeePass(db, ctx)).toMatchObject({ ok: true });
  });

  it("an external-link event never issues room passes", async () => {
    const org = await makeOrganizer();
    const event = await createEvent(db, org.id, { ...baseEventInput(), format: "online", onlineVenue: "link", onlineUrl: "https://meet.example.com/x" });
    const type = await addTicketType(db, org.id, event.id, { name: "Free", description: "", price: 0, quantity: 5, maxPerOrder: 1, hidden: false });
    await publishEvent(db, org.id, event.id);
    const buyer = await makeUser();
    const { order } = await createOrder(db, buyer.id, event.id, [{ ticketTypeId: type.id, quantity: 1 }]);
    const [ticket] = await db.select().from(tickets).where(eq(tickets.orderId, order.id));
    const s = await signIn(buyer.id);
    const ctx = { userId: buyer.id, authSessionId: s, deviceKey: s, ticketId: ticket.id, now: new Date(event.startsAt.getTime() + 60_000) };
    expect(await joinEvent(db, ctx)).toMatchObject({ ok: true, venue: "link", url: "https://meet.example.com/x" });
    expect(await issueAttendeePass(db, ctx)).toEqual({ ok: false, reason: "not_room" });
  });
});

describe("Grove rooms: host passes", () => {
  it("the organizer gets an admin pass before the start, nobody else does, and none after the end", async () => {
    const { org, event } = await roomEvent();
    const early = new Date(event.startsAt.getTime() - 3 * 3600_000);
    const res = await issueHostPass(db, org.id, event.id, early);
    if (!res.ok) throw new Error(res.reason);
    const claims = await verify(res.pass.token);
    expect(claims.sub).toBe(`host:${org.id}`);
    expect(claims.name).toMatch(/\(host\)$/);
    expect(claims.video).toMatchObject({ roomAdmin: true, canPublish: true, room: `event-${event.id}` });

    const other = await makeOrganizer("Someone Else");
    await expect(issueHostPass(db, other.id, event.id, early)).rejects.toBeInstanceOf(NotFoundError);
    expect(await issueHostPass(db, org.id, event.id, event.endsAt)).toEqual({ ok: false, reason: "ended" });
  });
});
