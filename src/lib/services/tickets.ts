import "server-only";
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import QRCode from "qrcode";
import type { DbOrTx } from "../db";
import { events, orders, ticketTypes, tickets, users } from "../db/schema";
import { normalizeTicketCode } from "../auth/tokens";
import { getOwnedEvent } from "./events";

export async function listUserTickets(db: DbOrTx, userId: string) {
  const rows = await db
    .select({
      id: tickets.id,
      code: tickets.code,
      status: tickets.status,
      checkedInAt: tickets.checkedInAt,
      holderName: tickets.holderName,
      typeName: ticketTypes.name,
      orderId: tickets.orderId,
      event: {
        id: events.id,
        slug: events.slug,
        title: events.title,
        category: events.category,
        startsAt: events.startsAt,
        endsAt: events.endsAt,
        timezone: events.timezone,
        format: events.format,
        venueName: events.venueName,
        city: events.city,
        coverImageId: events.coverImageId,
      },
    })
    .from(tickets)
    .innerJoin(events, eq(events.id, tickets.eventId))
    .innerJoin(ticketTypes, eq(ticketTypes.id, tickets.ticketTypeId))
    .where(eq(tickets.ownerId, userId))
    .orderBy(asc(events.startsAt), asc(tickets.createdAt));

  type Row = (typeof rows)[number];
  const groups = new Map<string, { event: Row["event"]; tickets: Omit<Row, "event">[] }>();
  for (const { event, ...t } of rows) {
    const g = groups.get(event.id) ?? { event, tickets: [] };
    g.tickets.push(t);
    groups.set(event.id, g);
  }
  const now = Date.now();
  const all = [...groups.values()];
  return {
    upcoming: all.filter((g) => g.event.endsAt.getTime() > now),
    past: all.filter((g) => g.event.endsAt.getTime() <= now).reverse(),
  };
}

/** A ticket visible only to its owner. */
export async function getUserTicket(db: DbOrTx, userId: string, ticketId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(ticketId)) return null;
  const [row] = await db
    .select({
      ticket: tickets,
      typeName: ticketTypes.name,
      typeDescription: ticketTypes.description,
      event: events,
      organizerName: users.organizerName,
      orderReference: orders.reference,
    })
    .from(tickets)
    .innerJoin(events, eq(events.id, tickets.eventId))
    .innerJoin(ticketTypes, eq(ticketTypes.id, tickets.ticketTypeId))
    .innerJoin(orders, eq(orders.id, tickets.orderId))
    .innerJoin(users, eq(users.id, events.organizerId))
    .where(and(eq(tickets.id, ticketId), eq(tickets.ownerId, userId)))
    .limit(1);
  if (!row) return null;
  const siblings = await db
    .select({ id: tickets.id })
    .from(tickets)
    .where(and(eq(tickets.orderId, row.ticket.orderId), eq(tickets.ownerId, userId)))
    .orderBy(asc(tickets.createdAt));
  return { ...row, siblings: siblings.map((s) => s.id) };
}

export async function ticketQrSvg(code: string): Promise<string> {
  return QRCode.toString(code, { type: "svg", errorCorrectionLevel: "M", margin: 0, color: { dark: "#0E1311", light: "#00000000" } });
}

// ---------------------------------------------------------------------------
// Check-in
// ---------------------------------------------------------------------------

export type CheckInResult =
  | { ok: true; holderName: string; ticketType: string; code: string; checkedInAt: string }
  | {
      ok: false;
      reason: "invalid" | "wrong_event" | "already_used" | "void" | "event_ended" | "malformed";
      message: string;
      holderName?: string;
      ticketType?: string;
      checkedInAt?: string;
    };

const ENDED_GRACE_MS = 6 * 3600_000;

/**
 * Validates and consumes a ticket for an event owned by `scannerId`.
 * The UPDATE ... WHERE checked_in_at IS NULL makes double-entry impossible even under concurrent scans.
 */
