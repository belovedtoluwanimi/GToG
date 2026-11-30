import "server-only";
import { and, asc, desc, eq, gt, ilike, inArray, isNotNull, lte, or, sql, type SQL } from "drizzle-orm";
import type { Database, DbOrTx } from "../db";
import { events, images, orderItems, orders, ticketTypes, tickets, users, type Event } from "../db/schema";
import { zonedLocalToUtc } from "../dates";
import { NotFoundError, UserError } from "../errors";
import { uniqueSlug } from "../slug";
import { toMinor } from "../money";
import { eventInputSchema, fieldErrors, ticketTypeInputSchema } from "../validation";
import { paymentsEnabled, roomsEnabled } from "../config";
import { getPayoutAccount } from "./users";

// ---------------------------------------------------------------------------
// Public discovery
// ---------------------------------------------------------------------------

export type DiscoveryFilters = {
  q?: string;
  category?: string;
  when?: "today" | "week" | "month" | "any";
  price?: "free" | "paid" | "any";
  format?: "in_person" | "online" | "any";
  sort?: "soonest" | "newest" | "price";
  limit?: number;
  offset?: number;
};

function ticketSummary(db: DbOrTx) {
  return db
    .select({
      eventId: ticketTypes.eventId,
      minPrice: sql<number>`min(${ticketTypes.price})::int`.as("min_price"),
      maxPrice: sql<number>`max(${ticketTypes.price})::int`.as("max_price"),
      remaining: sql<number>`sum(${ticketTypes.quantity} - ${ticketTypes.allocated})::int`.as("remaining"),
      typeCount: sql<number>`count(*)::int`.as("type_count"),
    })
    .from(ticketTypes)
    .where(eq(ticketTypes.hidden, false))
    .groupBy(ticketTypes.eventId)
    .as("tt");
}

export type EventCardData = Awaited<ReturnType<typeof listPublicEvents>>["events"][number];

export async function listPublicEvents(db: DbOrTx, filters: DiscoveryFilters = {}) {
  const tt = ticketSummary(db);
  const now = new Date();
  const conds: SQL[] = [eq(events.status, "published"), gt(events.endsAt, now)];

  const q = filters.q?.trim().slice(0, 100);
  if (q) {
    const pattern = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    conds.push(
      or(
        ilike(events.title, pattern),
        ilike(events.summary, pattern),
        ilike(events.venueName, pattern),
        ilike(events.city, pattern),
        ilike(events.category, pattern),
        ilike(users.organizerName, pattern),
      )!,
    );
  }
  if (filters.category) conds.push(eq(events.category, filters.category));
  if (filters.format && filters.format !== "any") conds.push(eq(events.format, filters.format));
  if (filters.when && filters.when !== "any") {
    const days = filters.when === "today" ? 1 : filters.when === "week" ? 7 : 31;
    conds.push(lte(events.startsAt, new Date(now.getTime() + days * 86_400_000)));
  }
  if (filters.price === "free") conds.push(sql`${tt.maxPrice} = 0`);
  if (filters.price === "paid") conds.push(sql`${tt.maxPrice} > 0`);

  const order =
    filters.sort === "newest"
      ? [desc(events.publishedAt)]
      : filters.sort === "price"
        ? [sql`${tt.minPrice} asc nulls last`, asc(events.startsAt)]
        : [asc(events.startsAt)];

  const limit = Math.min(filters.limit ?? 24, 60);
  const rows = await db
    .select({
      id: events.id,
      slug: events.slug,
      title: events.title,
      summary: events.summary,
      category: events.category,
      format: events.format,
      venueName: events.venueName,
      city: events.city,
      startsAt: events.startsAt,
      endsAt: events.endsAt,
      timezone: events.timezone,
      currency: events.currency,
      coverImageId: events.coverImageId,
      organizerName: users.organizerName,
      minPrice: tt.minPrice,
      maxPrice: tt.maxPrice,
      remaining: tt.remaining,
      typeCount: tt.typeCount,
      total: sql<number>`count(*) over ()::int`,
    })
    .from(events)
    .innerJoin(users, eq(users.id, events.organizerId))
    .leftJoin(tt, eq(tt.eventId, events.id))
    .where(and(...conds))
    .orderBy(...order)
    .limit(limit)
    .offset(filters.offset ?? 0);

  return { events: rows, total: rows[0]?.total ?? 0 };
}

