import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, CheckCircle2, Clock, CreditCard, RotateCcw, XCircle, ArrowRight } from "lucide-react";
import { getDb } from "@/lib/db";
import { requireUser } from "@/lib/auth/session";
import { confirmPaystackPayment, getOrderForUser, releaseExpiredOrders } from "@/lib/services/orders";
import { notifyOrderPaid } from "@/lib/services/notifications";
import { cancelOrderAction } from "@/lib/actions/orders";
import { formatDateTime } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { formatTicketCode } from "@/lib/auth/tokens";
import { ButtonLink, buttonClass } from "@/components/ui/Button";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { CopyButton } from "@/components/ui/CopyButton";
import { AutoRefresh } from "@/components/tickets/AutoRefresh";
import { paymentsEnabled } from "@/lib/config";

export const metadata: Metadata = { title: "Order", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function OrderPage({ params }: PageProps<"/orders/[id]">) {
  const { id } = await params;
  const user = await requireUser();
  const db = getDb();

  let data = await getOrderForUser(db, user.id, id);
  if (!data) notFound();

  // Pending paid orders: check with Paystack on every view, so the page reflects reality.
  if (data.order.status === "pending") {
    if (data.order.provider === "paystack" && paymentsEnabled()) {
      const res = await confirmPaystackPayment(db, data.order.reference);
      if (res?.newlyPaid) await notifyOrderPaid(res.order.id);
    }
    if (data.order.expiresAt < new Date()) await releaseExpiredOrders(db, data.order.eventId);
    data = (await getOrderForUser(db, user.id, id))!;
  }

  const { order, event, items, tickets } = data;
  const count = items.reduce((a, i) => a + i.quantity, 0);

  return (
    <div className="container-page max-w-2xl py-12 md:py-16">
      {order.status === "paid" ? (
        <header className="text-center">
          <div className="mx-auto flex size-16 items-center justify-center rounded-full bg-grove-600 text-white animate-pop">
            <CheckCircle2 className="size-8" aria-hidden />
          </div>
          <h1 className="mt-6 text-4xl font-semibold">You&apos;re in.</h1>
          <p className="mt-3 text-ink-500">
            {count} ticket{count === 1 ? "" : "s"} for <span className="font-medium text-ink-900">{event.title}</span>. A copy is in your
            tickets{order.total > 0 ? " and your receipt is with Paystack" : ""}.
          </p>
        </header>
      ) : order.status === "pending" ? (
        <header className="text-center">
          <AutoRefresh />
          <div className="mx-auto flex size-16 items-center justify-center rounded-full bg-ivory-200 text-ink-700">
            <Clock className="size-8" aria-hidden />
          </div>
          <h1 className="mt-6 text-3xl font-semibold">Waiting for payment</h1>
          <p className="mt-3 text-ink-500">
            Your tickets are held until {formatDateTime(order.expiresAt, event.timezone)}. As soon as Paystack confirms your payment, they&apos;ll
            appear here. This page updates by itself.
          </p>
          <div className="mt-8 flex flex-col justify-center gap-2 sm:flex-row">
            {order.checkoutUrl ? (
              <a href={order.checkoutUrl} className={buttonClass("primary", "lg")}>
                <CreditCard className="size-4" aria-hidden /> Complete payment
              </a>
            ) : null}
            <form action={cancelOrderAction}>
              <input type="hidden" name="orderId" value={order.id} />
              <SubmitButton variant="secondary" size="lg" className="w-full" pendingLabel="Checking…">
                Cancel order
              </SubmitButton>
            </form>
          </div>
        </header>
      ) : order.status === "refund_required" || order.status === "refunded" ? (
        <header className="text-center">
          <div className="mx-auto flex size-16 items-center justify-center rounded-full bg-warn-50 text-warn-600">
            {order.status === "refunded" ? <RotateCcw className="size-8" aria-hidden /> : <AlertTriangle className="size-8" aria-hidden />}
          </div>
          <h1 className="mt-6 text-3xl font-semibold">{order.status === "refunded" ? "Payment refunded" : "We couldn't issue these tickets"}</h1>
          <p className="mt-3 text-ink-500">
            {order.status === "refunded"
              ? "Your payment came through after the tickets sold out, so we refunded it in full. Refunds usually reach your account within 5–10 working days."
              : "Your payment was received, but we couldn't issue the tickets. No tickets were issued, and a refund is being arranged. Contact the organizer or Grove Ticket support with your reference if you need help."}
          </p>
        </header>
      ) : (
        <header className="text-center">
          <div className="mx-auto flex size-16 items-center justify-center rounded-full bg-danger-50 text-danger-600">
            <XCircle className="size-8" aria-hidden />
          </div>
          <h1 className="mt-6 text-3xl font-semibold">{order.status === "expired" ? "Your reservation expired" : "No tickets were issued"}</h1>
          <p className="mt-3 text-ink-500">
            {order.status === "expired"
              ? "We held your tickets for 20 minutes but didn't receive a payment, so they've been released. You have not been charged."
              : order.failureReason === "Cancelled by buyer"
                ? "You cancelled this order. You have not been charged."
                : `The payment didn't go through${order.failureReason ? ` (${order.failureReason})` : ""}. You have not been charged.`}
          </p>
          <ButtonLink href={`/events/${event.slug}`} size="lg" className="mt-8">
            <RotateCcw className="size-4" aria-hidden /> Try again
          </ButtonLink>
        </header>
      )}

      {tickets.length > 0 ? (
        <section className="mt-10" aria-labelledby="your-tickets">
          <h2 id="your-tickets" className="sr-only">
            Your tickets
          </h2>
          <ul className="space-y-2">
            {tickets.map((t, i) => (
              <li key={t.id} className="animate-fade-up" style={{ animationDelay: `${120 + i * 60}ms` }}>
                <Link
                  href={`/tickets/${t.id}`}
                  className="group flex items-center justify-between gap-4 rounded-lg border border-ivory-300 bg-ivory-50 px-5 py-4 shadow-card transition-colors hover:border-grove-500"
                >
                  <div>
                    <p className="font-medium">{t.typeName}</p>
                    <p className="font-mono text-sm text-ink-500">{formatTicketCode(t.code)}</p>
                  </div>
                  <span className="flex items-center gap-1.5 text-sm font-medium text-grove-700">
                    {event.format === "online" ? "Open ticket" : "Show QR"} <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="mt-10 rounded-lg border border-ivory-300 bg-ivory-50 p-5" aria-labelledby="summary">
        <h2 id="summary" className="text-sm font-semibold">
          Order summary
        </h2>
        <dl className="mt-4 space-y-2 text-sm">
          <Row label="Event">
            <Link href={`/events/${event.slug}`} className="font-medium text-ink-900 hover:text-grove-700">
              {event.title}
            </Link>
          </Row>
          <Row label="When">{formatDateTime(event.startsAt, event.timezone)}</Row>
          {items.map((i) => (
            <Row key={i.name} label={`${i.quantity} × ${i.name}`}>
              {formatMoney(i.unitPrice * i.quantity, order.currency)}
            </Row>
          ))}
          <div className="border-t border-ivory-300 pt-2">
            <Row label="Total">
              <span className="font-display text-base font-semibold">{formatMoney(order.total, order.currency)}</span>
            </Row>
          </div>
          <Row label="Reference">
            <span className="inline-flex items-center gap-1">
              <span className="font-mono text-xs">{order.reference}</span>
              <CopyButton value={order.reference} label="Copy" />
            </span>
          </Row>
        </dl>
      </section>

      <div className="mt-8 text-center">
        <Link href="/tickets" className="text-sm font-medium text-grove-700 hover:text-grove-800">
          All my tickets →
        </Link>
      </div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <dt className="text-ink-500">{label}</dt>
      <dd className="text-right text-ink-800">{children}</dd>
    </div>
  );
}
