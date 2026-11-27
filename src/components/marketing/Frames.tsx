import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** A neutral modern-phone frame for product mockups. */
export function PhoneFrame({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("relative rounded-[2.6rem] bg-ink-950 p-2.5 shadow-pop ring-1 ring-white/10", className)}>
      <div className="absolute left-1/2 top-4 z-20 h-5 w-20 -translate-x-1/2 rounded-full bg-ink-950" aria-hidden />
      <div className="relative aspect-[9/19.2] overflow-hidden rounded-[2.1rem] bg-ivory-100">{children}</div>
    </div>
  );
}

/** A minimal browser window frame for dashboard mockups. */
export function BrowserFrame({ children, className, url = "grove-ticket/organizer" }: { children: ReactNode; className?: string; url?: string }) {
  return (
    <div className={cn("overflow-hidden rounded-xl bg-ivory-50 shadow-pop ring-1 ring-ink-900/10", className)}>
      <div className="flex items-center gap-2 border-b border-ivory-300 bg-ivory-200/70 px-4 py-2.5">
        <span className="size-2.5 rounded-full bg-[#ff5f57]" />
        <span className="size-2.5 rounded-full bg-[#febc2e]" />
        <span className="size-2.5 rounded-full bg-[#28c840]" />
        <span className="ml-3 flex-1 truncate rounded-md bg-ivory-50 px-3 py-1 text-[0.7rem] text-ink-400">{url}</span>
      </div>
      {children}
    </div>
  );
}