export async function listPublicCategories(db: DbOrTx) {
  const rows = await db
    .selectDistinct({ category: events.category })
    .from(events)
    .where(and(eq(events.status, "published"), gt(events.endsAt, new Date())))
    .orderBy(asc(events.category));
  return rows.map((r) => r.category);
}

/** A published event, or a draft when viewed by its organizer. */
export async function getEventBySlug(db: DbOrTx, slug: string, viewerId?: string | null) {
  const [row] = await db
    .select({ event: events, organizerName: users.organizerName })
    .from(events)
    .innerJoin(users, eq(users.id, events.organizerId))
    .where(eq(events.slug, slug))
    .limit(1);
  if (!row) return null;
  const isOwner = viewerId === row.event.organizerId;
  if (row.event.status !== "published" && !isOwner) return null;
  const types = await db
    .select()
    .from(ticketTypes)
    .where(and(eq(ticketTypes.eventId, row.event.id), isOwner ? undefined : eq(ticketTypes.hidden, false)))
    .orderBy(asc(ticketTypes.sortOrder), asc(ticketTypes.createdAt));
  return { event: row.event, organizerName: row.organizerName ?? "Organizer", ticketTypes: types, isOwner };
}

export async function listPublishedSlugs(db: DbOrTx) {
  return db
    .select({ slug: events.slug, updatedAt: events.updatedAt })
    .from(events)
    .where(and(eq(events.status, "published"), gt(events.endsAt, new Date())));
}

// ---------------------------------------------------------------------------
// Organizer
// ---------------------------------------------------------------------------

/** Loads an event only if `userId` owns it. Missing and foreign events are indistinguishable. */
export async function getOwnedEvent(db: DbOrTx, userId: string, eventId: string): Promise<Event> {
  if (!/^[0-9a-f-]{36}$/i.test(eventId)) throw new NotFoundError();
  const [event] = await db
    .select()
    .from(events)
    .where(and(eq(events.id, eventId), eq(events.organizerId, userId)))
    .limit(1);
  if (!event) throw new NotFoundError();
  return event;
}

function parseEventInput(raw: unknown) {
  const parsed = eventInputSchema.safeParse(raw);
  if (!parsed.success) throw new UserError("Check the highlighted fields.", fieldErrors(parsed.error));
  const v = parsed.data;
  const startsAt = zonedLocalToUtc(v.startsAt, v.timezone);
  const endsAt = zonedLocalToUtc(v.endsAt, v.timezone);
  if (!startsAt) throw new UserError("Check the start time.", { startsAt: "Choose a valid start" });
  if (!endsAt) throw new UserError("Check the end time.", { endsAt: "Choose a valid end" });
  if (endsAt <= startsAt) throw new UserError("The event must end after it starts.", { endsAt: "Must be after the start" });
  const online = v.format === "online";
  const venue = v.onlineVenue;
  return {
    title: v.title,
    summary: v.summary,
    description: v.description,
    category: v.category,
    format: v.format,
    venueName: v.format === "in_person" ? (v.venueName ?? null) : null,
    address: v.format === "in_person" ? (v.address ?? null) : null,
    city: v.format === "in_person" ? (v.city ?? null) : null,
    country: v.format === "in_person" ? (v.country ?? null) : null,
    onlineVenue: venue,
    roomStyle: v.roomStyle,
    onlineUrl: online && venue === "link" ? (v.onlineUrl ?? null) : null,
    startsAt,
    endsAt,
    timezone: v.timezone,
    currency: v.currency,
    coverImageId: v.coverImageId ?? null,
  };
}

async function assertImageOwnership(db: DbOrTx, userId: string, imageId: string | null) {
  if (!imageId) return;
  const [img] = await db
    .select({ id: images.id })
    .from(images)
    .where(and(eq(images.id, imageId), eq(images.ownerId, userId)))
    .limit(1);
  if (!img) throw new UserError("That image could not be found. Upload it again.", { coverImageId: "Upload the image again" });
}

/** A Grove room can only be chosen (and kept) on a deployment where rooms are configured. */
function assertVenueAvailable(values: { format: string; onlineVenue: string }) {
  if (values.format === "online" && values.onlineVenue === "room" && !roomsEnabled()) {
    throw new UserError("Grove rooms aren't available on this deployment yet. Use an external link.", { onlineVenue: "Not available yet" });
  }
}

