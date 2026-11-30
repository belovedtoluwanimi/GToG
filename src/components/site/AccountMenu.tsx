"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, LogOut } from "lucide-react";
import { cn } from "@/lib/cn";
import { accountSections, initials, type NavUser } from "./account-nav";

/** Desktop account dropdown: avatar + first name, closes on outside click, Escape and navigation. */
export function AccountMenu({ user, dark, supportEmail, logout }: { user: NavUser; dark: boolean; supportEmail: string | null; logout: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const pathname = usePathname();
  const [prevPath, setPrevPath] = useState(pathname);
  if (pathname !== prevPath) {
    setPrevPath(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const firstName = user.name.trim().split(/\s+/)[0] || "Account";
  const item = "flex w-full items-center gap-2.5 rounded-sm px-2.5 py-2 text-left text-ink-700 hover:bg-ivory-200 hover:text-ink-900 focus-visible:bg-ivory-200 focus-visible:outline-none";

  return (
    <div ref={ref} className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={menuId}
        aria-haspopup="true"
        className={cn(
          "flex h-9 items-center gap-2 rounded-full py-1 pl-1 pr-2.5 text-sm font-medium ring-1 transition-colors",
          dark ? "text-ivory-100 ring-white/15 hover:bg-white/5 hover:ring-white/40" : "text-ink-800 ring-ivory-400 hover:bg-ivory-200/70 hover:ring-ink-400",
        )}
      >
        <span
          className={cn("flex size-7 items-center justify-center overflow-hidden rounded-full text-xs font-semibold", dark ? "bg-zest-400 text-ink-900" : "bg-grove-700 text-ivory-50")}
          aria-hidden
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- small avatar from our own API */}
          {user.avatarUrl ? <img src={user.avatarUrl} alt="" className="size-full object-cover" /> : initials(user.name)}
        </span>
        <span className="max-w-[8rem] truncate">{firstName}</span>
        <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} aria-hidden />
        <span className="sr-only">: account menu</span>
      </button>

      {open ? (
        <div id={menuId} className="absolute right-0 z-50 mt-2 w-64 overflow-hidden rounded-md border border-ivory-300 bg-ivory-50 text-ink-900 shadow-raised animate-fade-in">
          <div className="border-b border-ivory-300 px-4 py-3">
            <p className="truncate text-sm font-medium">{user.name}</p>
            <p className="truncate text-xs text-ink-500">{user.email}</p>
          </div>
          {accountSections(user, supportEmail).map((section, i) => (
            <div key={i} className="border-b border-ivory-300 p-1.5 text-sm">
              {section.title ? <p className="px-2.5 pb-1 pt-1.5 text-[0.6875rem] font-semibold uppercase tracking-wider text-ink-400">{section.title}</p> : null}
              {section.items.map((it) =>
                it.external ? (
                  <a key={it.href} href={it.href} className={item}>
                    <span aria-hidden>{it.icon}</span>
                    {it.label}
                  </a>
                ) : (
                  <Link key={it.href} href={it.href} className={item} aria-current={pathname === it.href ? "page" : undefined}>
                    <span aria-hidden>{it.icon}</span>
                    {it.label}
                  </Link>
                ),
              )}
            </div>
          ))}
          <form action={logout} className="p-1.5 text-sm">
            <button type="submit" className={cn(item, "text-danger-700 hover:bg-danger-50 hover:text-danger-700 focus-visible:bg-danger-50")}>
              <LogOut className="size-4" aria-hidden /> Sign out
            </button>
          </form>
        </div>
      ) : null}
    </div>
  );
}
