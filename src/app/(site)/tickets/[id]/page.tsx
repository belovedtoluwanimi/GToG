import type { Metadata } from "next";
import Link from "next/link";
import { CalendarClock, ChevronLeft, ChevronRight, Laptop, MapPin, ShieldCheck, Sun, Video, Wifi } from "lucide-react";
import { getDb } from "@/lib/db";
import { getAuthSessionId, requireUser } from "@/lib/auth/session";
import { getDeviceKey } from "@/lib/auth/device";
import { getUserTicket, ticketQrSvg } from "@/lib/services/tickets";
import { accessOpensAt, getLobbyState, lobbyKey, type LobbyState } from "@/lib/services/access";
import { logoutAction } from "@/lib/actions/auth";
import { formatDate, formatTimeRange, formatDateTime, formatTime } from "@/lib/dates";
import { formatTicketCode } from "@/lib/auth/tokens";
import { LogoMark } from "@/components/brand/Logo";
import { CopyButton } from "@/components/ui/CopyButton";
import { buttonClass } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import { nowMs } from "@/lib/clock";
import { Countdown, LobbyPulse } from "@/components/tickets/LobbyPulse";

export const metadata: Metadata = { title: "Ticket", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function TicketPage({ params }: PageProps<"/tickets/[id]">) {
  const { id } = await params;
  const user = await requireUser();
  const db = getDb();
  const data = await getUserTicket(db, user.id, id);
  if (!data) return <NotYourTicket email={user.email} />;
  const { ticket, event, typeName, typeDescription, organizerName, orderReference, siblings } = data;

  const online = event.format === "online";
  const ended = event.endsAt.getTime() <= nowMs();
  // Online tickets stay usable after the first join (people drop out and rejoin), so "used" only applies at the door.
  const state = ticket.status === "void" ? "void" : ended ? "ended" : online ? "join" : ticket.checkedInAt ? "used" : "valid";
  const qr = state === "valid" ? await ticketQrSvg(ticket.code) : null;
  const now = nowMs();
  const lobby = state === "join" ? await getLobbyState(db, { userId: user.id, authSessionId: await getAuthSessionId(), deviceKey: await getDeviceKey(), ticketId: ticket.id, now: new Date(now) }) : null;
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
            {state === "join" && lobby ? (
              <Lobby
                ticketId={ticket.id}
                lobby={lobby}
                event={event}
                serverNow={now}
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
                      ? online
                        ? "This ticket was cancelled, so it can't be used to join."
                        : "This ticket was cancelled and won't be accepted at the door."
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
                        Online
                        {event.onlineVenue === "room" ? (
                          <span className="text-ink-500"> · Grove room</span>
                        ) : linkHost(event.onlineUrl) ? (
                          <span className="text-ink-500"> · via {linkHost(event.onlineUrl)}</span>
                        ) : null}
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
            ? "Your ticket only opens for your account, on one device at a time. Forwarding this page or link won't let anyone else in."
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

const JOIN_BUTTON =
  "inline-flex w-full items-center justify-center gap-2 rounded-md px-5 py-3.5 text-base font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-grove-500 focus-visible:ring-offset-2";

/**
 * "Join event" is a POST: joining locks the ticket to this device for the whole event, so it
 * must never happen on a prefetch, a link click from another site or a GET. External links open in a new
 * tab so the lobby (and its heartbeat) stays open here; a Grove room opens in this tab.
 */
function JoinForm({ ticketId, label, newTab = true, tone = "primary" }: { ticketId: string; label: string; newTab?: boolean; tone?: "primary" | "secondary" }) {
  return (
    <form method="post" action={`/tickets/${ticketId}/join`} target={newTab ? "_blank" : undefined} className="mt-5">
      <button
        type="submit"
        className={cn(
          JOIN_BUTTON,
          tone === "primary" ? "bg-grove-700 text-ivory-50 hover:bg-grove-800" : "border border-ivory-400 bg-ivory-50 text-ink-900 hover:border-ink-400",
        )}
      >
        {label}
      </button>
    </form>
  );
}

function LobbyStatus({ phase }: { phase: "upcoming" | "doors" | "live" }) {
  const label = phase === "live" ? "Live now" : phase === "doors" ? "Doors open" : "Upcoming";
  return (
    <p className="flex justify-center">
      <span
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium",
          phase === "live" ? "bg-danger-50 text-danger-700" : phase === "doors" ? "bg-grove-50 text-grove-700" : "bg-ivory-200 text-ink-600",
        )}
      >
        {phase === "live" ? <span className="size-1.5 animate-pulse rounded-full bg-danger-600" aria-hidden /> : null}
        {label}
      </span>
    </p>
  );
}

/** The online event lobby: everything here is decided server-side by getLobbyState. */
function Lobby({
  ticketId,
  lobby,
  event,
  serverNow,
  joinedLabel,
}: {
  ticketId: string;
  lobby: LobbyState;
  event: { startsAt: Date; endsAt: Date; timezone: string; onlineVenue: "room" | "link" };
  serverNow: number;
  joinedLabel: string | null;
}) {
  const room = event.onlineVenue === "room";
  const opensAt = accessOpensAt(event).getTime();
  const startsAt = event.startsAt.getTime();
  const phase = serverNow >= startsAt ? "live" : serverNow >= opensAt ? "doors" : "upcoming";
  // The next moment this lobby changes on its own.
  const refreshAt = serverNow < opensAt ? opensAt : serverNow < startsAt ? startsAt : event.endsAt.getTime();
  const startTime = formatTime(event.startsAt, event.timezone, true);
  const pulse = (
    <LobbyPulse ticketId={ticketId} state={lobbyKey(lobby)} refreshAt={refreshAt} serverNow={serverNow} heartbeat={lobby.kind !== "denied"} />
  );

  if (lobby.kind === "denied") {
    if (lobby.reason === "not_open") {
      return (
        <div className="text-center">
          {pulse}
          <LobbyStatus phase="upcoming" />
          <div className="mx-auto mt-4 flex size-16 items-center justify-center rounded-full bg-grove-50 text-grove-700">
            <CalendarClock className="size-7" aria-hidden />
          </div>
          <p className="mt-4 font-display text-xl font-semibold">Your ticket is valid.</p>
          <p className="mt-1.5 text-sm text-ink-500">
            The event begins at {startTime} on {formatDate(event.startsAt, event.timezone, "short")}.
          </p>
          <p className="mt-5 rounded-lg bg-ivory-200 px-4 py-3 text-sm">
            Event access opens in <Countdown target={opensAt} serverNow={serverNow} />
          </p>
          <p className="mt-3 text-xs leading-relaxed text-ink-500">
            Come back here from {formatTime(new Date(opensAt), event.timezone)}. You&apos;ll join with this account: no codes needed.
          </p>
        </div>
      );
    }
    const copy: Partial<Record<typeof lobby.reason, [string, string]>> = {
      no_link: ["Link coming soon", "The organizer hasn't shared the joining link yet. We'll email you as soon as they do."],
      unpaid: ["Payment not confirmed", "This ticket's order isn't paid, so it can't be used to join yet."],
      void: ["Ticket void", "This ticket was cancelled, so it can't be used to join."],
      ended: ["Event ended", "This event has ended."],
    };
    const [title, body] = copy[lobby.reason] ?? ["Access unavailable", "This ticket can't be used to join right now."];
    return (
      <div className="rounded-lg bg-ivory-200 px-5 py-8 text-center">
        <p className="font-display text-xl font-semibold">{title}</p>
        <p className="mt-1.5 text-sm text-ink-500">{body}</p>
      </div>
    );
  }

  if (lobby.kind === "active_elsewhere") {
    return (
      <div className="text-center">
        {pulse}
        <LobbyStatus phase={phase} />
        <div className="mx-auto mt-4 flex size-16 items-center justify-center rounded-full bg-zest-300 text-ink-900">
          <Laptop className="size-7" aria-hidden />
        </div>
        <p className="mt-4 font-display text-xl font-semibold">Ticket in use on another device</p>
        <p className="mt-1.5 text-sm text-ink-500">
          This ticket was used to join on {lobby.device ?? "another device"}. Each ticket works on one device only, for the
          whole event, so it can&apos;t be opened here.
        </p>
        <p className="mt-3 text-xs leading-relaxed text-ink-500">
          If that was you and you can no longer use that device, contact the organizer to reset your ticket.
        </p>
      </div>
    );
  }

  const here = lobby.kind === "active_here";
  return (
    <div className="text-center">
      {pulse}
      <LobbyStatus phase={phase} />
      <div className="mx-auto mt-4 flex size-16 items-center justify-center rounded-full bg-grove-50 text-grove-700">
        {here ? <Video className="size-7" aria-hidden /> : <ShieldCheck className="size-7" aria-hidden />}
      </div>
      <p className="mt-4 font-display text-xl font-semibold">{here ? "You're in." : "You're verified."}</p>
      <p className="mt-1.5 text-sm text-ink-500">
        {here ? (
          "Your event session is active on this device."
        ) : phase === "live" ? (
          "The event is live. Join now."
        ) : (
          <>
            Doors are open. The event starts in <Countdown target={startsAt} serverNow={serverNow} />.
          </>
        )}
      </p>
      {lobby.kind === "ready" && lobby.endedHere === "revoked" ? (
        <p className="mt-3 rounded-md bg-ivory-200 px-3 py-2 text-xs text-ink-600">The organizer ended your previous session. You can join again.</p>
      ) : null}
      <JoinForm
        ticketId={ticketId}
        newTab={!room}
        label={here && room ? "Enter the room" : here || joinedLabel ? "Rejoin event" : phase === "live" ? "Join live event" : "Join event"}
      />
      <p className="mt-3 text-xs leading-relaxed text-ink-500">
        {joinedLabel
          ? `You first joined ${joinedLabel}. You can rejoin until the event ends.`
          : room
            ? `Starts ${startTime}. The event room opens right here, on this device only.`
            : `Starts ${startTime}. Opens in a new tab.`}
      </p>
    </div>
  );
}

/**
 * Shown for a ticket that isn't on the signed-in account, which includes tickets that don't exist:
 * one answer for both, so the page can't be used to probe ticket ids or learn about their owners.
 */
function NotYourTicket({ email }: { email: string }) {
  return (
    <div className="flex flex-1 flex-col bg-ink-900">
      <div className="container-page max-w-md py-12">
        <div className="rounded-xl bg-ivory-50 px-6 py-8 text-center text-ink-900 shadow-pop animate-fade-up">
          <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-ivory-200 text-ink-700">
            <ShieldCheck className="size-6" aria-hidden />
          </div>
          <h1 className="mt-4 text-2xl font-semibold">This ticket isn&apos;t on your account</h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-600">
            Tickets only open for the account that holds them, so a forwarded ticket or event link won&apos;t work for anyone else. Please sign in with the
            account used to get your ticket.
          </p>
          <p className="mt-4 text-sm text-ink-500">
            You&apos;re signed in as <span className="font-medium text-ink-900">{email}</span>.
          </p>
          <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Link href="/tickets" className={buttonClass("primary")}>
              My tickets
            </Link>
            <form action={logoutAction}>
              <button type="submit" className={buttonClass("secondary", "md", "w-full")}>
                Sign out
              </button>
            </form>
          </div>
        </div>
      </div>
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
