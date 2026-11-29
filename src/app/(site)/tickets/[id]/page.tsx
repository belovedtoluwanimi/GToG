import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ChevronRight, MapPin, Sun, Video, Wifi } from "lucide-react";
import { getDb } from "@/lib/db";
import { requireUser } from "@/lib/auth/session";
import { getUserTicket, ticketQrSvg } from "@/lib/services/tickets";
import { formatDate, formatTimeRange, formatDateTime } from "@/lib/dates";
import { formatTicketCode } from "@/lib/auth/tokens";
import { LogoMark } from "@/components/brand/Logo";
import { CopyButton } from "@/components/ui/CopyButton";
import { cn } from "@/lib/cn";
import { nowMs } from "@/lib/clock";

export const metadata: Metadata = { title: "Ticket", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function TicketPage({ params }: PageProps<"/tickets/[id]">) {
  const { id } = await params;
  const user = await requireUser();
  const data = await getUserTicket(getDb(), user.id, id);
  if (!data) notFound();
  const { ticket, event, typeName, typeDescription, organizerName, orderReference, siblings } = data;

  const online = event.format === "online";
  const ended = event.endsAt.getTime() < nowMs();
  // Online tickets stay usable after the first join (people drop out and rejoin), so "used" only applies at the door.
  const state = ticket.status === "void" ? "void" : ended ? "ended" : online ? "join" : ticket.checkedInAt ? "used" : "valid";
  const qr = state === "valid" ? await ticketQrSvg(ticket.code) : null;
  const index = siblings.indexOf(ticket.id);
  const prev = index > 0 ? siblings[index - 1] : null;
  const next = index < siblings.length - 1 ? siblings[index + 1] : null;

  return (
    <div className="flex flex-1 flex-col bg-ink-900 [--perforation-bg:var(--color-ink-900)]">
      <div className="container-page max-w-md py-8 md:py-12">
        <div className="mb-5 flex items-center justify-between text-sm text-ink-300">
          <Link href="/tickets" className="inline-flex items-center gap-1 rounded-sm hover:text-white">
            <ChevronLeft className="size-4" aria-hidden /> My tickets
          </Link>
          {siblings.length > 1 ? (
            <nav aria-label="Tickets in this order" className="flex items-center gap-1">
              <SiblingLink id={prev} label="Previous ticket">
                <ChevronLeft className="size-4" />
              </SiblingLink>
              <span className="tabular-nums">
                {index + 1} of {siblings.length}
              </span>
              <SiblingLink id={next} label="Next ticket">
                <ChevronRight className="size-4" />
              </SiblingLink>
            </nav>
          ) : null}
        </div>

        <article className="overflow-hidden rounded-xl bg-ivory-50 text-ink-900 shadow-pop animate-fade-up" aria-label={`Ticket for ${event.title}`}>
          <div className="bg-grove-700 px-6 pb-6 pt-5 text-ivory-50">
            <div className="flex items-center justify-between">
              <LogoMark tone="dark" className="size-7" />
              <span className="eyebrow text-[0.625rem] text-zest-400">{typeName}</span>
            </div>
            <h1 className="mt-6 text-[1.75rem] font-semibold leading-tight">{event.title}</h1>
            <p className="mt-2 text-sm text-grove-100">{formatDate(event.startsAt, event.timezone)}</p>
            <p className="text-sm text-grove-100">{formatTimeRange(event.startsAt, event.endsAt, event.timezone)}</p>
          </div>

          <div className="perforation" />

          <div className="px-6 py-7">
            {state === "join" ? (
              <JoinPanel
                ticketId={ticket.id}
                hasLink={Boolean(event.onlineUrl)}
                startsLabel={formatDateTime(event.startsAt, event.timezone)}
                joinedLabel={ticket.checkedInAt ? formatDateTime(ticket.checkedInAt, event.timezone) : null}
              />
            ) : state === "valid" && qr ? (
              <div className="text-center">
                <div
                  className="mx-auto aspect-square w-full max-w-[15rem] animate-pop [&_svg]:size-full"
                  role="img"
                  aria-label={`QR code for ticket ${formatTicketCode(ticket.code)}`}
                  dangerouslySetInnerHTML={{ __html: qr }}
                />
                <p className="mt-4 inline-flex items-center gap-1.5 text-xs text-ink-500">
                  <Sun className="size-3.5" aria-hidden /> Turn your screen brightness up at the door
                </p>
              </div>
            ) : (
              <div
                className={cn(
                  "rounded-lg px-5 py-8 text-center",
                  state === "used" && "bg-ivory-200",
                  state === "void" && "bg-danger-50 text-danger-700",
                  state === "ended" && "bg-ivory-200",
                )}
              >
                <p className="font-display text-xl font-semibold">
                  {state === "used" ? "Checked in" : state === "void" ? "Ticket void" : "Event ended"}
                </p>
                <p className="mt-1.5 text-sm text-ink-500">
                  {state === "used"
                    ? `Admitted ${formatDateTime(ticket.checkedInAt!, event.timezone)}. This code can't be used again.`
                    : state === "void"
                      ? "This ticket was cancelled and won't be accepted at the door."
                      : "This ticket is no longer valid for entry."}
                </p>
              </div>
            )}

            <dl className="mt-7 grid grid-cols-2 gap-x-4 gap-y-4 border-t border-ivory-300 pt-5 text-sm">
              <div>
                <dt className="text-xs text-ink-500">Holder</dt>
                <dd className="mt-0.5 font-medium">{ticket.holderName}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-500">Ticket</dt>
                <dd className="mt-0.5 font-medium">{typeName}</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-xs text-ink-500">Code</dt>
                <dd className="mt-0.5 flex items-center justify-between gap-2">
                  <span className="font-mono text-base tracking-wider">{formatTicketCode(ticket.code)}</span>
                  <CopyButton value={formatTicketCode(ticket.code)} />
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-xs text-ink-500">{online ? "Where" : "Venue"}</dt>
                <dd className="mt-0.5">
                  {online ? (
                    <span className="inline-flex items-center gap-1.5">
                      <Wifi className="size-3.5 shrink-0 text-ink-400" aria-hidden />
                      <span>
                        Online{linkHost(event.onlineUrl) ? <span className="text-ink-500"> · via {linkHost(event.onlineUrl)}</span> : null}
                      </span>
                    </span>
                  ) : (
                    <span className="flex gap-1.5">
                      <MapPin className="mt-0.5 size-3.5 shrink-0 text-ink-400" aria-hidden />
                      <span>
                        <span className="font-medium">{event.venueName}</span>
                        <span className="block text-ink-500">{[event.address, event.city].filter(Boolean).join(", ")}</span>
                      </span>
                    </span>
                  )}
                </dd>
              </div>
            </dl>
          </div>
          <div className="flex items-center justify-between border-t border-dashed border-ivory-300 bg-ivory-100 px-6 py-3 text-xs text-ink-500">
            <span>Hosted by {organizerName}</span>
            <span className="font-mono">{orderReference}</span>
          </div>
        </article>

        {typeDescription ? <p className="mt-5 text-center text-sm text-ink-300">{typeDescription}</p> : null}
        <p className="mt-6 text-center text-xs leading-relaxed text-ink-400">
          {online
            ? "This ticket is for you. Don't share your ticket or the joining link: each ticket admits one person."
            : "One code admits one person, once. Don't share screenshots: whoever scans first gets in."}
        </p>
        <div className="mt-4 text-center">
          <Link href={`/events/${event.slug}`} className="text-sm font-medium text-grove-300 hover:text-grove-200">
            Event details
          </Link>
        </div>
      </div>
    </div>
  );
}

/** "zoom.us" from "https://us02web.zoom.us/j/123", so holders know where they're going without exposing the link. */
function linkHost(url: string | null): string | null {
  if (!url) return null;
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    const parts = host.split(".");
    return parts.length > 2 && !/^(co|com|org|gov|ac)$/.test(parts[parts.length - 2]) ? parts.slice(-2).join(".") : host;
  } catch {
    return null;
  }
}

