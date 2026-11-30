"use client";

import "@livekit/components-styles";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { DisconnectReason, type Participant } from "livekit-client";
import {
  LiveKitRoom,
  VideoConference,
  useDataChannel,
  useLocalParticipantPermissions,
  useParticipants,
  useRoomContext,
} from "@livekit/components-react";
import { ChevronLeft, Hand, Loader2, Mic, MicOff, ShieldAlert, UserMinus, Users, X } from "lucide-react";
import { roomCloseAction, roomRemoveAction, roomSetSpeakerAction } from "@/lib/actions/organizer";
import { cn } from "@/lib/cn";

type Pass = { serverUrl: string; token: string; role: "host" | "attendee"; style: "webinar" | "meeting"; endsAt: string };

type Phase =
  | { kind: "loading" }
  | { kind: "error"; message: string; retry: boolean }
  | { kind: "connected"; pass: Pass }
  | { kind: "left"; message: string; retry: boolean };

const PASS_ERRORS: Record<string, [string, boolean]> = {
  not_here: ["This ticket is open on another device, or you haven't joined from your ticket yet. Go back and press Join event.", false],
  active_elsewhere: ["This ticket is in use on another device.", false],
  not_open: ["The room isn't open yet. It opens an hour before the start.", false],
  ended: ["This event has ended.", false],
  closed: ["The host has closed the room for now.", true],
  void: ["This ticket was cancelled.", false],
  unpaid: ["This ticket's order isn't paid.", false],
  not_room: ["This event doesn't use a Grove room.", false],
  unavailable: ["Grove rooms aren't available right now.", true],
  signed_out: ["Your session has ended. Sign in again.", false],
  unauthorized: ["Your session has ended. Sign in again.", false],
  forbidden: ["This ticket isn't on your account.", false],
  rate_limited: ["Too many attempts. Wait a minute and try again.", true],
};

const HAND_TOPIC = "hand";
const encoder = new TextEncoder();
const decoder = new TextDecoder();

/**
 * The Grove room. Fetches a fresh pass from `passUrl` every time it connects; the pass never appears in
 * the page or the URL. Ends the call at the event's end time.
 */
