import type { Metadata } from "next";
import Link from "next/link";
import { MapPin, Wifi, ChevronRight } from "lucide-react";
import { getDb } from "@/lib/db";
import { requireUser } from "@/lib/auth/session";
import { listUserTickets } from "@/lib/services/tickets";
import { formatDate, formatTime } from "@/lib/dates";
import { EmptyState } from "@/components/ui/EmptyState";
import { ButtonLink } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { EventCover } from "@/components/events/EventCover";

export const metadata: Metadata = { title: "My tickets", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function TicketsPage() {
  const user = await requireUser();
  const { upcoming, past } = await listUserTickets(getDb(), user.id);

  return (
    <div className="container-page max-w-4xl py-10 md:py-14">
      <h1 className="text-4xl font-semibold tracking-tight">My tickets</h1>
      <p className="mt-2 text-ink-500">Open a ticket to show its QR code at the door.</p>

      <section className="mt-10" aria-labelledby="upcoming">
        <h2 id="upcoming" className="eyebrow text-ink-500">
          Upcoming
        </h2>
        {upcoming.length === 0 ? (
          <EmptyState
            className="mt-4"
            title="No upcoming tickets"
            description="Tickets you get will show up here, ready to scan."
            action={<ButtonLink href="/events">Discover events</ButtonLink>}
          />
        ) : (
          <ul className="mt-4 space-y-3">
            {upcoming.map((g) => (
              <TicketGroup key={g.event.id} group={g} />
            ))}
          </ul>
        )}
      </section>

      {past.length > 0 ? (
        <section className="mt-14" aria-labelledby="past">
          <h2 id="past" className="eyebrow text-ink-500">
            Past events
          </h2>
          <ul className="mt-4 space-y-3 opacity-80">
            {past.map((g) => (
              <TicketGroup key={g.event.id} group={g} past />
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

type Group = Awaited<ReturnType<typeof listUserTickets>>["upcoming"][number];

function TicketGroup({ group, past }: { group: Group; past?: boolean }) {
  const { event, tickets } = group;
  const used = tickets.filter((t) => t.checkedInAt).length;
  return (
    <li className="overflow-hidden rounded-lg border border-ivory-300 bg-ivory-50 shadow-card">
      <div className="flex gap-4 p-4 sm:p-5">
        <EventCover imageId={event.coverImageId} title={event.title} category={event.category} showCategory={false} className="hidden aspect-square w-20 shrink-0 rounded-md sm:block" sizes="80px" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-grove-700">
            {formatDate(event.startsAt, event.timezone)} · {formatTime(event.startsAt, event.timezone, true)}
          </p>
          <h3 className="mt-1 truncate text-lg font-semibold">
            <Link href={`/events/${event.slug}`} className="hover:text-grove-700">
              {event.title}
            </Link>
          </h3>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-ink-500">
            {event.format === "online" ? <Wifi className="size-3.5" aria-hidden /> : <MapPin className="size-3.5" aria-hidden />}
            {event.format === "online" ? "Online" : [event.venueName, event.city].filter(Boolean).join(", ")}
          </p>
        </div>
        <div className="hidden shrink-0 sm:block">
          {past ? <Badge>{used ? "Attended" : "Ended"}</Badge> : <Badge tone="success">{tickets.length} ticket{tickets.length === 1 ? "" : "s"}</Badge>}
        </div>
      </div>
      <ul className="divide-y divide-ivory-300 border-t border-ivory-300">
        {tickets.map((t, i) => (
          <li key={t.id}>
            <Link href={`/tickets/${t.id}`} className="flex items-center justify-between gap-3 px-4 py-3 text-sm transition-colors hover:bg-ivory-100 sm:px-5">
              <span>
                <span className="font-medium">{t.typeName}</span>
                <span className="text-ink-400"> · Ticket {i + 1}</span>
              </span>
              <span className="flex items-center gap-2">
                {t.status === "void" ? (
                  <Badge tone="danger">Void</Badge>
                ) : t.checkedInAt ? (
                  <Badge>{event.format === "online" ? "Joined" : "Checked in"}</Badge>
                ) : past ? null : (
                  <Badge tone="success" dot>
                    Valid
                  </Badge>
                )}
                <ChevronRight className="size-4 text-ink-400" aria-hidden />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </li>
  );
}
