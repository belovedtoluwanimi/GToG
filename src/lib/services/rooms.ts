import "server-only";
import { and, eq } from "drizzle-orm";
import { AccessToken, RoomServiceClient, type VideoGrant } from "livekit-server-sdk";
import type { Database, DbOrTx } from "../db";
import { events, tickets, users } from "../db/schema";
import { roomsEnabled } from "../config";
import { UserError } from "../errors";
import { getOwnedEvent } from "./events";
import { setTicketAccess, touchAccess, type AccessDenial } from "./access";

/**
 * Grove rooms: built-in video for online events, on LiveKit.
 *
 * Nobody ever gets a reusable link. Each visit to the room asks the server for a short-lived pass (a
 * LiveKit token), and the server only issues one to the ticket owner, on the one device the ticket is
 * locked to (see access.ts), inside the access window. The pass names the ticket as the participant
 * identity, and LiveKit allows one connection per identity, so even a copied pass can't add a second
 * viewer: it would replace the first. Display names come from the ticket and attendees can't change them.
 *
 * Organizers get a host pass (room admin) for their own events and can invite attendees to speak,
 * remove them, and end the room for everyone.
 */

/** Passes are only used to connect; LiveKit refreshes them for the rest of the call. */
const PASS_TTL = "10m";

export type RoomStyle = "webinar" | "meeting";
export type RoomRole = "host" | "attendee";

export type RoomPass = {
  serverUrl: string;
  token: string;
  role: RoomRole;
  style: RoomStyle;
  /** ISO time the event ends; the room page disconnects then. */
  endsAt: string;
};

export type RoomPassResult = { ok: true; pass: RoomPass } | { ok: false; reason: AccessDenial | "not_here" | "not_room" | "closed" | "unavailable" };

export const roomName = (eventId: string) => `event-${eventId}`;
export const attendeeIdentity = (ticketId: string) => `ticket:${ticketId}`;
export const hostIdentity = (userId: string) => `host:${userId}`;

/** What an attendee may do. Webinar attendees watch and use chat; meeting attendees can also use camera, mic and screen. */
export function attendeeGrant(eventId: string, style: RoomStyle): VideoGrant {
  return {
    room: roomName(eventId),
    roomJoin: true,
    canSubscribe: true,
    canPublish: style === "meeting",
    canPublishData: true,
    canUpdateOwnMetadata: false,
  };
}

export function hostGrant(eventId: string): VideoGrant {
  return {
    room: roomName(eventId),
    roomJoin: true,
    roomAdmin: true,
    canSubscribe: true,
    canPublish: true,
    canPublishData: true,
    canUpdateOwnMetadata: false,
  };
}

function config() {
  const { LIVEKIT_URL: url, LIVEKIT_API_KEY: key, LIVEKIT_API_SECRET: secret } = process.env;
  if (!url || !key || !secret) return null;
  return { url, key, secret };
}

function roomService() {
  const c = config();
  return c ? new RoomServiceClient(c.url, c.key, c.secret) : null;
}

async function mint(identity: string, name: string, role: RoomRole, grant: VideoGrant) {
  const c = config()!;
  const at = new AccessToken(c.key, c.secret, { identity, name, ttl: PASS_TTL, attributes: { role } });
  at.addGrant(grant);
  return { serverUrl: c.url, token: await at.toJwt() };
}

/** An attendee's pass. Same checks as joining, plus: this device must already hold the ticket. */
export async function issueAttendeePass(
  db: DbOrTx,
  ctx: { userId: string; authSessionId: string | null; deviceKey: string | null; ticketId: string; now?: Date },
): Promise<RoomPassResult> {
  if (!roomsEnabled()) return { ok: false, reason: "unavailable" };
  const now = ctx.now ?? new Date();
  const state = await touchAccess(db, { ...ctx, now });
  if (state.kind === "denied") return { ok: false, reason: state.reason };
  if (state.kind !== "active_here") return { ok: false, reason: "not_here" };

  const [row] = await db
    .select({
      holderName: tickets.holderName,
      eventId: events.id,
      venue: events.onlineVenue,
      style: events.roomStyle,
      endsAt: events.endsAt,
      closedAt: events.roomClosedAt,
    })
    .from(tickets)
    .innerJoin(events, eq(events.id, tickets.eventId))
    .where(eq(tickets.id, ctx.ticketId))
    .limit(1);
  if (!row || row.venue !== "room") return { ok: false, reason: "not_room" };
  if (row.closedAt) return { ok: false, reason: "closed" };

  const { serverUrl, token } = await mint(attendeeIdentity(ctx.ticketId), row.holderName, "attendee", attendeeGrant(row.eventId, row.style));
  return { ok: true, pass: { serverUrl, token, role: "attendee", style: row.style, endsAt: row.endsAt.toISOString() } };
}

