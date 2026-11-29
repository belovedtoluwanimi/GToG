import "server-only";
import { and, desc, eq, gt, inArray, isNull, sql } from "drizzle-orm";
import type { Database, DbOrTx } from "../db";
import { accessLogs, eventAccessSessions, events, orders, sessions, tickets, type Event } from "../db/schema";
import { UserError } from "../errors";
import { getOwnedEvent } from "./events";

/**
 * Online event access.
 *
 * A ticket is the permanent entitlement; it is never a credential on its own. To reach an online event,
 * the request must come from the ticket owner's signed-in session (lib/auth/session.ts), the ticket and
 * its order must be valid, and the event must be inside its access window. Then the holder gets an
 * access session bound to that sign-in session (one device), and only then does the server release the
 * joining link, in a no-store redirect.
 *
 * One open access session per ticket (enforced by a partial unique index). The same device can always
 * rejoin (refresh, reconnect, browser restart: the sign-in cookie persists). A different device is asked
 * to confirm before it takes over a session that is still in use; one idle for SESSION_IDLE_MS, signed out
 * or expired is replaced without asking. IP addresses play no part.
 */

/** The lobby opens, and joining is allowed, this long before the start. Joining also records attendance. */
export const ACCESS_OPENS_BEFORE_MS = 60 * 60_000;
/** A session not seen for this long no longer blocks another device. The lobby pings every minute. */
export const SESSION_IDLE_MS = 15 * 60_000;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type AccessDenial = "not_found" | "not_online" | "unpaid" | "void" | "ended" | "not_open" | "no_link" | "signed_out";

export type LobbyState =
  | { kind: "denied"; reason: AccessDenial }
  | { kind: "ready"; endedHere: string | null }
  | { kind: "active_here"; since: Date }
  | { kind: "active_elsewhere"; device: string | null; lastSeen: Date; endedHere: string | null };

export type JoinResult =
  | { ok: true; url: string; checkedIn: boolean; resumed: boolean }
  | { ok: false; reason: AccessDenial | "active_elsewhere" };

type Ctx = { userId: string; authSessionId: string | null; ticketId: string; now?: Date };
type AccessSession = typeof eventAccessSessions.$inferSelect;

export function accessOpensAt(event: Pick<Event, "startsAt">): Date {
  return new Date(event.startsAt.getTime() - ACCESS_OPENS_BEFORE_MS);
}

/** Stable string for a lobby state, compared by the client to know when to re-render. */
export function lobbyKey(state: LobbyState): string {
  return state.kind === "denied" ? `denied:${state.reason}` : state.kind;
}

async function loadTicket(db: DbOrTx, ticketId: string) {
  if (!UUID.test(ticketId)) return null;
  const [row] = await db
    .select({
      ticket: tickets,
      event: { id: events.id, format: events.format, startsAt: events.startsAt, endsAt: events.endsAt, onlineUrl: events.onlineUrl },
      orderStatus: orders.status,
    })
    .from(tickets)
    .innerJoin(events, eq(events.id, tickets.eventId))
    .innerJoin(orders, eq(orders.id, tickets.orderId))
    .where(eq(tickets.id, ticketId))
    .limit(1);
  return row ?? null;
}
type LoadedTicket = NonNullable<Awaited<ReturnType<typeof loadTicket>>>;

/** Every rule a ticket must pass, in the order a holder should hear about them. Server clock only. */
function denialFor(row: LoadedTicket | null, userId: string, now: Date): AccessDenial | null {
  // A ticket that isn't yours is indistinguishable from one that doesn't exist.
  if (!row || row.ticket.ownerId !== userId) return "not_found";
  if (row.event.format !== "online") return "not_online";
  if (row.orderStatus !== "paid") return "unpaid";
  if (row.ticket.status !== "valid") return "void";
  if (now.getTime() >= row.event.endsAt.getTime()) return "ended";
  if (now.getTime() < accessOpensAt(row.event).getTime()) return "not_open";
  if (!row.event.onlineUrl) return "no_link";
  return null;
}

async function isSignedIn(db: DbOrTx, userId: string, authSessionId: string | null, now: Date) {
  if (!authSessionId) return false;
  const [row] = await db
    .select({ id: sessions.id })
    .from(sessions)
    .where(and(eq(sessions.id, authSessionId), eq(sessions.userId, userId), gt(sessions.expiresAt, now)))
    .limit(1);
  return Boolean(row);
}