function JoinPanel({ ticketId, hasLink, startsLabel, joinedLabel }: { ticketId: string; hasLink: boolean; startsLabel: string; joinedLabel: string | null }) {
  if (!hasLink) {
    return (
      <div className="rounded-lg bg-ivory-200 px-5 py-8 text-center">
        <p className="font-display text-xl font-semibold">Link coming soon</p>
        <p className="mt-1.5 text-sm text-ink-500">The organizer hasn&apos;t shared the joining link yet. We&apos;ll email you as soon as they do.</p>
      </div>
    );
  }
  return (
    <div className="text-center">
      <div className="mx-auto flex size-16 items-center justify-center rounded-full bg-grove-50 text-grove-700">
        <Video className="size-7" aria-hidden />
      </div>
      {/* A plain <a>, not <Link>: joining records attendance, so it must never be prefetched. */}
      <a
        href={`/tickets/${ticketId}/join`}
        target="_blank"
        rel="noopener"
        className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-md bg-grove-700 px-5 py-3.5 text-base font-semibold text-ivory-50 transition-colors hover:bg-grove-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-grove-500 focus-visible:ring-offset-2"
      >
        {joinedLabel ? "Rejoin event" : "Join event"}
      </a>
      <p className="mt-3 text-xs leading-relaxed text-ink-500">
        {joinedLabel ? `You joined ${joinedLabel}. You can rejoin until the event ends.` : `Starts ${startsLabel}. Come back here when it's time to join.`}
      </p>
    </div>
  );
}

function SiblingLink({ id, label, children }: { id: string | null; label: string; children: React.ReactNode }) {
  if (!id) {
    return (
      <span className="flex size-8 items-center justify-center opacity-30" aria-hidden>
        {children}
      </span>
    );
  }
  return (
    <Link href={`/tickets/${id}`} aria-label={label} className="flex size-8 items-center justify-center rounded-md hover:bg-white/10 hover:text-white">
      {children}
    </Link>
  );
}