export async function createEvent(db: DbOrTx, userId: string, raw: unknown) {
  const values = parseEventInput(raw);
  assertVenueAvailable(values);
  if (values.startsAt.getTime() < Date.now() - 60_000) {
    throw new UserError("The start time is in the past.", { startsAt: "Choose a future date" });
  }
  await assertImageOwnership(db, userId, values.coverImageId);
  const [event] = await db
    .insert(events)
    .values({ ...values, organizerId: userId, slug: uniqueSlug(values.title), status: "draft" })
    .returning();
  return event;
}

/** Online events can't be live without somewhere to send ticket holders. */
const JOIN_LINK_REQUIRED = "Add the joining link before publishing an online event. Ticket holders reach it from their ticket.";

export type JoinLinkChange = "added" | "changed" | null;

/**
 * Saves event details. `joinLinkChange` says whether an online event's joining
 * link was added or replaced, so the caller can tell existing ticket holders.
 */
export async function updateEvent(db: Database, userId: string, eventId: string, raw: unknown): Promise<{ event: Event; joinLinkChange: JoinLinkChange }> {
  const values = parseEventInput(raw);
  return db.transaction(async (tx) => {
    const existing = await getOwnedEvent(tx, userId, eventId);
    if (!(existing.format === "online" && existing.onlineVenue === "room" && values.format === "online" && values.onlineVenue === "room")) {
      assertVenueAvailable(values);
    }
    if (existing.status === "published" && values.format === "online" && values.onlineVenue === "link" && !values.onlineUrl) {
      throw new UserError(JOIN_LINK_REQUIRED, { onlineUrl: "Required while the event is published" });
    }
    await assertImageOwnership(tx, userId, values.coverImageId);
    if (existing.currency !== values.currency) {
      const [sold] = await tx
        .select({ n: sql<number>`count(*)::int` })
        .from(orders)
        .where(and(eq(orders.eventId, eventId), inArray(orders.status, ["pending", "paid"])));
      if (sold.n > 0) {
        throw new UserError("Currency can't change after orders have been placed.", { currency: "Locked after first order" });
      }
    }
    const [event] = await tx
      .update(events)
      .set({ ...values, updatedAt: new Date() })
      .where(and(eq(events.id, eventId), eq(events.organizerId, userId)))
      .returning();
    const previousLink = existing.format === "online" && existing.onlineVenue === "link" ? existing.onlineUrl : null;
    const joinLinkChange: JoinLinkChange =
      values.format === "online" && values.onlineUrl && values.onlineUrl !== previousLink ? (previousLink ? "changed" : "added") : null;
    return { event, joinLinkChange };
  });
}

export async function publishEvent(db: DbOrTx, userId: string, eventId: string) {
  const event = await getOwnedEvent(db, userId, eventId);
  if (event.endsAt <= new Date()) throw new UserError("This event has already ended.");
  if (event.format === "online" && event.onlineVenue === "link" && !event.onlineUrl) throw new UserError(JOIN_LINK_REQUIRED);
  if (event.format === "online" && event.onlineVenue === "room" && !roomsEnabled()) {
    throw new UserError("Grove rooms aren't available on this deployment yet. Switch the event to an external link.");
  }
  const types = await db.select().from(ticketTypes).where(eq(ticketTypes.eventId, eventId));
  const visible = types.filter((t) => !t.hidden);
  if (visible.length === 0) throw new UserError("Add at least one visible ticket type before publishing.");
  if (visible.some((t) => t.price > 0)) {
    if (!paymentsEnabled()) {
      throw new UserError(
        "Paid tickets can't go on sale yet: online payments are not configured for this Grove Ticket deployment. Use free tickets or contact support.",
      );
    }
    if (!(await getPayoutAccount(db, userId))?.subaccountCode) {
      throw new UserError("Set up payouts before selling paid tickets, so your share of each sale can be settled to your bank.");
    }
  }
  const [updated] = await db
    .update(events)
    .set({ status: "published", publishedAt: event.publishedAt ?? new Date(), updatedAt: new Date() })
    .where(and(eq(events.id, eventId), eq(events.organizerId, userId)))
    .returning();
  return updated;
}

export async function unpublishEvent(db: DbOrTx, userId: string, eventId: string) {
  await getOwnedEvent(db, userId, eventId);
  const [updated] = await db
    .update(events)
    .set({ status: "draft", updatedAt: new Date() })
    .where(and(eq(events.id, eventId), eq(events.organizerId, userId)))
    .returning();
  return updated;
}

