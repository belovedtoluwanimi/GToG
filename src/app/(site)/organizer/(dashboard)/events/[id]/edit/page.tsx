import type { Metadata } from "next";
import { and, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { orders } from "@/lib/db/schema";
import { requireOrganizer } from "@/lib/auth/session";
import { getEventReport } from "@/lib/services/events";
import { orNotFound } from "@/lib/organizer-page";
import { updateEventAction } from "@/lib/actions/organizer";
import { utcToZonedLocal } from "@/lib/dates";
import { EventHeader } from "@/components/organizer/EventHeader";
import { EventForm } from "@/components/organizer/EventForm";
import { roomsEnabled } from "@/lib/config";
import { TicketTypesEditor } from "@/components/organizer/TicketTypesEditor";

export const metadata: Metadata = { title: "Edit event", robots: { index: false } };

export default async function EditEventPage({ params }: PageProps<"/organizer/events/[id]/edit">) {
  const { id } = await params;
  const user = await requireOrganizer();
  const db = getDb();
  const r = await orNotFound(getEventReport(db, user.id, id));
  const { event } = r;
  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(orders)
    .where(and(eq(orders.eventId, event.id), inArray(orders.status, ["pending", "paid"])));

  return (
    <>
      <EventHeader event={event} />
      <div className="container-page max-w-5xl py-10">
        <section id="tickets" className="scroll-mt-24" aria-labelledby="tickets-heading">
          <div className="grid gap-6 lg:grid-cols-[14rem_1fr]">
            <div>
              <h2 id="tickets-heading" className="font-display text-base font-semibold">
                Tickets
              </h2>
              <p className="mt-1 text-sm text-ink-500">Each type has its own price, capacity and per-person limit.</p>
            </div>
            <TicketTypesEditor
              eventId={event.id}
              currency={event.currency}
              types={r.types.map((t) => ({
                id: t.id,
                name: t.name,
                description: t.description,
                price: t.price,
                quantity: t.quantity,
                allocated: t.allocated,
                sold: t.sold,
                maxPerOrder: t.maxPerOrder,
                hidden: t.hidden,
                salesEndLocal: t.salesEndAt ? utcToZonedLocal(t.salesEndAt, event.timezone) : "",
              }))}
            />
          </div>
        </section>

        <div className="mt-12 border-t border-ivory-300 pt-10">
          <EventForm
            action={updateEventAction.bind(null, event.id)}
            submitLabel="Save changes"
            currencyLocked={n > 0}
            roomsAvailable={roomsEnabled() || (event.format === "online" && event.onlineVenue === "room")}
            defaults={{
              title: event.title,
              summary: event.summary,
              description: event.description,
              category: event.category,
              format: event.format,
              venueName: event.venueName ?? "",
              address: event.address ?? "",
              city: event.city ?? "",
              country: event.country ?? "",
              onlineVenue: event.onlineVenue,
              roomStyle: event.roomStyle,
              onlineUrl: event.onlineUrl ?? "",
              startsAt: utcToZonedLocal(event.startsAt, event.timezone),
              endsAt: utcToZonedLocal(event.endsAt, event.timezone),
              timezone: event.timezone,
              currency: event.currency,
              coverImageId: event.coverImageId,
            }}
          />
        </div>
      </div>
    </>
  );
}
