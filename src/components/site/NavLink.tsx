"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export function NavLink({ href, children, dark, match }: { href: string; children: ReactNode; dark?: boolean; match?: string }) {
  const pathname = usePathname();
  const active = pathname === href || pathname.startsWith(`${match ?? href}/`) || (match ? pathname.startsWith(match) : false);
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-sm font-medium transition-colors",
        dark
          ? active ? "bg-white/10 text-white" : "text-ivory-200/80 hover:bg-white/5 hover:text-white"
          : active ? "bg-ivory-200 text-ink-900" : "text-ink-600 hover:bg-ivory-200/70 hover:text-ink-900",
      )}
    >
      {children}
    </Link>
  );
}
