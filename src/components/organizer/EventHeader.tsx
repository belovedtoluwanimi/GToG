import Link from "next/link";
import { ChevronLeft, ExternalLink } from "lucide-react";
import type { Event } from "@/lib/db/schema";
import { EventStatusBadge } from "./EventStatusBadge";
import { EventTabs } from "./EventTabs";

export function EventHeader({ event }: { event: Event }) {
  return (
    <div className="border-b border-ivory-300 bg-ivory-50">
      <div className="container-page pt-6">
        <Link href="/organizer" className="inline-flex items-center gap-1 text-sm text-ink-500 hover:text-ink-900">
          <ChevronLeft className="size-4" aria-hidden /> Dashboard
        </Link>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <h1 className="min-w-0 text-2xl font-semibold tracking-tight sm:text-3xl">{event.title}</h1>
          <EventStatusBadge status={event.status} startsAt={event.startsAt} endsAt={event.endsAt} />
          <Link href={`/events/${event.slug}`} className="ml-auto inline-flex items-center gap-1 text-sm font-medium text-grove-700 hover:text-grove-800">
            {event.status === "published" ? "View public page" : "Preview"} <ExternalLink className="size-3.5" aria-hidden />
          </Link>
        </div>
        <EventTabs eventId={event.id} />
      </div>
    </div>
  );
}