/** The organizer's host pass, any time before the event ends (so they can set up early), even while the room is closed. */
export async function issueHostPass(db: DbOrTx, organizerId: string, eventId: string, now = new Date()): Promise<RoomPassResult> {
  if (!roomsEnabled()) return { ok: false, reason: "unavailable" };
  const event = await getOwnedEvent(db, organizerId, eventId);
  if (event.format !== "online" || event.onlineVenue !== "room") return { ok: false, reason: "not_room" };
  if (now.getTime() >= event.endsAt.getTime()) return { ok: false, reason: "ended" };
  const [organizer] = await db.select({ name: users.name, organizerName: users.organizerName }).from(users).where(eq(users.id, organizerId)).limit(1);
  const name = `${organizer?.organizerName || organizer?.name || "Organizer"} (host)`;
  const { serverUrl, token } = await mint(hostIdentity(organizerId), name, "host", hostGrant(event.id));
  return { ok: true, pass: { serverUrl, token, role: "host", style: event.roomStyle, endsAt: event.endsAt.toISOString() } };
}

/** Checks the organizer owns a room event and that the ticket belongs to it. */
async function ownedRoomTicket(db: DbOrTx, organizerId: string, eventId: string, ticketId: string) {
  const event = await getOwnedEvent(db, organizerId, eventId);
  if (event.format !== "online" || event.onlineVenue !== "room") throw new UserError("This event doesn't use a Grove room.");
  const [ticket] = await db
    .select({ id: tickets.id })
    .from(tickets)
    .where(and(eq(tickets.id, ticketId), eq(tickets.eventId, event.id)))
    .limit(1);
  if (!ticket) throw new UserError("That person isn't an attendee of this event.");
  return event;
}

/** Host action: let an attendee use camera, mic and screen share (or take it away). Lasts until they leave the room. */
export async function setSpeaker(db: DbOrTx, organizerId: string, eventId: string, ticketId: string, speaking: boolean) {
  await ownedRoomTicket(db, organizerId, eventId, ticketId);
  const svc = roomService();
  if (!svc) throw new UserError("Grove rooms aren't configured.");
  try {
    await svc.updateParticipant(roomName(eventId), attendeeIdentity(ticketId), {
      permission: { canSubscribe: true, canPublishData: true, canPublish: speaking, canUpdateMetadata: false },
    });
  } catch {
    throw new UserError("They're no longer in the room.");
  }
}

/** Host action: remove an attendee from the call. With `revoke`, their ticket is also voided so they can't come back. */
export async function removeFromRoom(db: Database, organizerId: string, eventId: string, ticketId: string, revoke: boolean) {
  await ownedRoomTicket(db, organizerId, eventId, ticketId);
  if (revoke) await setTicketAccess(db, organizerId, eventId, ticketId, true);
  await kickTicket(eventId, ticketId);
}

/** Disconnects a ticket from the room if it's there. Best-effort: used after device resets and revocations too. */
export async function kickTicket(eventId: string, ticketId: string) {
  const svc = roomService();
  if (!svc) return;
  try {
    await svc.removeParticipant(roomName(eventId), attendeeIdentity(ticketId));
  } catch {
    // Not in the room right now: nothing to do.
  }
}

/** Host action: disconnect everyone and keep attendees out until the room is reopened. */
export async function closeRoom(db: DbOrTx, organizerId: string, eventId: string, now = new Date()) {
  const event = await getOwnedEvent(db, organizerId, eventId);
  if (event.format !== "online" || event.onlineVenue !== "room") throw new UserError("This event doesn't use a Grove room.");
  await db.update(events).set({ roomClosedAt: now }).where(eq(events.id, event.id));
  const svc = roomService();
  if (svc) {
    try {
      await svc.deleteRoom(roomName(event.id));
    } catch {
      // Nobody connected: the room doesn't exist on LiveKit yet.
    }
  }
}

export async function reopenRoom(db: DbOrTx, organizerId: string, eventId: string) {
  const event = await getOwnedEvent(db, organizerId, eventId);
  if (event.format !== "online" || event.onlineVenue !== "room") throw new UserError("This event doesn't use a Grove room.");
  await db.update(events).set({ roomClosedAt: null }).where(eq(events.id, event.id));
}