async function openSession(db: DbOrTx, ticketId: string) {
  const [row] = await db
    .select()
    .from(eventAccessSessions)
    .where(and(eq(eventAccessSessions.ticketId, ticketId), isNull(eventAccessSessions.endedAt)))
    .limit(1);
  return row ?? null;
}

/** Still holding the ticket: signed in, before the event's end and seen recently. */
function isLive(s: AccessSession, now: Date) {
  return (
    s.authSessionId !== null &&
    s.expiresAt.getTime() > now.getTime() &&
    s.lastActivityAt.getTime() > now.getTime() - SESSION_IDLE_MS
  );
}

function isMine(s: AccessSession, authSessionId: string | null, now: Date) {
  return authSessionId !== null && s.authSessionId === authSessionId && s.expiresAt.getTime() > now.getTime();
}

/** Why this device's most recent session for the ticket ended, if it did (e.g. "replaced", "revoked"). */
async function lastEndedHere(db: DbOrTx, ticketId: string, authSessionId: string | null) {
  if (!authSessionId) return null;
  const [row] = await db
    .select({ endReason: eventAccessSessions.endReason })
    .from(eventAccessSessions)
    .where(and(eq(eventAccessSessions.ticketId, ticketId), eq(eventAccessSessions.authSessionId, authSessionId)))
    .orderBy(desc(eventAccessSessions.createdAt))
    .limit(1);
  return row?.endReason ?? null;
}

async function log(
  db: DbOrTx,
  entry: { eventId: string; ticketId?: string | null; userId?: string | null; type: (typeof accessLogs.$inferInsert)["type"]; detail?: string | null },
  now: Date,
) {
  await db.insert(accessLogs).values({ ...entry, createdAt: now });
}

async function endSession(db: DbOrTx, id: string, reason: string, now: Date) {
  const res = await db
    .update(eventAccessSessions)
    .set({ endedAt: now, endReason: reason })
    .where(and(eq(eventAccessSessions.id, id), isNull(eventAccessSessions.endedAt)))
    .returning({ id: eventAccessSessions.id });
  return res.length > 0;
}

// ---------------------------------------------------------------------------
// Attendee
// ---------------------------------------------------------------------------

/** What the holder's lobby should show right now. Read-only. */
export async function getLobbyState(db: DbOrTx, ctx: Ctx): Promise<LobbyState> {
  const now = ctx.now ?? new Date();
  const row = await loadTicket(db, ctx.ticketId);
  const denial = denialFor(row, ctx.userId, now);
  if (denial) return { kind: "denied", reason: denial };
  const open = await openSession(db, ctx.ticketId);
  if (open && isMine(open, ctx.authSessionId, now)) return { kind: "active_here", since: open.createdAt };
  const endedHere = await lastEndedHere(db, ctx.ticketId, ctx.authSessionId);
  if (open && isLive(open, now)) return { kind: "active_elsewhere", device: open.device, lastSeen: open.lastActivityAt, endedHere };
  return { kind: "ready", endedHere };
}

/** The lobby's heartbeat: keeps this device's session fresh and reports the current state. */
export async function touchAccess(db: DbOrTx, ctx: Ctx): Promise<LobbyState> {
  const now = ctx.now ?? new Date();
  if (ctx.authSessionId && UUID.test(ctx.ticketId)) {
    await db
      .update(eventAccessSessions)
      .set({ lastActivityAt: now })
      .where(
        and(
          eq(eventAccessSessions.ticketId, ctx.ticketId),
          eq(eventAccessSessions.userId, ctx.userId),
          eq(eventAccessSessions.authSessionId, ctx.authSessionId),
          isNull(eventAccessSessions.endedAt),
          gt(eventAccessSessions.expiresAt, now),
        ),
      );
  }
  return getLobbyState(db, { ...ctx, now });
}

/**
 * The only way to the joining link. Re-validates everything inside a transaction that locks the
 * ticket, so two devices racing can't both end up holding it.
 */