export async function checkInTicket(db: DbOrTx, scannerId: string, eventId: string, rawCode: string): Promise<CheckInResult> {
  const event = await getOwnedEvent(db, scannerId, eventId); // throws NotFound for non-owners
  const code = normalizeTicketCode(rawCode);
  if (!/^[0-9A-HJKMNP-TV-Z]{12}$/.test(code)) {
    return { ok: false, reason: "malformed", message: "This isn't a Grove Ticket code." };
  }
  const [row] = await db
    .select({ ticket: tickets, typeName: ticketTypes.name })
    .from(tickets)
    .innerJoin(ticketTypes, eq(ticketTypes.id, tickets.ticketTypeId))
    .where(eq(tickets.code, code))
    .limit(1);
  if (!row) return { ok: false, reason: "invalid", message: "No ticket matches this code." };
  if (row.ticket.eventId !== event.id) {
    return { ok: false, reason: "wrong_event", message: "This ticket is for a different event." };
  }
  const base = { holderName: row.ticket.holderName, ticketType: row.typeName };
  if (row.ticket.status === "void") return { ok: false, reason: "void", message: "This ticket has been voided.", ...base };
  if (Date.now() > event.endsAt.getTime() + ENDED_GRACE_MS) {
    return { ok: false, reason: "event_ended", message: "This event has ended, so its tickets have expired.", ...base };
  }
  const [updated] = await db
    .update(tickets)
    .set({ checkedInAt: new Date(), checkedInBy: scannerId })
    .where(and(eq(tickets.id, row.ticket.id), isNull(tickets.checkedInAt), eq(tickets.status, "valid")))
    .returning({ checkedInAt: tickets.checkedInAt });
  if (!updated) {
    const [fresh] = await db.select({ checkedInAt: tickets.checkedInAt }).from(tickets).where(eq(tickets.id, row.ticket.id));
    return {
      ok: false,
      reason: "already_used",
      message: "This ticket has already been checked in.",
      ...base,
      checkedInAt: fresh?.checkedInAt?.toISOString(),
    };
  }
  return { ok: true, ...base, code, checkedInAt: updated.checkedInAt!.toISOString() };
}

/** Reverses a mistaken check-in (organizer only). */
export async function undoCheckIn(db: DbOrTx, scannerId: string, eventId: string, rawCode: string) {
  await getOwnedEvent(db, scannerId, eventId);
  const code = normalizeTicketCode(rawCode);
  const res = await db
    .update(tickets)
    .set({ checkedInAt: null, checkedInBy: null })
    .where(and(eq(tickets.code, code), eq(tickets.eventId, eventId)))
    .returning({ id: tickets.id });
  return res.length > 0;
}

export async function checkInCounts(db: DbOrTx, eventId: string) {
  const [row] = await db
    .select({
      total: sql<number>`count(*)::int`,
      checkedIn: sql<number>`count(${tickets.checkedInAt})::int`,
    })
    .from(tickets)
    .where(and(eq(tickets.eventId, eventId), eq(tickets.status, "valid")));
  return row;
}

// ---------------------------------------------------------------------------
// Online events
// ---------------------------------------------------------------------------

/** Joining counts as check-in from this long before the start. */
export const ONLINE_CHECKIN_OPENS_MS = 60 * 60_000;

export type JoinResult =
  | { ok: true; url: string; checkedIn: boolean }
  | { ok: false; reason: "not_found" | "not_online" | "void" | "ended" | "no_link" };

/**
 * Sends a ticket holder to an online event's joining link and records their
 * attendance. Joining from an hour before the start counts as check-in; the
 * first join is kept, so rejoining doesn't move the time.
 */
export async function joinOnlineEvent(db: DbOrTx, userId: string, ticketId: string, now = new Date()): Promise<JoinResult> {
  const data = await getUserTicket(db, userId, ticketId);
  if (!data) return { ok: false, reason: "not_found" };
  const { ticket, event } = data;
  if (event.format !== "online") return { ok: false, reason: "not_online" };
  if (ticket.status === "void") return { ok: false, reason: "void" };
  if (now.getTime() > event.endsAt.getTime()) return { ok: false, reason: "ended" };
  if (!event.onlineUrl) return { ok: false, reason: "no_link" };
  let checkedIn = false;
  if (!ticket.checkedInAt && now.getTime() >= event.startsAt.getTime() - ONLINE_CHECKIN_OPENS_MS) {
    const res = await db
      .update(tickets)
      .set({ checkedInAt: now, checkedInBy: userId })
      .where(and(eq(tickets.id, ticket.id), isNull(tickets.checkedInAt), eq(tickets.status, "valid")))
      .returning({ id: tickets.id });
    checkedIn = res.length > 0;
  }
  return { ok: true, url: event.onlineUrl, checkedIn };
}
