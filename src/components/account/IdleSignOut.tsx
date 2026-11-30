"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { idleSignOutAction } from "@/lib/actions/auth";

const KEY = "gt-last-activity";
const EVENTS = ["pointerdown", "keydown", "scroll", "touchstart"] as const;

function readShared(): number {
  try {
    return Number(localStorage.getItem(KEY)) || 0;
  } catch {
    return 0;
  }
}

/**
 * Automatic sign-out while a page is left open. Activity in any tab counts (shared through
 * localStorage), and active use pings the server so reading without navigating isn't "inactive".
 * The server enforces the same limit on every request, so this is about not leaving a page open
 * on a shared phone, not the security boundary.
 */
export function IdleSignOut({ minutes }: { minutes: number }) {
  const router = useRouter();
  useEffect(() => {
    const limit = minutes * 60_000;
    const pingEvery = Math.min(limit / 3, 5 * 60_000);
    let last = Date.now();
    let lastPing = Date.now();
    let signingOut = false;

    const onActivity = () => {
      last = Date.now();
      try {
        localStorage.setItem(KEY, String(last));
      } catch {
        // storage blocked: this tab still tracks its own activity
      }
      if (last - lastPing > pingEvery) {
        lastPing = last;
        fetch("/api/session/ping", { method: "POST", cache: "no-store" })
          .then((r) => {
            if (r.status === 401) router.replace("/login?reason=idle");
          })
          .catch(() => {});
      }
    };

    const check = () => {
      if (signingOut) return;
      const latest = Math.max(last, readShared());
      if (Date.now() - latest > limit) {
        signingOut = true;
        idleSignOutAction().catch(() => router.replace("/login?reason=idle"));
      }
    };

    onActivity();
    EVENTS.forEach((e) => window.addEventListener(e, onActivity, { passive: true }));
    // Phones pause timers in the background, so also check the moment the app comes back.
    document.addEventListener("visibilitychange", check);
    const timer = window.setInterval(check, 15_000);
    return () => {
      EVENTS.forEach((e) => window.removeEventListener(e, onActivity));
      document.removeEventListener("visibilitychange", check);
      window.clearInterval(timer);
    };
  }, [minutes, router]);
  return null;
}