/** Orders that took money or issued tickets: paid (including free) and paid-but-awaiting-refund. These make an event undeletable. */
const SETTLED_ORDER = ["paid", "refund_required"] as const;

export async function countSettledOrders(db: DbOrTx, eventId: string) {
  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(orders)
    .where(and(eq(orders.eventId, eventId), inArray(orders.status, [...SETTLED_ORDER])));
  return n;
}

/**
 * Deletes an event nobody has paid for. Unfinished checkouts (pending, failed, expired) and refunded orders
 * go with it. A checkout still open at Paystack that completes afterwards is refunded automatically
 * (see confirmPaystackPayment).
 */
export async function deleteEvent(db: Database, userId: string, eventId: string) {
  await db.transaction(async (tx) => {
    await getOwnedEvent(tx, userId, eventId);
    // Lock the event's orders so a payment being fulfilled right now either finishes first (and blocks this) or waits.
    await tx.select({ id: orders.id }).from(orders).where(eq(orders.eventId, eventId)).for("update");
    if ((await countSettledOrders(tx, eventId)) > 0) {
      throw new UserError("People have paid for tickets to this event, so it can't be deleted. Unpublish it to stop sales instead.");
    }
    const unpaid = tx.select({ id: orders.id }).from(orders).where(eq(orders.eventId, eventId));
    await tx.delete(orderItems).where(inArray(orderItems.orderId, unpaid));
    await tx.delete(orders).where(eq(orders.eventId, eventId));
    await tx.delete(events).where(and(eq(events.id, eventId), eq(events.organizerId, userId)));
  });
}

// ---------------------------------------------------------------------------
// Ticket types
// ---------------------------------------------------------------------------

function parseTicketType(raw: unknown, timezone: string) {
  const parsed = ticketTypeInputSchema.safeParse(raw);
  if (!parsed.success) throw new UserError("Check the ticket fields.", fieldErrors(parsed.error));
  const v = parsed.data;
  const salesEndAt = v.salesEndAt ? zonedLocalToUtc(v.salesEndAt, timezone) : null;
  return {
    name: v.name,
    description: v.description,
    price: toMinor(v.price),
    quantity: v.quantity,
    maxPerOrder: v.maxPerOrder,
    salesEndAt,
    hidden: v.hidden,
  };
}

export async function addTicketType(db: DbOrTx, userId: string, eventId: string, raw: unknown) {
  const event = await getOwnedEvent(db, userId, eventId);
  const values = parseTicketType(raw, event.timezone);
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(ticketTypes).where(eq(ticketTypes.eventId, eventId));
  if (n >= 20) throw new UserError("An event can have at most 20 ticket types.");
  const [row] = await db
    .insert(ticketTypes)
    .values({ ...values, eventId, sortOrder: n })
    .returning();
  return row;
}

export async function updateTicketType(db: Database, userId: string, eventId: string, ticketTypeId: string, raw: unknown) {
  return db.transaction(async (tx) => {
    const event = await getOwnedEvent(tx, userId, eventId);
    const values = parseTicketType(raw, event.timezone);
    const [current] = await tx
      .select()
      .from(ticketTypes)
      .where(and(eq(ticketTypes.id, ticketTypeId), eq(ticketTypes.eventId, eventId)))
      .for("update")
      .limit(1);
    if (!current) throw new NotFoundError();
    if (values.quantity < current.allocated) {
      throw new UserError(`${current.allocated} of these tickets are already sold or reserved.`, {
        quantity: `At least ${current.allocated}`,
      });
    }
    // Price changes only affect future orders: existing order items keep their unit price.
    const [row] = await tx.update(ticketTypes).set(values).where(eq(ticketTypes.id, ticketTypeId)).returning();
    return row;
  });
}

export async function deleteTicketType(db: Database, userId: string, eventId: string, ticketTypeId: string) {
  await db.transaction(async (tx) => {
    await getOwnedEvent(tx, userId, eventId);
    const [current] = await tx
      .select()
      .from(ticketTypes)
      .where(and(eq(ticketTypes.id, ticketTypeId), eq(ticketTypes.eventId, eventId)))
      .for("update")
      .limit(1);
    if (!current) throw new NotFoundError();
    const [{ n }] = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(orderItems)
      .where(eq(orderItems.ticketTypeId, ticketTypeId));
    if (current.allocated > 0 || n > 0) {
      throw new UserError("This ticket type has orders. Hide it instead of deleting it.");
    }
    await tx.delete(ticketTypes).where(eq(ticketTypes.id, ticketTypeId));
  });
}