export async function joinEvent(
  db: Database,
  ctx: Ctx & { takeover?: boolean; device?: string | null },
): Promise<JoinResult> {
  const now = ctx.now ?? new Date();
  return db.transaction(async (tx) => {
    const row = await loadTicket(tx, ctx.ticketId);
    const denial = denialFor(row, ctx.userId, now);
    if (denial) {
      // Someone else's ticket: log it against that ticket for the organizer, answer as if it didn't exist.
      if (row) {
        const detail = row.ticket.ownerId !== ctx.userId ? "not_owner" : denial;
        await log(tx, { eventId: row.event.id, ticketId: row.ticket.id, userId: ctx.userId, type: "access_denied", detail }, now);
      }
      return { ok: false, reason: denial };
    }
    const { ticket, event } = row!;
    const base = { eventId: event.id, ticketId: ticket.id, userId: ctx.userId };

    if (!(await isSignedIn(tx, ctx.userId, ctx.authSessionId, now))) {
      await log(tx, { ...base, type: "access_denied", detail: "signed_out" }, now);
      return { ok: false, reason: "signed_out" };
    }

    // Serialise joins (and revocations) per ticket, then re-read what may have changed while we waited.
    const [locked] = await tx.select({ status: tickets.status }).from(tickets).where(eq(tickets.id, ticket.id)).for("update");
    if (locked?.status !== "valid") {
      await log(tx, { ...base, type: "access_denied", detail: "void" }, now);
      return { ok: false, reason: "void" };
    }
    const open = await openSession(tx, ticket.id);
    let resumed = false;
    if (open && isMine(open, ctx.authSessionId, now)) {
      await tx.update(eventAccessSessions).set({ lastActivityAt: now }).where(eq(eventAccessSessions.id, open.id));
      resumed = true;
    } else {
      if (open && isLive(open, now)) {
        if (!ctx.takeover) {
          await log(tx, { ...base, type: "multiple_session_detected", detail: "blocked" }, now);
          return { ok: false, reason: "active_elsewhere" };
        }
        await endSession(tx, open.id, "replaced", now);
        await log(tx, { ...base, type: "multiple_session_detected", detail: "continued_on_new_device" }, now);
        await log(tx, { ...base, type: "session_revoked", detail: "replaced" }, now);
      } else if (open) {
        const reason = open.authSessionId === null ? "signed_out" : "expired";
        await endSession(tx, open.id, reason, now);
        await log(tx, { ...base, type: "session_expired", detail: reason }, now);
      }
      await tx.insert(eventAccessSessions).values({
        ticketId: ticket.id,
        eventId: event.id,
        userId: ctx.userId,
        authSessionId: ctx.authSessionId,
        device: ctx.device ?? null,
        createdAt: now,
        lastActivityAt: now,
        expiresAt: event.endsAt,
      });
      await log(tx, { ...base, type: "session_created" }, now);
    }

    // Joining is only possible inside the access window, so every join counts as attendance. Keep the first.
    let checkedIn = false;
    if (!ticket.checkedInAt) {
      const res = await tx
        .update(tickets)
        .set({ checkedInAt: now, checkedInBy: ctx.userId })
        .where(and(eq(tickets.id, ticket.id), isNull(tickets.checkedInAt), eq(tickets.status, "valid")))
        .returning({ id: tickets.id });
      checkedIn = res.length > 0;
    }
    await log(tx, { ...base, type: "access_granted", detail: resumed ? "resumed" : null }, now);
    return { ok: true, url: event.onlineUrl!, checkedIn, resumed };
  });
}

// ---------------------------------------------------------------------------
// Organizer
// ---------------------------------------------------------------------------

async function ownedOnlineTicket(db: DbOrTx, organizerId: string, eventId: string, ticketId: string) {
  const event = await getOwnedEvent(db, organizerId, eventId); // throws NotFound for non-owners
  if (event.format !== "online") throw new UserError("Access controls are only for online events.");
  if (!UUID.test(ticketId)) throw new UserError("That ticket isn't part of this event.");
  const [ticket] = await db
    .select({ id: tickets.id, status: tickets.status })
    .from(tickets)
    .where(and(eq(tickets.id, ticketId), eq(tickets.eventId, event.id)))
    .limit(1);
  if (!ticket) throw new UserError("That ticket isn't part of this event.");
  return { event, ticket };
}

/** Signs a holder's device out of the event. They can join again (e.g. after a device mix-up). */
export async function endAccessSession(db: DbOrTx, organizerId: string, eventId: string, ticketId: string, now = new Date()) {
  const { ticket } = await ownedOnlineTicket(db, organizerId, eventId, ticketId);
  const open = await openSession(db, ticket.id);
  if (!open || !(await endSession(db, open.id, "revoked", now))) return false;
  await log(db, { eventId, ticketId: ticket.id, userId: organizerId, type: "session_revoked", detail: "by_organizer" }, now);
  return true;
}

