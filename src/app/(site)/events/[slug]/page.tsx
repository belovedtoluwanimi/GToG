import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { CalendarDays, Clock, MapPin, Wifi, Pencil, Eye } from "lucide-react";
import { getDb } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { getEventBySlug } from "@/lib/services/events";
import { checkoutAction } from "@/lib/actions/orders";
import { EventCover } from "@/components/events/EventCover";
import { TicketSelector } from "@/components/events/TicketSelector";
import { Badge } from "@/components/ui/Badge";
import { buttonClass } from "@/components/ui/Button";
import { formatDate, formatTimeRange } from "@/lib/dates";
import { priceRange } from "@/lib/money";
import { appUrl, paymentsEnabled } from "@/lib/config";
import { ShareEvent } from "@/components/events/ShareEvent";

export const dynamic = "force-dynamic";

async function load(slug: string) {
  let viewerId: string | null = null;
  try {
    viewerId = (await getCurrentUser())?.id ?? null;
  } catch {}
  return { data: await getEventBySlug(getDb(), slug, viewerId), viewerId };
}

export async function generateMetadata({ params }: PageProps<"/events/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const { data } = await load(slug);
  if (!data) return { title: "Event not found" };
  const { event, organizerName } = data;
  const when = formatDate(event.startsAt, event.timezone);
  const where = event.format === "online" ? "Online" : [event.venueName, event.city].filter(Boolean).join(", ");
  const description = event.summary || `${when} · ${where} · Hosted by ${organizerName}`;
  return {
    title: event.title,
    description,
    alternates: { canonical: `/events/${event.slug}` },
    robots: event.status === "published" ? undefined : { index: false },
    openGraph: { type: "website", title: event.title, description: `${when} · ${where}`, url: `/events/${event.slug}` },
    twitter: { card: "summary_large_image", title: event.title, description: `${when} · ${where}` },
  };
}

