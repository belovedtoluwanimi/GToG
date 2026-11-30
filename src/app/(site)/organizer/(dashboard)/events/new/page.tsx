import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { EventForm } from "@/components/organizer/EventForm";
import { roomsEnabled } from "@/lib/config";
import { createEventAction } from "@/lib/actions/organizer";

export const metadata: Metadata = { title: "New event", robots: { index: false } };

export default function NewEventPage() {
  return (
    <div className="container-page max-w-5xl py-10">
      <Link href="/organizer" className="inline-flex items-center gap-1 text-sm text-ink-500 hover:text-ink-900">
        <ChevronLeft className="size-4" aria-hidden /> Dashboard
      </Link>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight">Create an event</h1>
      <p className="mt-2 text-ink-500">It stays a private draft until you publish. You&apos;ll add tickets next.</p>
      <div className="mt-10">
        <EventForm
          action={createEventAction}
          submitLabel="Save draft & add tickets"
          roomsAvailable={roomsEnabled()}
          defaults={{
            title: "",
            summary: "",
            description: "",
            category: "",
            format: "in_person",
            venueName: "",
            address: "",
            city: "",
            country: "Nigeria",
            onlineVenue: roomsEnabled() ? "room" : "link",
            roomStyle: "webinar",
            onlineUrl: "",
            startsAt: "",
            endsAt: "",
            timezone: "Africa/Lagos",
            currency: "NGN",
            coverImageId: null,
          }}
        />
      </div>
    </div>
  );
}