/** Revoking voids the ticket (no more joining, no more door entry) and ends its session; restoring undoes that. */
export async function setTicketAccess(db: Database, organizerId: string, eventId: string, ticketId: string, revoke: boolean, now = new Date()) {
  return db.transaction(async (tx) => {
    const { ticket } = await ownedOnlineTicket(tx, organizerId, eventId, ticketId);
    const status = revoke ? "void" : "valid";
    if (ticket.status === status) return false;
    await tx.update(tickets).set({ status }).where(eq(tickets.id, ticket.id));
    if (revoke) {
      const open = await openSession(tx, ticket.id);
      if (open) await endSession(tx, open.id, "ticket_void", now);
    }
    await log(tx, { eventId, ticketId: ticket.id, userId: organizerId, type: revoke ? "access_revoked" : "access_restored", detail: "by_organizer" }, now);
    return true;
  });
}

export type AccessActivity = Awaited<ReturnType<typeof getAccessOverview>>["recent"][number];

/** Sessions, attendance and recent security activity for an online event (organizer only). */
export async function getAccessOverview(db: DbOrTx, organizerId: string, eventId: string, now = new Date()) {
  const event = await getOwnedEvent(db, organizerId, eventId);
  const idleCutoff = new Date(now.getTime() - SESSION_IDLE_MS);

  const open = await db
    .select({
      ticketId: eventAccessSessions.ticketId,
      device: eventAccessSessions.device,
      createdAt: eventAccessSessions.createdAt,
      lastActivityAt: eventAccessSessions.lastActivityAt,
      authSessionId: eventAccessSessions.authSessionId,
      expiresAt: eventAccessSessions.expiresAt,
    })
    .from(eventAccessSessions)
    .where(and(eq(eventAccessSessions.eventId, event.id), isNull(eventAccessSessions.endedAt)));
  const sessionsByTicket = new Map(
    open.map((s) => [
      s.ticketId,
      {
        device: s.device,
        since: s.createdAt,
        lastSeen: s.lastActivityAt,
        live: s.authSessionId !== null && s.expiresAt > now && s.lastActivityAt > idleCutoff,
      },
    ]),
  );

  const lastJoins = await db
    .select({ ticketId: accessLogs.ticketId, at: sql<Date>`max(${accessLogs.createdAt})`.mapWith((v) => new Date(v)) })
    .from(accessLogs)
    .where(and(eq(accessLogs.eventId, event.id), eq(accessLogs.type, "access_granted")))
    .groupBy(accessLogs.ticketId);
  const lastJoinedByTicket = new Map(lastJoins.map((r) => [r.ticketId!, r.at]));

  const [counts] = await db
    .select({
      endedSessions: sql<number>`(select count(*) from ${eventAccessSessions} where ${eventAccessSessions.eventId} = ${event.id} and ${eventAccessSessions.endReason} in ('revoked', 'replaced', 'ticket_void'))::int`,
      multipleDevice: sql<number>`(select count(*) from ${accessLogs} where ${accessLogs.eventId} = ${event.id} and ${accessLogs.type} = 'multiple_session_detected')::int`,
      denied: sql<number>`(select count(*) from ${accessLogs} where ${accessLogs.eventId} = ${event.id} and ${accessLogs.type} = 'access_denied')::int`,
    })
    .from(sql`(select 1) as one`);

  const recent = await db
    .select({ id: accessLogs.id, type: accessLogs.type, detail: accessLogs.detail, createdAt: accessLogs.createdAt, ticketId: accessLogs.ticketId, holderName: tickets.holderName })
    .from(accessLogs)
    .leftJoin(tickets, eq(tickets.id, accessLogs.ticketId))
    .where(and(eq(accessLogs.eventId, event.id), inArray(accessLogs.type, ["access_denied", "session_created", "session_revoked", "multiple_session_detected", "access_revoked", "access_restored"])))
    .orderBy(desc(accessLogs.createdAt))
    .limit(25);

  return {
    event,
    sessionsByTicket,
    lastJoinedByTicket,
    stats: { activeSessions: [...sessionsByTicket.values()].filter((s) => s.live).length, ...counts },
    recent,
  };
}
