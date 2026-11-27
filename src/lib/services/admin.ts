import "server-only";
import { desc, eq, sql } from "drizzle-orm";
import type { DbOrTx } from "../db";
import { events, orders, users } from "../db/schema";

/** Platform-wide revenue and commission, for Grove Ticket staff only (see isPlatformAdmin). */
export async function getPlatformReport(db: DbOrTx) {
  const totals = await db
    .select({
      currency: orders.currency,
      gross: sql<number>`sum(${orders.total})::bigint`.mapWith(Number),
      commission: sql<number>`sum(${orders.platformFee})::bigint`.mapWith(Number),
      orders: sql<number>`count(*)::int`,
    })
    .from(orders)
    .where(eq(orders.status, "paid"))
    .groupBy(orders.currency);

  const byOrganizer = await db
    .select({
      organizer: users.organizerName,
      email: users.email,
      currency: orders.currency,
      gross: sql<number>`sum(${orders.total})::bigint`.mapWith(Number),
      commission: sql<number>`sum(${orders.platformFee})::bigint`.mapWith(Number),
      orders: sql<number>`count(*)::int`,
    })
    .from(orders)
    .innerJoin(events, eq(events.id, orders.eventId))
    .innerJoin(users, eq(users.id, events.organizerId))
    .where(eq(orders.status, "paid"))
    .groupBy(users.organizerName, users.email, orders.currency)
    .orderBy(desc(sql`sum(${orders.platformFee})`))
    .limit(50);

  const attention = await db
    .select({ reference: orders.reference, status: orders.status, total: orders.total, currency: orders.currency, reason: orders.failureReason, updatedAt: orders.updatedAt })
    .from(orders)
    .where(eq(orders.status, "refund_required"))
    .orderBy(desc(orders.updatedAt))
    .limit(20);

  const [counts] = await db
    .select({
      users: sql<number>`(select count(*) from ${users})::int`,
      organizers: sql<number>`(select count(*) from ${users} where ${users.organizerName} is not null)::int`,
      published: sql<number>`(select count(*) from ${events} where ${events.status} = 'published')::int`,
    })
    .from(sql`(select 1) as one`);

  return { totals, byOrganizer, attention, counts };
}
