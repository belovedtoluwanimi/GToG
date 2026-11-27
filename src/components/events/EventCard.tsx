import Link from "next/link";
import { MapPin, Wifi } from "lucide-react";
import { EventCover } from "./EventCover";
import { dateBadge, formatDate, formatTime } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import type { EventCardData } from "@/lib/services/events";

export function availabilityLabel(remaining: number | null, typeCount: number | null) {
  if (!typeCount) return { label: "Tickets soon", tone: "muted" as const };
  if ((remaining ?? 0) <= 0) return { label: "Sold out", tone: "sold" as const };
  if ((remaining ?? 0) <= 10) return { label: `${remaining} left`, tone: "low" as const };
  return null;
}

export function EventCard({ event, priority }: { event: EventCardData; priority?: boolean }) {
  const badge = dateBadge(event.startsAt, event.timezone);
  const avail = availabilityLabel(event.remaining, event.typeCount);
  const price =
    event.minPrice === null
      ? "—"
      : event.maxPrice === 0
        ? "Free"
        : event.minPrice === event.maxPrice
          ? formatMoney(event.minPrice, event.currency)
          : `From ${formatMoney(event.minPrice, event.currency)}`;
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-lg border border-ivory-300 bg-ivory-50 shadow-card transition-[box-shadow,transform,border-color] duration-200 hover:-translate-y-0.5 hover:border-ivory-400 hover:shadow-raised">
      <div className="relative">
        <EventCover imageId={event.coverImageId} title={event.title} category={event.category} className="aspect-[16/10]" priority={priority} />
        <div className="absolute left-3 top-3 flex w-12 flex-col items-center rounded-md bg-ivory-50 py-1.5 text-ink-900 shadow-card">
          <span className="font-display text-lg font-semibold leading-none">{badge.day}</span>
          <span className="mt-0.5 text-[0.625rem] font-semibold tracking-wider text-grove-700">{badge.month}</span>
        </div>
        {avail ? (
          <span
            className={
              avail.tone === "sold"
                ? "absolute right-3 top-3 rounded-xs bg-ink-900 px-2 py-1 text-xs font-medium text-ivory-100"
                : avail.tone === "low"
                  ? "absolute right-3 top-3 rounded-xs bg-zest-400 px-2 py-1 text-xs font-semibold text-ink-900"
                  : "absolute right-3 top-3 rounded-xs bg-ivory-50/90 px-2 py-1 text-xs font-medium text-ink-700"
            }
          >
            {avail.label}
          </span>
        ) : null}
      </div>
      <div className="flex flex-1 flex-col p-4">
        <p className="text-xs font-medium text-grove-700">
          {formatDate(event.startsAt, event.timezone, "short")} · {formatTime(event.startsAt, event.timezone)}
        </p>
        <h3 className="mt-1.5 line-clamp-2 text-[1.0625rem] font-semibold leading-snug text-ink-900">
          <Link href={`/events/${event.slug}`} className="after:absolute after:inset-0 focus-visible:outline-none">
            {event.title}
          </Link>
        </h3>
        <p className="mt-1.5 flex items-center gap-1.5 text-sm text-ink-500">
          {event.format === "online" ? <Wifi className="size-3.5 shrink-0" aria-hidden /> : <MapPin className="size-3.5 shrink-0" aria-hidden />}
          <span className="truncate">{event.format === "online" ? "Online" : [event.venueName, event.city].filter(Boolean).join(", ")}</span>
        </p>
        <div className="mt-auto flex items-end justify-between gap-3 pt-4">
          <span className="truncate text-xs text-ink-400">by {event.organizerName}</span>
          <span className="shrink-0 font-display text-[0.9375rem] font-semibold text-ink-900">{price}</span>
        </div>
      </div>
    </article>
  );
}

export function EventCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-lg border border-ivory-300 bg-ivory-50">
      <div className="skeleton aspect-[16/10] rounded-none" />
      <div className="space-y-2.5 p-4">
        <div className="skeleton h-3 w-24" />
        <div className="skeleton h-5 w-4/5" />
        <div className="skeleton h-4 w-1/2" />
        <div className="flex justify-between pt-3">
          <div className="skeleton h-3 w-20" />
          <div className="skeleton h-4 w-14" />
        </div>
      </div>
    </div>
  );
}

