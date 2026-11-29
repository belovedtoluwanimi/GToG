"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

const HEARTBEAT_MS = 60_000;
const MAX_TIMEOUT_MS = 2 ** 31 - 1;

/** Milliseconds between the server's clock and this device's, measured once on mount. */
function useSkew(serverNow: number) {
  const [skew] = useState(() => serverNow - Date.now());
  return skew;
}

/**
 * Keeps the lobby honest without trusting the device: pings the server every minute (and on return to
 * the tab), and re-renders when the server says the state changed — e.g. access opened, this device was
 * replaced, or the organizer ended the session. Also re-renders at the next scheduled change.
 */
export function LobbyPulse({ ticketId, state, refreshAt, serverNow, heartbeat }: { ticketId: string; state: string; refreshAt: number | null; serverNow: number; heartbeat: boolean }) {
  const router = useRouter();
  const skew = useSkew(serverNow);

  useEffect(() => {
    if (!heartbeat) return;
    let stopped = false;
    async function ping() {
      if (stopped || document.visibilityState === "hidden") return;
      try {
        const res = await fetch(`/api/tickets/${ticketId}/access`, { method: "POST", cache: "no-store" });
        if (res.status === 401 || res.status === 403) return router.refresh();
        if (!res.ok) return;
        const body = (await res.json()) as { state?: string };
        if (!stopped && body.state && body.state !== state) router.refresh();
      } catch {
        // Offline for a moment: try again on the next beat.
      }
    }
    const id = setInterval(ping, HEARTBEAT_MS);
    const onVisible = () => void ping();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onVisible);
    return () => {
      stopped = true;
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onVisible);
    };
  }, [ticketId, state, heartbeat, router]);

  useEffect(() => {
    if (refreshAt === null) return;
    const wait = refreshAt - (Date.now() + skew) + 1000;
    if (wait > MAX_TIMEOUT_MS) return;
    const id = setTimeout(() => router.refresh(), Math.max(wait, 1000));
    return () => clearTimeout(id);
  }, [refreshAt, skew, router]);

  return null;
}

function format(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86_400);
  const h = Math.floor((s % 86_400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (d > 0) return `${d}d ${h}h ${m}m`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}:${String(sec).padStart(2, "0")}`;
}

/** Live countdown to `target`, computed against the server's clock. */
export function Countdown({ target, serverNow }: { target: number; serverNow: number }) {
  const skew = useSkew(serverNow);
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now() + skew), 1000);
    return () => clearInterval(id);
  }, [skew]);
  return (
    <span className="tabular-nums" suppressHydrationWarning>
      {format(target - now)}
    </span>
  );
}
