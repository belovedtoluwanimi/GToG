import type { Metadata } from "next";
import { WifiOff } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { RetryButton } from "@/components/pwa/RetryButton";

export const metadata: Metadata = { title: "You're offline", robots: { index: false } };
export const dynamic = "force-static";

/**
 * Shown by the service worker when the app can't reach the network. Static and outside the site
 * layout on purpose: it's stored on the device, so it must not contain anyone's name or data.
 */
export default function OfflinePage() {
  return (
    <main id="main" className="flex min-h-dvh flex-col items-center justify-center bg-ivory-100 px-6 text-center text-ink-900">
      <Logo />
      <span className="mt-10 flex size-16 items-center justify-center rounded-full bg-ivory-200 text-ink-600">
        <WifiOff className="size-7" aria-hidden />
      </span>
      <h1 className="mt-5 font-display text-2xl font-semibold">You&apos;re offline</h1>
      <p className="mt-2 max-w-xs text-ink-500">Grove Ticket needs an internet connection. Check your data or Wi‑Fi, then try again.</p>
      <RetryButton />
    </main>
  );
}
