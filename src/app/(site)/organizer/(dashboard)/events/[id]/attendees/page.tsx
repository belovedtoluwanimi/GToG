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
import { getAccessOverview, type AccessActivity } from "@/lib/services/access";
import { endAccessSessionAction, restoreTicketAccessAction, revokeTicketAccessAction } from "@/lib/actions/organizer";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Stat } from "@/components/ui/Card";
import { Ban, LogOut, RotateCcw } from "lucide-react";

export const metadata: Metadata = { title: "Attendees", robots: { index: false } };

export default async function AttendeesPage({ params, searchParams }: PageProps<"/organizer/events/[id]/attendees">) {
  const { id } = await params;
  const q = (await searchParams).q;
  const term = typeof q === "string" ? q : "";
  const user = await requireOrganizer();
  const { event, attendees } = await orNotFound(listAttendees(getDb(), user.id, id, term));
  const checkedIn = attendees.filter((a) => a.checkedInAt).length;
  const online = event.format === "online";
  const access = online ? await getAccessOverview(getDb(), user.id, id) : null;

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

        {access ? (
          <dl className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Tickets" value={attendees.filter((a) => a.status === "valid").length} hint={`${checkedIn} joined at least once`} />
            <Stat label="Active sessions" value={access.stats.activeSessions} hint="Seen in the last 15 minutes" />
            <Stat label="Ended sessions" value={access.stats.endedSessions} hint="Ended by you, or moved to another device" />
            <Stat
              label="Access alerts"
              value={access.stats.multipleDevice + access.stats.denied}
              hint={`${access.stats.multipleDevice} second-device · ${access.stats.denied} refused`}
            />
          </dl>
        ) : null}

        {attendees.length === 0 ? (
          <EmptyState
            className="mt-6"
            title={term ? "No matching attendees" : "No attendees yet"}
            description={term ? "Try a different name, email or code." : "Everyone who gets a ticket will be listed here."}
          />
        ) : (
          <div className="relative mt-6 overflow-x-auto rounded-lg border border-ivory-300 bg-ivory-50">
            <table className={cn("w-full text-sm", online ? "min-w-[60rem]" : "min-w-[46rem]")}>
              <thead className="border-b border-ivory-300 text-left text-xs text-ink-500">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">Attendee</th>
                  <th scope="col" className="px-4 py-3 font-medium">Ticket</th>
                  <th scope="col" className="px-4 py-3 font-medium">Code</th>
                  <th scope="col" className="px-4 py-3 font-medium">Purchased</th>
                  <th scope="col" className="px-4 py-3 font-medium">Status</th>
                  {access ? (
                    <>
                      <th scope="col" className="px-4 py-3 font-medium">Session</th>
                      <th scope="col" className="px-4 py-3 text-right font-medium">
                        <span className="sr-only">Access actions</span>
                      </th>
                    </>
                  ) : null}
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
                    {access ? <AccessCells eventId={event.id} ticketId={a.id} holder={a.holderName} void={a.status === "void"} timezone={event.timezone} access={access} /> : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {access ? <AccessActivityList items={access.recent} timezone={event.timezone} /> : null}
      </div>
    </>
  );
}

type Overview = Awaited<ReturnType<typeof getAccessOverview>>;

function AccessCells({ eventId, ticketId, holder, void: isVoid, timezone, access }: { eventId: string; ticketId: string; holder: string; void: boolean; timezone: string; access: Overview }) {
  const session = access.sessionsByTicket.get(ticketId);
  const lastJoined = access.lastJoinedByTicket.get(ticketId);
  const fields = { eventId, ticketId };
  const time = (d: Date) => formatDateTime(d, timezone).split(" · ")[1];
  return (
    <>
      <td className="px-4 py-3 text-xs text-ink-600">
        {session ? (
          <>
            {session.live ? (
              <Badge tone="live" dot>
                Active
              </Badge>
            ) : (
              <p className="font-medium text-ink-700">Locked to device</p>
            )}
            <p className="mt-1">
              {session.device ?? "Unknown device"} · seen {time(session.lastSeen)}
            </p>
          </>
        ) : lastJoined ? (
          <p>Last joined {formatDateTime(lastJoined, timezone)}</p>
        ) : (
          <p className="text-ink-400">—</p>
        )}
      </td>
      <td className="px-4 py-3">
        <div className="flex justify-end gap-2">
          {session && !isVoid ? (
            <ConfirmDialog
              trigger={{ label: "Reset device", icon: <LogOut className="size-4" aria-hidden />, className: "h-8 px-2.5 text-xs" }}
              title={`Reset ${holder}'s device?`}
              description="Their ticket is released from the device it's locked to, so they can join from a different one (for example after losing their phone). The first device they join from next becomes the locked one. It can't disconnect them from a meeting they're already in."
              confirmLabel="Reset device"
              action={endAccessSessionAction}
              hiddenFields={fields}
            />
          ) : null}
          {isVoid ? (
            <ConfirmDialog
              trigger={{ label: "Restore", icon: <RotateCcw className="size-4" aria-hidden />, className: "h-8 px-2.5 text-xs" }}
              title={`Restore ${holder}'s ticket?`}
              description="The ticket becomes valid again and they can join from it."
              confirmLabel="Restore access"
              variant="primary"
              action={restoreTicketAccessAction}
              hiddenFields={fields}
            />
          ) : (
            <ConfirmDialog
              trigger={{ label: "Revoke", icon: <Ban className="size-4" aria-hidden />, className: "h-8 px-2.5 text-xs" }}
              title={`Revoke ${holder}'s access?`}
              description="The ticket becomes void, any active session ends, and they can no longer join. You can restore it later. This doesn't refund the order."
              confirmLabel="Revoke access"
              action={revokeTicketAccessAction}
              hiddenFields={fields}
            />
          )}
        </div>
      </td>
    </>
  );
}

const ACTIVITY: Record<AccessActivity["type"], (detail: string | null) => string> = {
  access_granted: () => "Joined",
  session_created: () => "Started a session",
  session_expired: () => "Session expired",
  session_revoked: (d) => (d === "by_organizer" ? "Device reset by organizer" : d === "replaced" ? "Session moved to another device" : "Session ended"),
  multiple_session_detected: (d) => (d === "blocked" ? "Blocked: tried to join from a second device" : "Continued on a second device"),
  access_denied: (d) =>
    d === "not_owner" ? "Another account tried to use this ticket" : d === "signed_out" ? "Refused: signed out" : `Refused${d ? ` (${d.replace(/_/g, " ")})` : ""}`,
  access_revoked: () => "Access revoked by organizer",
  access_restored: () => "Access restored by organizer",
};

function AccessActivityList({ items, timezone }: { items: AccessActivity[]; timezone: string }) {
  return (
    <section className="mt-10" aria-labelledby="access-activity">
      <h2 id="access-activity" className="text-lg font-semibold">
        Access activity
      </h2>
      <p className="mt-1 text-sm text-ink-500">Sessions, second-device attempts and refused access for this event.</p>
      {items.length === 0 ? (
        <EmptyState className="mt-4" title="No activity yet" description="When attendees join, it shows up here." />
      ) : (
        <ul className="mt-4 divide-y divide-ivory-300 rounded-lg border border-ivory-300 bg-ivory-50 text-sm">
          {items.map((i) => {
            const alert = i.type === "access_denied" || i.type === "multiple_session_detected" || i.type === "access_revoked";
            return (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3">
                <span className="min-w-0">
                  <span className="font-medium">{i.holderName ?? "Ticket"}</span>
                  <span className={cn("ml-2", alert ? "text-warn-600" : "text-ink-600")}>{ACTIVITY[i.type](i.detail)}</span>
                </span>
                <span className="text-xs tabular-nums text-ink-500">{formatDateTime(i.createdAt, timezone)}</span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