// ---------------------------------------------------------------------------
// Organizer reporting
// ---------------------------------------------------------------------------

export async function listOrganizerEvents(db: DbOrTx, userId: string) {
  const sold = db
    .select({
      eventId: tickets.eventId,
      sold: sql<number>`count(*)::int`.as("sold"),
      checkedIn: sql<number>`count(${tickets.checkedInAt})::int`.as("checked_in"),
    })
    .from(tickets)
    .where(eq(tickets.status, "valid"))
    .groupBy(tickets.eventId)
    .as("s");
  const revenue = db
    .select({
      eventId: orders.eventId,
      gross: sql<number>`sum(${orders.total})::bigint`.mapWith(Number).as("gross"),
      fees: sql<number>`sum(${orders.platformFee})::bigint`.mapWith(Number).as("fees"),
    })
    .from(orders)
    .where(eq(orders.status, "paid"))
    .groupBy(orders.eventId)
    .as("r");
  const capacity = db
    .select({
      eventId: ticketTypes.eventId,
      capacity: sql<number>`sum(${ticketTypes.quantity})::int`.as("capacity"),
      typeCount: sql<number>`count(*)::int`.as("type_count"),
    })
    .from(ticketTypes)
    .groupBy(ticketTypes.eventId)
    .as("c");

  return db
    .select({
      id: events.id,
      slug: events.slug,
      title: events.title,
      category: events.category,
      status: events.status,
      format: events.format,
      venueName: events.venueName,
      city: events.city,
      startsAt: events.startsAt,
      endsAt: events.endsAt,
      timezone: events.timezone,
      currency: events.currency,
      coverImageId: events.coverImageId,
      sold: sql<number>`coalesce(${sold.sold}, 0)`.mapWith(Number),
      checkedIn: sql<number>`coalesce(${sold.checkedIn}, 0)`.mapWith(Number),
      gross: sql<number>`coalesce(${revenue.gross}, 0)`.mapWith(Number),
      fees: sql<number>`coalesce(${revenue.fees}, 0)`.mapWith(Number),
      capacity: sql<number>`coalesce(${capacity.capacity}, 0)`.mapWith(Number),
      typeCount: sql<number>`coalesce(${capacity.typeCount}, 0)`.mapWith(Number),
    })
    .from(events)
    .leftJoin(sold, eq(sold.eventId, events.id))
    .leftJoin(revenue, eq(revenue.eventId, events.id))
    .leftJoin(capacity, eq(capacity.eventId, events.id))
    .where(eq(events.organizerId, userId))
    .orderBy(desc(events.startsAt));
}

export async function getEventReport(db: DbOrTx, userId: string, eventId: string) {
  const event = await getOwnedEvent(db, userId, eventId);
  const types = await db
    .select({
      id: ticketTypes.id,
      name: ticketTypes.name,
      description: ticketTypes.description,
      price: ticketTypes.price,
      quantity: ticketTypes.quantity,
      allocated: ticketTypes.allocated,
      maxPerOrder: ticketTypes.maxPerOrder,
      salesEndAt: ticketTypes.salesEndAt,
      hidden: ticketTypes.hidden,
      sold: sql<number>`(select count(*) from tickets t where t.ticket_type_id = "ticket_types"."id" and t.status = 'valid')::int`,
      checkedIn: sql<number>`(select count(*) from tickets t where t.ticket_type_id = "ticket_types"."id" and t.checked_in_at is not null and t.status = 'valid')::int`,
    })
    .from(ticketTypes)
    .where(eq(ticketTypes.eventId, eventId))
    .orderBy(asc(ticketTypes.sortOrder), asc(ticketTypes.createdAt));

  const [money] = await db
    .select({
      gross: sql<number>`coalesce(sum(${orders.total}), 0)::bigint`.mapWith(Number),
      fees: sql<number>`coalesce(sum(${orders.platformFee}), 0)::bigint`.mapWith(Number),
      paidOrders: sql<number>`count(*)::int`,
    })
    .from(orders)
    .where(and(eq(orders.eventId, eventId), eq(orders.status, "paid")));

  const recentOrders = await db
    .select({
      id: orders.id,
      reference: orders.reference,
      buyerName: orders.buyerName,
      buyerEmail: orders.buyerEmail,
      total: orders.total,
      currency: orders.currency,
      paidAt: orders.paidAt,
      quantity: sql<number>`(select coalesce(sum(oi.quantity), 0) from order_items oi where oi.order_id = "orders"."id")::int`,
    })
    .from(orders)
    .where(and(eq(orders.eventId, eventId), eq(orders.status, "paid")))
    .orderBy(desc(orders.paidAt))
    .limit(8);

  const [attention] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(orders)
    .where(and(eq(orders.eventId, eventId), eq(orders.status, "refund_required")));

  const sold = types.reduce((a, t) => a + t.sold, 0);
  const checkedIn = types.reduce((a, t) => a + t.checkedIn, 0);
  const capacity = types.reduce((a, t) => a + t.quantity, 0);
  return {
    event,
    types,
    sold,
    checkedIn,
    capacity,
    gross: money.gross,
    fees: money.fees,
    net: money.gross - money.fees,
    paidOrders: money.paidOrders,
    recentOrders,
    refundRequired: attention.n,
  };
}

