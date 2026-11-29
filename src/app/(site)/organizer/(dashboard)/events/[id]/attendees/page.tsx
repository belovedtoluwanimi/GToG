import type { Metadata } from "next";
import { Download, Search } from "lucide-react";
import { getDb } from "@/lib/db";
import { requireOrganizer } from "@/lib/auth/session";
import { listAttendees } from "@/lib/services/events";
import { orNotFound } from "@/lib/organizer-page";
import { formatDateTime } from "@/lib/dates";
import { formatTicketCode } from "@/lib/auth/tokens";
import { EventHeader } from "@/components/organizer/EventHeader";
import { Badge } from "@/components/ui/Badge";
import { buttonClass } from "@/components/ui/Button";
import { controlClass } from "@/components/ui/Field";
import { EmptyState } from "@/components/ui/EmptyState";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "Attendees", robots: { index: false } };

export default async function AttendeesPage({ params, searchParams }: PageProps<"/organizer/events/[id]/attendees">) {
  const { id } = await params;
  const q = (await searchParams).q;
  const term = typeof q === "string" ? q : "";
  const user = await requireOrganizer();
  const { event, attendees } = await orNotFound(listAttendees(getDb(), user.id, id, term));
  const checkedIn = attendees.filter((a) => a.checkedInAt).length;

  return (
    <>
      <EventHeader event={event} />
      <div className="container-page py-8">
        <div className="flex flex-wrap items-center gap-3">
          <form role="search" className="relative min-w-0 flex-1 sm:max-w-sm">
            <label htmlFor="attendee-q" className="sr-only">
              Search attendees
            </label>
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-400" aria-hidden />
            <input id="attendee-q" name="q" type="search" defaultValue={term} placeholder="Name, email, code or reference" className={cn(controlClass, "h-10 pl-10")} />
          </form>
          <p className="text-sm text-ink-500">
            {attendees.length} ticket{attendees.length === 1 ? "" : "s"} · {checkedIn} {event.format === "online" ? "joined" : "checked in"}
          </p>
          <a href={`/organizer/events/${event.id}/attendees/export`} className={buttonClass("secondary", "sm", "ml-auto")} download>
            <Download className="size-4" aria-hidden /> Export CSV
          </a>
        </div>

        {attendees.length === 0 ? (
          <EmptyState
            className="mt-6"
            title={term ? "No matching attendees" : "No attendees yet"}
            description={term ? "Try a different name, email or code." : "Everyone who gets a ticket will be listed here."}
          />
        ) : (
          <div className="mt-6 overflow-x-auto rounded-lg border border-ivory-300 bg-ivory-50">
            <table className="w-full min-w-[46rem] text-sm">
              <thead className="border-b border-ivory-300 text-left text-xs text-ink-500">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">Attendee</th>
                  <th scope="col" className="px-4 py-3 font-medium">Ticket</th>
                  <th scope="col" className="px-4 py-3 font-medium">Code</th>
                  <th scope="col" className="px-4 py-3 font-medium">Purchased</th>
                  <th scope="col" className="px-4 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ivory-300">
                {attendees.map((a) => (
                  <tr key={a.id}>
                    <td className="px-4 py-3">
                      <p className="font-medium">{a.holderName}</p>
                      <p className="text-xs text-ink-500">{a.buyerEmail}</p>
                    </td>
                    <td className="px-4 py-3">{a.ticketType}</td>
                    <td className="px-4 py-3 font-mono text-xs">{formatTicketCode(a.code)}</td>
                    <td className="px-4 py-3 text-ink-600">{a.purchasedAt ? formatDateTime(a.purchasedAt, event.timezone) : "—"}</td>
                    <td className="px-4 py-3">
                      {a.status === "void" ? (
                        <Badge tone="danger">Void</Badge>
                      ) : a.checkedInAt ? (
                        <Badge tone="success">{event.format === "online" ? "Joined" : "In"} · {formatDateTime(a.checkedInAt, event.timezone).split(" · ")[1]}</Badge>
                      ) : (
                        <Badge>{event.format === "online" ? "Not joined" : "Not arrived"}</Badge>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
