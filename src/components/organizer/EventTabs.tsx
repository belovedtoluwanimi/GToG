"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";

export function EventTabs({ eventId }: { eventId: string }) {
  const pathname = usePathname();
  const base = `/organizer/events/${eventId}`;
  const tabs = [
    { href: base, label: "Overview" },
    { href: `${base}/edit`, label: "Details & tickets" },
    { href: `${base}/attendees`, label: "Attendees" },
    { href: `${base}/scan`, label: "Scan tickets" },
  ];
  return (
    <nav aria-label="Event sections" className="-mb-px mt-5 flex gap-1 overflow-x-auto">
      {tabs.map((t) => {
        const active = pathname === t.href;
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "whitespace-nowrap border-b-2 px-3 pb-3 pt-1 text-sm font-medium transition-colors",
              active ? "border-grove-600 text-ink-900" : "border-transparent text-ink-500 hover:border-ivory-400 hover:text-ink-900",
            )}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