export async function listAttendees(db: DbOrTx, userId: string, eventId: string, q?: string) {
  const event = await getOwnedEvent(db, userId, eventId);
  const conds: SQL[] = [eq(tickets.eventId, eventId)];
  const term = q?.trim().slice(0, 100);
  if (term) {
    const pattern = `%${term.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    conds.push(
      or(
        ilike(tickets.holderName, pattern),
        ilike(orders.buyerEmail, pattern),
        ilike(tickets.code, pattern.replace(/-/g, "")),
        ilike(orders.reference, pattern),
      )!,
    );
  }
  const rows = await db
    .select({
      id: tickets.id,
      code: tickets.code,
      holderName: tickets.holderName,
      status: tickets.status,
      checkedInAt: tickets.checkedInAt,
      ticketType: ticketTypes.name,
      buyerEmail: orders.buyerEmail,
      reference: orders.reference,
      purchasedAt: orders.paidAt,
    })
    .from(tickets)
    .innerJoin(orders, eq(orders.id, tickets.orderId))
    .innerJoin(ticketTypes, eq(ticketTypes.id, tickets.ticketTypeId))
    .where(and(...conds))
    .orderBy(desc(orders.paidAt), asc(tickets.holderName));
  return { event, attendees: rows };
}

export async function getOrganizerOverview(db: DbOrTx, userId: string) {
  const eventsList = await listOrganizerEvents(db, userId);
  const now = Date.now();
  const recent = await db
    .select({
      id: orders.id,
      buyerName: orders.buyerName,
      total: orders.total,
      currency: orders.currency,
      paidAt: orders.paidAt,
      eventTitle: events.title,
      eventId: events.id,
      quantity: sql<number>`(select coalesce(sum(oi.quantity), 0) from order_items oi where oi.order_id = "orders"."id")::int`,
    })
    .from(orders)
    .innerJoin(events, eq(events.id, orders.eventId))
    .where(and(eq(events.organizerId, userId), eq(orders.status, "paid"), isNotNull(orders.paidAt)))
    .orderBy(desc(orders.paidAt))
    .limit(6);

  const byCurrency = new Map<string, { amount: number; fees: number }>();
  for (const e of eventsList) {
    if (e.gross <= 0) continue;
    const cur = byCurrency.get(e.currency) ?? { amount: 0, fees: 0 };
    byCurrency.set(e.currency, { amount: cur.amount + e.gross, fees: cur.fees + e.fees });
  }
  return {
    events: eventsList,
    upcoming: eventsList.filter((e) => e.endsAt.getTime() > now).sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime()),
    past: eventsList.filter((e) => e.endsAt.getTime() <= now),
    published: eventsList.filter((e) => e.status === "published").length,
    drafts: eventsList.filter((e) => e.status === "draft").length,
    ticketsSold: eventsList.reduce((a, e) => a + e.sold, 0),
    checkedIn: eventsList.reduce((a, e) => a + e.checkedIn, 0),
    grossByCurrency: [...byCurrency.entries()].map(([currency, v]) => ({ currency, amount: v.amount, fees: v.fees, net: v.amount - v.fees })),
    recentOrders: recent,
  };
}

