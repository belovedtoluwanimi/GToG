import type { Metadata } from "next";
import Link from "next/link";
import { Plus, Landmark, ChevronRight, ScanLine } from "lucide-react";
import { getDb } from "@/lib/db";
import { requireOrganizer } from "@/lib/auth/session";
import { getOrganizerOverview } from "@/lib/services/events";
import { getPayoutAccount } from "@/lib/services/users";
import { formatDate, formatTime, relativeTime } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { ButtonLink } from "@/components/ui/Button";
import { Stat } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { EventCover } from "@/components/events/EventCover";
import { EventStatusBadge } from "@/components/organizer/EventStatusBadge";

export const metadata: Metadata = { title: "Organizer", robots: { index: false } };

export default async function OrganizerDashboard() {
  const user = await requireOrganizer();
  const db = getDb();
  const [o, payout] = await Promise.all([getOrganizerOverview(db, user.id), getPayoutAccount(db, user.id)]);
  const nextEvent = o.upcoming.find((e) => e.status === "published");
  const money = (k: "amount" | "fees" | "net") =>
    o.grossByCurrency.length ? o.grossByCurrency.map((g) => formatMoney(g[k], g.currency, { free: false })).join(" · ") : formatMoney(0, "NGN", { free: false });

  return (
    <div className="container-page py-10 md:py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow text-grove-700">{user.organizerName}</p>
          <h1 className="mt-2 text-4xl font-semibold tracking-tight">Dashboard</h1>
        </div>
        <div className="flex gap-2">
          <ButtonLink href="/organizer/payouts" variant="secondary" icon={<Landmark className="size-4" />}>
            Payouts
          </ButtonLink>
          <ButtonLink href="/organizer/events/new" icon={<Plus className="size-4" />}>
            New event
          </ButtonLink>
        </div>
      </div>

      {!payout?.subaccountCode ? (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warn-600/20 bg-warn-50 px-5 py-4 text-sm text-warn-600">
          <p>Connect a payout account before you sell paid tickets. Free events don&apos;t need one.</p>
          <Link href="/organizer/payouts" className="font-semibold underline-offset-2 hover:underline">
            Set up payouts →
          </Link>
        </div>
      ) : null}

      {o.events.length === 0 ? (
        <EmptyState
          className="mt-10"
          title="Create your first event"
          description="Set up the details, add free or paid tickets, and publish when you're ready. Drafts stay private."
          action={<ButtonLink href="/organizer/events/new" icon={<Plus className="size-4" />}>Create event</ButtonLink>}
        />
      ) : (
        <>
          <dl className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Your payout" value={<span className="text-2xl">{money("net")}</span>} hint={`${money("amount")} gross · ${money("fees")} commission`} />
            <Stat label="Tickets issued" value={o.ticketsSold.toLocaleString()} />
            <Stat label="Checked in" value={o.checkedIn.toLocaleString()} hint={o.ticketsSold ? `${Math.round((o.checkedIn / o.ticketsSold) * 100)}% of tickets` : undefined} />
            <Stat label="Events" value={o.events.length} hint={`${o.published} published · ${o.drafts} draft${o.drafts === 1 ? "" : "s"}`} />
          </dl>

          {nextEvent ? (
            <section className="on-dark mt-8 flex flex-wrap items-center justify-between gap-4 rounded-lg bg-ink-900 p-5 text-ivory-100 sm:p-6" aria-label="Next event">
              <div className="min-w-0">
                <p className="eyebrow text-zest-400">Next up · {relativeTime(nextEvent.startsAt)}</p>
                <p className="mt-2 truncate font-display text-xl font-semibold">{nextEvent.title}</p>
                <p className="mt-1 text-sm text-ink-300">
                  {formatDate(nextEvent.startsAt, nextEvent.timezone)} · {nextEvent.sold} of {nextEvent.capacity} tickets issued
                </p>
              </div>
              <div className="flex gap-2">
                <ButtonLink href={`/organizer/events/${nextEvent.id}/scan`} variant="zest" icon={<ScanLine className="size-4" />}>
                  Open scanner
                </ButtonLink>
                <ButtonLink href={`/organizer/events/${nextEvent.id}`} variant="ghost" className="text-ivory-100 ring-1 ring-white/20 hover:bg-white/10 hover:text-white">
                  Manage
                </ButtonLink>
              </div>
            </section>
          ) : null}

          <div className="mt-10 grid gap-10 lg:grid-cols-[1fr_22rem]">
            <section aria-labelledby="events-heading">
              <h2 id="events-heading" className="text-lg font-semibold">
                Events
              </h2>
              <EventList title="Upcoming & drafts" events={o.upcoming} />
              {o.past.length ? <EventList title="Past" events={o.past} /> : null}
            </section>
            <section aria-labelledby="orders-heading">
              <h2 id="orders-heading" className="text-lg font-semibold">
                Recent orders
              </h2>
              {o.recentOrders.length === 0 ? (
                <p className="mt-4 rounded-lg border border-dashed border-ivory-400 p-5 text-sm text-ink-500">Orders appear here as soon as they&apos;re paid.</p>
              ) : (
                <ul className="mt-4 divide-y divide-ivory-300 rounded-lg border border-ivory-300 bg-ivory-50">
                  {o.recentOrders.map((r) => (
                    <li key={r.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                      <div className="min-w-0">
                        <p className="truncate font-medium">{r.buyerName}</p>
                        <p className="truncate text-xs text-ink-500">
                          {r.quantity} × {r.eventTitle} · {r.paidAt ? relativeTime(r.paidAt) : ""}
                        </p>
                      </div>
                      <span className="shrink-0 font-display font-semibold">{formatMoney(r.total, r.currency)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}

type Row = Awaited<ReturnType<typeof getOrganizerOverview>>["events"][number];

function EventList({ title, events }: { title: string; events: Row[] }) {
  if (events.length === 0) return null;
  return (
    <div className="mt-4">
      <h3 className="eyebrow mb-2 text-ink-400">{title}</h3>
      <ul className="divide-y divide-ivory-300 overflow-hidden rounded-lg border border-ivory-300 bg-ivory-50">
        {events.map((e) => {
          const pct = e.capacity ? Math.min(100, Math.round((e.sold / e.capacity) * 100)) : 0;
          return (
            <li key={e.id}>
              <Link href={`/organizer/events/${e.id}`} className="flex items-center gap-4 p-4 transition-colors hover:bg-ivory-100">
                <EventCover imageId={e.coverImageId} title={e.title} category={e.category} showCategory={false} className="hidden size-14 shrink-0 rounded-md sm:block" sizes="56px" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate font-medium">{e.title}</p>
                    <EventStatusBadge status={e.status} startsAt={e.startsAt} endsAt={e.endsAt} />
                  </div>
                  <p className="mt-0.5 text-sm text-ink-500">
                    {formatDate(e.startsAt, e.timezone, "short")} · {formatTime(e.startsAt, e.timezone)}
                  </p>
                  {e.typeCount > 0 ? (
                    <div className="mt-2 flex items-center gap-3">
                      <div className="h-1.5 w-full max-w-48 overflow-hidden rounded-full bg-ivory-300" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Tickets sold">
                        <div className="h-full rounded-full bg-grove-500" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="whitespace-nowrap text-xs text-ink-500">
                        {e.sold}/{e.capacity}
                      </span>
                    </div>
                  ) : (
                    <p className="mt-1 text-xs text-warn-600">No tickets yet</p>
                  )}
                </div>
                <div className="hidden text-right sm:block">
                  <p className="font-display font-semibold">{formatMoney(e.gross, e.currency, { free: false })}</p>
                  <p className="text-xs text-ink-500">gross</p>
                </div>
                <ChevronRight className="size-4 shrink-0 text-ink-400" aria-hidden />
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
