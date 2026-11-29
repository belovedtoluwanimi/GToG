import "server-only";
import { and, asc, eq, sql } from "drizzle-orm";
import { getDb } from "../db";
import { events, orders, tickets, users } from "../db/schema";
import { appUrl } from "../config";
import { formatDateTime } from "../dates";
import { formatMoney } from "../money";
import { layoutEmail, sendEmail } from "../email";

/** Best-effort confirmation email after tickets are issued. Never throws. */
export async function notifyOrderPaid(orderId: string) {
  try {
    const db = getDb();
    const [row] = await db
      .select({
        order: orders,
        title: events.title,
        startsAt: events.startsAt,
        timezone: events.timezone,
        format: events.format,
        qty: sql<number>`(select coalesce(sum(oi.quantity), 0) from order_items oi where oi.order_id = "orders"."id")::int`,
      })
      .from(orders)
      .innerJoin(events, eq(events.id, orders.eventId))
      .where(eq(orders.id, orderId))
      .limit(1);
    if (!row || row.order.status !== "paid") return;
    const url = `${appUrl()}/orders/${orderId}`;
    const when = formatDateTime(row.startsAt, row.timezone);
    const paid = row.order.total > 0 ? ` Total paid: ${formatMoney(row.order.total, row.order.currency)}.` : "";
    const online = row.format === "online";
    await sendEmail({
      to: row.order.buyerEmail,
      subject: `Your tickets for ${row.title}`,
      text: online
        ? `You're in. ${row.qty} ticket(s) for ${row.title}, online, on ${when}.${paid}\n\nWhen it's time, open your ticket and press "Join event": ${url}\nOrder reference: ${row.order.reference}`
        : `You're in. ${row.qty} ticket(s) for ${row.title} on ${when}.${paid}\n\nView your QR codes: ${url}\nOrder reference: ${row.order.reference}`,
      html: layoutEmail({
        heading: `You're going to ${row.title}`,
        body: online
          ? `${row.qty} ticket${row.qty === 1 ? "" : "s"} for ${when}.${paid} This is an online event. When it's time, open your ticket and press "Join event".`
          : `${row.qty} ticket${row.qty === 1 ? "" : "s"} for ${when}.${paid} Show the QR code on your ticket at the door.`,
        cta: { label: online ? "Open my tickets" : "View my tickets", url },
        footnote: online
          ? `Order reference ${row.order.reference}. Your ticket is your way in: please don't share it or the joining link.`
          : `Order reference ${row.order.reference}. Each QR code admits one person and works once.`,
      }),
    });
  } catch (err) {
    console.error("[notify] order confirmation failed", err);
  }
}

/**
 * Tells everyone holding a valid ticket that an online event's joining link was
 * added or changed. One email per ticket holder, pointing at their first ticket
 * (never the raw link, so it stays behind sign-in). Best-effort; never throws.
 */
export async function notifyJoinLinkChanged(eventId: string, kind: "added" | "changed") {
  try {
    const db = getDb();
    const [event] = await db
      .select({ title: events.title, startsAt: events.startsAt, timezone: events.timezone, format: events.format, onlineUrl: events.onlineUrl })
      .from(events)
      .where(eq(events.id, eventId))
      .limit(1);
    if (!event || event.format !== "online" || !event.onlineUrl || event.startsAt.getTime() < Date.now() - 86_400_000) return;
    const holders = await db
      .select({ email: users.email, ticketId: sql<string>`(array_agg(${tickets.id} order by ${tickets.createdAt}))[1]` })
      .from(tickets)
      .innerJoin(users, eq(users.id, tickets.ownerId))
      .where(and(eq(tickets.eventId, eventId), eq(tickets.status, "valid")))
      .groupBy(users.id, users.email)
      .orderBy(asc(users.email));
    const when = formatDateTime(event.startsAt, event.timezone);
    const subject = kind === "added" ? `Your joining link for ${event.title} is ready` : `The joining link for ${event.title} has changed`;
    const lead = kind === "added" ? "The organizer has shared the joining link" : "The organizer has updated the joining link";
    // Small batches keep this quick without tripping the email provider's rate limit.
    for (let i = 0; i < holders.length; i += 5) {
      await Promise.all(
        holders.slice(i, i + 5).map((h) => {
          const url = `${appUrl()}/tickets/${h.ticketId}`;
          return sendEmail({
            to: h.email,
            subject,
            text: `${lead} for ${event.title} (${when}). Open your ticket and press "Join event": ${url}`,
            html: layoutEmail({
              heading: subject,
              body: `${lead} for ${event.title}, ${when}. Open your ticket and press "Join event" when it's time.`,
              cta: { label: "Open my ticket", url },
              footnote: "Your ticket is your way in: please don't share it or the joining link.",
            }),
          });
        }),
      );
    }
  } catch (err) {
    console.error("[notify] join link email failed", err);
  }
}
