import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { buttonClass } from "@/components/ui/Button";

export default function NotFound() {
  return (
    <div className="flex min-h-[70dvh] flex-1 flex-col items-center justify-center px-6 py-16 text-center">
      <Link href="/" aria-label="Grove Ticket home">
        <Logo />
      </Link>
      <p className="mt-14 font-display text-7xl font-semibold tracking-tight text-ink-300">404</p>
      <h1 className="mt-4 text-2xl font-semibold">We couldn&apos;t find that page</h1>
      <p className="mt-2 max-w-sm text-ink-500">It may have been unpublished, moved, or you may not have access to it.</p>
      <div className="mt-8 flex gap-2">
        <Link href="/events" className={buttonClass("primary")}>
          Discover events
        </Link>
        <Link href="/" className={buttonClass("secondary")}>
          Home
        </Link>
      </div>
    </div>
  );
}
