"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Re-renders the server component periodically while a payment is being confirmed. */
export function AutoRefresh({ intervalMs = 4000, maxTries = 15 }: { intervalMs?: number; maxTries?: number }) {
  const router = useRouter();
  useEffect(() => {
    let n = 0;
    const id = setInterval(() => {
      if (++n > maxTries) return clearInterval(id);
      router.refresh();
    }, intervalMs);
    return () => clearInterval(id);
  }, [router, intervalMs, maxTries]);
  return null;
}