export default function EventRoom({ passUrl, eventId, title, backHref, backLabel }: { passUrl: string; eventId: string; title: string; backHref: string; backLabel: string }) {
  const [phase, setPhase] = useState<Phase>({ kind: "loading" });

  const connect = useCallback(async () => {
    setPhase({ kind: "loading" });
    try {
      const res = await fetch(passUrl, { method: "POST", cache: "no-store" });
      const body = (await res.json().catch(() => ({}))) as { pass?: Pass; error?: string };
      if (body.pass) return setPhase({ kind: "connected", pass: body.pass });
      const [message, retry] = PASS_ERRORS[body.error ?? ""] ?? ["Couldn't open the room. Try again.", true];
      setPhase({ kind: "error", message, retry });
    } catch {
      setPhase({ kind: "error", message: "You seem to be offline. Check your connection and try again.", retry: true });
    }
  }, [passUrl]);

  useEffect(() => {
    // Fetch the pass once on mount; later reconnects go through the retry buttons.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void connect();
  }, [connect]);

  const onDisconnected = useCallback((reason?: DisconnectReason) => {
    const map: Partial<Record<DisconnectReason, [string, boolean]>> = {
      [DisconnectReason.CLIENT_INITIATED]: ["You left the room.", true],
      [DisconnectReason.DUPLICATE_IDENTITY]: ["This ticket was opened in another window, so this one was closed.", true],
      [DisconnectReason.PARTICIPANT_REMOVED]: ["The host removed you from the room.", true],
      [DisconnectReason.ROOM_DELETED]: ["The host ended the room.", true],
    };
    const [message, retry] = (reason !== undefined && map[reason]) || ["You were disconnected.", true];
    setPhase({ kind: "left", message, retry });
  }, []);

  return (
    <div className="flex h-dvh flex-col bg-ink-950 text-ivory-100">
      <header className="flex items-center gap-3 border-b border-white/10 px-4 py-2.5">
        <Link href={backHref} className="inline-flex items-center gap-1 rounded-sm text-sm text-ivory-200/80 hover:text-ivory-50">
          <ChevronLeft className="size-4" aria-hidden /> {backLabel}
        </Link>
        <p className="min-w-0 flex-1 truncate text-center font-display text-sm font-semibold">{title}</p>
        <span className="w-16" aria-hidden />
      </header>

      {phase.kind === "connected" ? (
        <LiveKitRoom
          serverUrl={phase.pass.serverUrl}
          token={phase.pass.token}
          connect
          audio={false}
          video={false}
          onDisconnected={onDisconnected}
          onError={() => setPhase({ kind: "error", message: "Couldn't connect to the room. Check your connection and try again.", retry: true })}
          data-lk-theme="default"
          className="flex min-h-0 flex-1"
        >
          <InRoom pass={phase.pass} eventId={eventId} backHref={backHref} />
        </LiveKitRoom>
      ) : (
        <div className="flex flex-1 items-center justify-center p-6">
          <div className="max-w-sm text-center" role="status" aria-live="polite">
            {phase.kind === "loading" ? (
              <>
                <Loader2 className="mx-auto size-8 animate-spin text-ivory-200/70" aria-hidden />
                <p className="mt-3 text-sm text-ivory-200/80">Opening the room…</p>
              </>
            ) : (
              <>
                <p className="font-display text-lg font-semibold">{phase.message}</p>
                <div className="mt-5 flex justify-center gap-2">
                  {phase.retry ? (
                    <button type="button" onClick={() => void connect()} className="rounded-md bg-grove-600 px-4 py-2 text-sm font-semibold text-white hover:bg-grove-700">
                      {phase.kind === "left" ? "Rejoin" : "Try again"}
                    </button>
                  ) : null}
                  <Link href={backHref} className="rounded-md border border-white/20 px-4 py-2 text-sm font-semibold hover:border-white/40">
                    Back
                  </Link>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function InRoom({ pass, eventId, backHref }: { pass: Pass; eventId: string; backHref: string }) {
  const room = useRoomContext();
  const [panel, setPanel] = useState(false);
  const [hands, setHands] = useState<Set<string>>(new Set());

  // The call ends with the event. The server won't issue new passes after that either.
  useEffect(() => {
    const wait = new Date(pass.endsAt).getTime() - Date.now();
    if (wait > 2 ** 31 - 1) return;
    const id = setTimeout(() => void room.disconnect(), Math.max(wait, 0));
    return () => clearTimeout(id);
  }, [pass.endsAt, room]);

  const { send } = useDataChannel(HAND_TOPIC, (msg) => {
    if (pass.role !== "host" || !msg.from) return;
    const identity = msg.from.identity;
    const up = decoder.decode(msg.payload) === "up";
    setHands((prev) => {
      const next = new Set(prev);
      if (up) next.add(identity);
      else next.delete(identity);
      return next;
    });
  });

  return (
    <div className="relative flex min-h-0 flex-1">
      <div className="min-w-0 flex-1">
        <VideoConference />
      </div>

      <div className="pointer-events-none absolute left-3 top-3 z-10 flex gap-2">
        {pass.role === "host" ? (
          <button
            type="button"
            onClick={() => setPanel((v) => !v)}
            className="pointer-events-auto inline-flex items-center gap-1.5 rounded-md bg-white/10 px-3 py-1.5 text-xs font-semibold backdrop-blur hover:bg-white/20"
            aria-expanded={panel}
          >
            <Users className="size-4" aria-hidden /> Attendees
            {hands.size > 0 ? <span className="rounded-full bg-zest-300 px-1.5 text-ink-900">{hands.size}</span> : null}
          </button>
        ) : pass.style === "webinar" ? (
          <RaiseHand send={send} />
        ) : null}
      </div>

      {pass.role === "host" && panel ? (
        <HostPanel eventId={eventId} style={pass.style} hands={hands} onClose={() => setPanel(false)} backHref={backHref} />
      ) : null}
    </div>
  );
}

function RaiseHand({ send }: { send: (payload: Uint8Array, options: { reliable?: boolean; topic?: string }) => Promise<void> }) {
  const permissions = useLocalParticipantPermissions();
  const [up, setUp] = useState(false);
  const canSpeak = Boolean(permissions?.canPublish);

  // Once the host lets them speak, the hand comes down by itself.
  useEffect(() => {
    if (canSpeak && up) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setUp(false);
      void send(encoder.encode("down"), { reliable: true, topic: HAND_TOPIC });
    }
  }, [canSpeak, up, send]);

  if (canSpeak) {
    return <p className="rounded-md bg-grove-600 px-3 py-1.5 text-xs font-semibold text-white">You can speak now. Use the mic and camera buttons below.</p>;
  }
  return (
    <button
      type="button"
      onClick={() => {
        const next = !up;
        setUp(next);
        void send(encoder.encode(next ? "up" : "down"), { reliable: true, topic: HAND_TOPIC });
      }}
      aria-pressed={up}
      className={cn(
        "pointer-events-auto inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold backdrop-blur",
        up ? "bg-zest-300 text-ink-900" : "bg-white/10 hover:bg-white/20",
      )}
    >
      <Hand className="size-4" aria-hidden /> {up ? "Lower hand" : "Raise hand"}
    </button>
  );
}

function HostPanel({ eventId, style, hands, onClose, backHref }: { eventId: string; style: "webinar" | "meeting"; hands: Set<string>; onClose: () => void; backHref: string }) {
  const participants = useParticipants();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const attendees = useMemo(
    () =>
      participants
        .filter((p) => p.identity.startsWith("ticket:"))
        .sort((a, b) => Number(hands.has(b.identity)) - Number(hands.has(a.identity)) || (a.name ?? "").localeCompare(b.name ?? "")),
    [participants, hands],
  );

  async function run(key: string, fn: () => Promise<{ ok: boolean; error?: string }>) {
    setBusy(key);
    setError(null);
    const res = await fn();
    if (!res.ok) setError(res.error ?? "That didn't work.");
    setBusy(null);
  }

  return (
    <aside className="absolute inset-y-0 right-0 z-20 flex w-full max-w-xs flex-col border-l border-white/10 bg-ink-950/95 backdrop-blur" aria-label="Attendees">
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
        <p className="font-display text-sm font-semibold">Attendees · {attendees.length}</p>
        <button type="button" onClick={onClose} className="rounded-sm p-1 hover:bg-white/10" aria-label="Close attendees">
          <X className="size-4" aria-hidden />
        </button>
      </div>
      {error ? <p className="border-b border-white/10 bg-danger-600/20 px-4 py-2 text-xs">{error}</p> : null}
      <ul className="min-h-0 flex-1 divide-y divide-white/5 overflow-y-auto">
        {attendees.length === 0 ? <li className="px-4 py-6 text-center text-xs text-ivory-200/60">No attendees in the room yet.</li> : null}
        {attendees.map((p) => (
          <AttendeeRow key={p.identity} p={p} eventId={eventId} style={style} hand={hands.has(p.identity)} busy={busy} run={run} />
        ))}
      </ul>
      <div className="border-t border-white/10 p-4">
        <button
          type="button"
          disabled={busy !== null}
          onClick={() => {
            if (!confirm("End the room for everyone? Attendees are disconnected and can't come back until you reopen it from the event page.")) return;
            void run("close", async () => {
              const res = await roomCloseAction(eventId);
              if (res.ok) window.location.assign(backHref);
              return res;
            });
          }}
          className="w-full rounded-md bg-danger-600 px-3 py-2 text-sm font-semibold text-white hover:bg-danger-700 disabled:opacity-60"
        >
          End for everyone
        </button>
      </div>
    </aside>
  );
}

function AttendeeRow({
  p,
  eventId,
  style,
  hand,
  busy,
  run,
}: {
  p: Participant;
  eventId: string;
  style: "webinar" | "meeting";
  hand: boolean;
  busy: string | null;
  run: (key: string, fn: () => Promise<{ ok: boolean; error?: string }>) => Promise<void>;
}) {
  const speaking = Boolean(p.permissions?.canPublish);
  const name = p.name || "Attendee";
  return (
    <li className="px-4 py-3">
      <div className="flex items-center gap-2">
        {hand ? <Hand className="size-4 shrink-0 text-zest-300" aria-label="Hand raised" /> : null}
        <p className="min-w-0 flex-1 truncate text-sm">{name}</p>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {style === "webinar" ? (
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => void run(`speak:${p.identity}`, () => roomSetSpeakerAction(eventId, p.identity, !speaking))}
            className="inline-flex items-center gap-1 rounded-md bg-white/10 px-2 py-1 text-xs hover:bg-white/20 disabled:opacity-60"
          >
            {speaking ? <MicOff className="size-3.5" aria-hidden /> : <Mic className="size-3.5" aria-hidden />}
            {speaking ? "Stop speaking" : "Invite to speak"}
          </button>
        ) : null}
        <button
          type="button"
          disabled={busy !== null}
          onClick={() => {
            if (confirm(`Remove ${name} from the room? They can rejoin from their ticket.`)) void run(`remove:${p.identity}`, () => roomRemoveAction(eventId, p.identity, false));
          }}
          className="inline-flex items-center gap-1 rounded-md bg-white/10 px-2 py-1 text-xs hover:bg-white/20 disabled:opacity-60"
        >
          <UserMinus className="size-3.5" aria-hidden /> Remove
        </button>
        <button
          type="button"
          disabled={busy !== null}
          onClick={() => {
            if (confirm(`Remove ${name} and cancel their ticket? They won't be able to come back. You can restore the ticket from the attendees page.`))
              void run(`ban:${p.identity}`, () => roomRemoveAction(eventId, p.identity, true));
          }}
          className="inline-flex items-center gap-1 rounded-md bg-white/10 px-2 py-1 text-xs hover:bg-white/20 disabled:opacity-60"
        >
          <ShieldAlert className="size-3.5" aria-hidden /> Remove & block
        </button>
      </div>
    </li>
  );
}
