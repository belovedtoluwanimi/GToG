import "server-only";
import { eq, sql } from "drizzle-orm";
import { getDb } from "../db";
import { events, orders } from "../db/schema";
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
    await sendEmail({
      to: row.order.buyerEmail,
      subject: `Your tickets for ${row.title}`,
      text: `You're in. ${row.qty} ticket(s) for ${row.title} on ${when}.${paid}\n\nView your QR codes: ${url}\nOrder reference: ${row.order.reference}`,
      html: layoutEmail({
        heading: `You're going to ${row.title}`,
        body: `${row.qty} ticket${row.qty === 1 ? "" : "s"} for ${when}.${paid} Show the QR code on your ticket at the door.`,
        cta: { label: "View my tickets", url },
        footnote: `Order reference ${row.order.reference}. Each QR code admits one person and works once.`,
      }),
    });
  } catch (err) {
    console.error("[notify] order confirmation failed", err);
  }
}