export default async function EventPage({ params }: PageProps<"/events/[slug]">) {
  const { slug } = await params;
  const { data, viewerId } = await load(slug);
  if (!data) notFound();
  const { event, organizerName, ticketTypes, isOwner } = data;
  const now = new Date();
  const ended = event.endsAt <= now;
  const saleState = event.status !== "published" ? "draft" : ended ? "ended" : "on_sale";
  const visible = ticketTypes.filter((t) => !t.hidden);
  const where = event.format === "online" ? null : [event.address, event.city, event.country].filter(Boolean).join(", ");

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Event",
    name: event.title,
    description: event.summary || event.description.slice(0, 300),
    startDate: event.startsAt.toISOString(),
    endDate: event.endsAt.toISOString(),
    eventStatus: "https://schema.org/EventScheduled",
    eventAttendanceMode:
      event.format === "online" ? "https://schema.org/OnlineEventAttendanceMode" : "https://schema.org/OfflineEventAttendanceMode",
    location:
      event.format === "online"
        ? { "@type": "VirtualLocation", url: `${appUrl()}/events/${event.slug}` }
        : { "@type": "Place", name: event.venueName, address: where },
    image: event.coverImageId ? [`${appUrl()}/api/images/${event.coverImageId}`] : undefined,
    organizer: { "@type": "Organization", name: organizerName },
    offers: visible.map((t) => ({
      "@type": "Offer",
      name: t.name,
      price: (t.price / 100).toFixed(2),
      priceCurrency: event.currency,
      availability: t.quantity - t.allocated > 0 ? "https://schema.org/InStock" : "https://schema.org/SoldOut",
      url: `${appUrl()}/events/${event.slug}`,
    })),
  };

  const selectorTickets = visible.map((t) => ({
    id: t.id,
    name: t.name,
    description: t.description,
    price: t.price,
    remaining: Math.max(0, t.quantity - t.allocated),
    maxPerOrder: t.maxPerOrder,
    salesEnded: Boolean(t.salesEndAt && t.salesEndAt <= now),
  }));

  return (
    <>
      {event.status === "published" ? (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      ) : null}

      {isOwner ? (
        <div className="border-b border-ivory-300 bg-ink-900 text-ivory-100">
          <div className="container-page flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm">
            <span className="flex items-center gap-2">
              <Eye className="size-4 text-zest-400" aria-hidden />
              {event.status === "published" ? "You're viewing your live event page." : "Draft preview, only you can see this page."}
            </span>
            <Link href={`/organizer/events/${event.id}`} className="inline-flex items-center gap-1.5 font-medium text-zest-400 hover:text-zest-300">
              <Pencil className="size-3.5" aria-hidden /> Manage event
            </Link>
          </div>
        </div>
      ) : null}

      <article className="container-page grid gap-10 py-8 md:py-12 lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-14">
        <div className="min-w-0">
          <EventCover
            imageId={event.coverImageId}
            title={event.title}
            category={event.category}
            className="aspect-[16/9] rounded-xl"
            priority
            sizes="(min-width: 1024px) 760px, 100vw"
          />
          <div className="mt-8 flex flex-wrap items-center gap-2">
            <Badge>{event.category}</Badge>
            {event.format === "online" ? <Badge tone="dark">Online</Badge> : null}
            {event.status !== "published" ? <Badge tone="warning">Draft</Badge> : ended ? <Badge>Ended</Badge> : null}
          </div>
          <h1 className="mt-4 text-[2.25rem] font-semibold leading-[1.08] tracking-[-0.03em] sm:text-5xl">{event.title}</h1>
          <p className="mt-3 text-ink-500">
            Hosted by <span className="font-medium text-ink-900">{organizerName}</span>
          </p>
          {event.status === "published" && !ended ? (
            <div className="mt-5">
              <ShareEvent
                compact
                slug={event.slug}
                url={`${appUrl()}/events/${event.slug}`}
                title={event.title}
                text={`${event.title}, ${formatDate(event.startsAt, event.timezone)}. Get your tickets on Grove Ticket:`}
              />
            </div>
          ) : null}
          {event.summary ? <p className="mt-6 text-lg leading-relaxed text-ink-700">{event.summary}</p> : null}

          <dl className="mt-8 grid gap-px overflow-hidden rounded-lg border border-ivory-300 bg-ivory-300 sm:grid-cols-2">
            <InfoBlock icon={<CalendarDays className="size-5" />} label="Date">
              {formatDate(event.startsAt, event.timezone)}
            </InfoBlock>
            <InfoBlock icon={<Clock className="size-5" />} label="Time">
              {formatTimeRange(event.startsAt, event.endsAt, event.timezone)}
            </InfoBlock>
            {event.format === "online" ? (
              <InfoBlock icon={<Wifi className="size-5" />} label="Location" wide>
                {event.onlineVenue === "room"
                  ? "Online, in a Grove room. You join from your ticket, on one device."
                  : "Online. You join from your ticket."}
              </InfoBlock>
            ) : (
              <InfoBlock icon={<MapPin className="size-5" />} label="Venue" wide>
                <span className="font-medium text-ink-900">{event.venueName}</span>
                {where ? <span className="block text-ink-500">{where}</span> : null}
                {where ? (
                  <a
                    className="mt-1.5 inline-block text-sm font-medium text-grove-700 hover:text-grove-800"
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([event.venueName, where].filter(Boolean).join(", "))}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Open in Maps ↗
                  </a>
                ) : null}
              </InfoBlock>
            )}
          </dl>

          {event.description ? (
            <section className="mt-10" aria-labelledby="about-heading">
              <h2 id="about-heading" className="text-xl font-semibold">
                About this event
              </h2>
              <div className="prose-event mt-4">
                {event.description.split(/\n{2,}/).map((para, i) => (
                  <p key={i} className="whitespace-pre-line">
                    {para}
                  </p>
                ))}
              </div>
            </section>
          ) : null}
        </div>

        <aside id="tickets" className="scroll-mt-24 lg:sticky lg:top-24 lg:self-start" aria-labelledby="tickets-heading">
          <div className="rounded-xl border border-ivory-300 bg-ivory-50 p-5 shadow-raised sm:p-6">
            <h2 id="tickets-heading" className="text-lg font-semibold">
              Tickets
            </h2>
            <p className="mt-0.5 text-sm text-ink-500">
              {priceRange(visible.map((t) => t.price), event.currency)}
            </p>
            {saleState === "on_sale" && !paymentsEnabled() && visible.some((t) => t.price > 0) ? (
              <p className="mt-4 rounded-md bg-ivory-200 px-3.5 py-3 text-sm leading-relaxed text-ink-600">
                Online payment isn&apos;t available right now, so paid tickets can&apos;t be bought.
                {visible.some((t) => t.price === 0) ? " Free tickets are still available." : ""}
              </p>
            ) : null}
            <div className="mt-5">
              {visible.length === 0 ? (
                <p className="rounded-md bg-ivory-200 p-4 text-sm text-ink-600">Tickets aren&apos;t available yet. Check back soon.</p>
              ) : (
                <TicketSelector
                  action={checkoutAction.bind(null, event.id, event.slug)}
                  currency={event.currency}
                  tickets={selectorTickets}
                  signedIn={Boolean(viewerId)}
                  loginHref={`/login?next=${encodeURIComponent(`/events/${event.slug}`)}`}
                  saleState={saleState}
                  paymentsEnabled={paymentsEnabled()}
                />
              )}
            </div>
          </div>
        </aside>
      </article>

      {saleState === "on_sale" && visible.length > 0 ? (
        <div className="sticky bottom-0 z-30 border-t border-ivory-300 bg-ivory-50/95 px-5 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur lg:hidden">
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{event.title}</p>
              <p className="text-xs text-ink-500">{priceRange(visible.map((t) => t.price), event.currency)}</p>
            </div>
            <a href="#tickets" className={buttonClass("primary", "md")}>
              Get tickets
            </a>
          </div>
        </div>
      ) : null}
    </>
  );
}

function InfoBlock({ icon, label, children, wide }: { icon: React.ReactNode; label: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className={`flex gap-3.5 bg-ivory-50 p-5 ${wide ? "sm:col-span-2" : ""}`}>
      <span className="mt-0.5 text-grove-600" aria-hidden>
        {icon}
      </span>
      <div>
        <dt className="text-xs font-medium uppercase tracking-wider text-ink-400">{label}</dt>
        <dd className="mt-1 text-[0.9375rem] text-ink-800">{children}</dd>
      </div>
    </div>
  );
}
