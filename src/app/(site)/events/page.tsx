import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/lib/db";
import { listPublicEvents, type DiscoveryFilters as Filters } from "@/lib/services/events";
import { EVENT_CATEGORIES } from "@/lib/config";
import { EventCard } from "@/components/events/EventCard";
import { DiscoveryFilters } from "@/components/events/DiscoveryFilters";
import { EmptyState } from "@/components/ui/EmptyState";
import { ButtonLink, buttonClass } from "@/components/ui/Button";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Discover events",
  description: "Browse upcoming concerts, conferences, workshops and community events on Grove Ticket.",
  alternates: { canonical: "/events" },
};

const PAGE = 24;

function pick<T extends string>(v: unknown, allowed: readonly T[]): T | undefined {
  return typeof v === "string" && (allowed as readonly string[]).includes(v) ? (v as T) : undefined;
}

export default async function EventsPage({ searchParams }: PageProps<"/events">) {
  const sp = await searchParams;
  const page = Math.max(1, Math.min(20, Number(sp.page) || 1));
  const filters: Filters = {
    q: typeof sp.q === "string" ? sp.q : undefined,
    category: pick(sp.category, EVENT_CATEGORIES),
    when: pick(sp.when, ["today", "week", "month"] as const),
    price: pick(sp.price, ["free", "paid"] as const),
    format: pick(sp.format, ["in_person", "online"] as const),
    sort: pick(sp.sort, ["newest", "price"] as const),
    limit: PAGE * page,
  };
  const { events, total } = await listPublicEvents(getDb(), filters);
  const filtered = Boolean(filters.q || filters.category || filters.when || filters.price || filters.format);

  const nextParams = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) if (typeof v === "string" && k !== "page") nextParams.set(k, v);
  nextParams.set("page", String(page + 1));

  return (
    <div className="container-page py-10 md:py-14">
      <header className="max-w-2xl">
        <h1 className="text-4xl font-semibold tracking-tight">Discover events</h1>
        <p className="mt-2 text-ink-500">Upcoming events with tickets on Grove Ticket.</p>
      </header>

      <div className="mt-8">
        <DiscoveryFilters categories={EVENT_CATEGORIES} />
      </div>

      <p className="mt-8 text-sm text-ink-500" aria-live="polite">
        {total === 0 ? "No events" : `${total} event${total === 1 ? "" : "s"}`}
        {filters.q ? (
          <>
            {" "}
            matching <span className="font-medium text-ink-900">“{filters.q}”</span>
          </>
        ) : null}
      </p>

      {events.length === 0 ? (
        <EmptyState
          className="mt-4"
          title={filtered ? "Nothing matches those filters" : "No upcoming events yet"}
          description={
            filtered
              ? "Try a different search, a wider date range, or clear the filters."
              : "When organizers publish events, they'll show up here."
          }
          action={
            filtered ? (
              <Link href="/events" className={buttonClass("secondary")}>
                Clear filters
              </Link>
            ) : (
              <ButtonLink href="/organize">Host an event</ButtonLink>
            )
          }
        />
      ) : (
        <>
          <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {events.map((e, i) => (
              <EventCard key={e.id} event={e} priority={i < 3} />
            ))}
          </div>
          {total > events.length ? (
            <div className="mt-10 flex justify-center">
              <Link href={`/events?${nextParams}`} scroll={false} className={buttonClass("secondary")}>
                Show more events
              </Link>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
