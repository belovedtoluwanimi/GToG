"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Info, LogOut, Menu, Search, Sparkles, X } from "lucide-react";
import { InstallApp } from "@/components/pwa/InstallApp";
import { cn } from "@/lib/cn";
import { buttonClass } from "@/components/ui/Button";
import { accountSections, initials, type NavUser } from "./account-nav";

type Props = {
  dark: boolean;
  user: NavUser | null;
  organizerHref: string;
  supportEmail: string | null;
  logout: () => Promise<void>;
};

export function MobileNav({ dark, user, organizerHref, supportEmail, logout }: Props) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const [prevPath, setPrevPath] = useState(pathname);
  if (pathname !== prevPath) {
    // Close the menu after navigation (state derived from props during render).
    setPrevPath(pathname);
    setOpen(false);
  }
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);

  const link = "flex items-center gap-3 rounded-md px-3 py-3 text-base font-medium text-ink-800 hover:bg-ivory-200";
  return (
    <div className="ml-auto md:hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls="mobile-menu"
        className={cn("flex size-10 items-center justify-center rounded-md", dark ? "text-ivory-100 hover:bg-white/10" : "text-ink-900 hover:bg-ivory-200")}
      >
        {open ? <X className="size-5" /> : <Menu className="size-5" />}
        <span className="sr-only">{open ? "Close menu" : "Open menu"}</span>
      </button>
      {/* Portalled: the header's backdrop-filter would otherwise trap this fixed panel inside the 64px header. */}
      {open ? createPortal(
        <div id="mobile-menu" className="fixed inset-x-0 top-16 bottom-0 z-[60] overflow-y-auto border-t border-ivory-300 bg-ivory-100 px-5 pb-10 pt-4 text-ink-900 animate-fade-in">
          {user ? (
            <>
              <div className="mb-2 flex items-center gap-3 border-b border-ivory-300 px-3 pb-4">
                <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-grove-700 text-sm font-semibold text-ivory-50" aria-hidden>
                  {/* eslint-disable-next-line @next/next/no-img-element -- small avatar from our own API */}
                  {user.avatarUrl ? <img src={user.avatarUrl} alt="" className="size-full object-cover" /> : initials(user.name)}
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-medium">{user.name}</span>
                  <span className="block truncate text-sm text-ink-500">{user.email}</span>
                </span>
              </div>
              <nav aria-label="Mobile">
                {accountSections(user, supportEmail).map((section, i) => (
                  <div key={i} className="border-b border-ivory-300 py-2">
                    {section.title ? <p className="px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-wider text-ink-400">{section.title}</p> : null}
                    {section.items.map((it) =>
                      it.external ? (
                        <a key={it.href} href={it.href} className={link}>
                          <span aria-hidden className="text-ink-500">{it.icon}</span>
                          {it.label}
                        </a>
                      ) : (
                        <Link key={it.href} href={it.href} className={link} aria-current={pathname === it.href ? "page" : undefined}>
                          <span aria-hidden className="text-ink-500">{it.icon}</span>
                          {it.label}
                        </Link>
                      ),
                    )}
                  </div>
                ))}
                <div className="border-b border-ivory-300 py-2 empty:hidden">
                  <InstallApp className={cn(link, "w-full text-grove-700")} />
                </div>
              </nav>
              <form action={logout} className="mt-6">
                <button type="submit" className={buttonClass("secondary", "lg", "w-full text-danger-700")}>
                  <LogOut className="size-4" aria-hidden /> Sign out
                </button>
              </form>
            </>
          ) : (
            <>
              <nav aria-label="Mobile" className="space-y-1">
                <Link href="/events" className={link}>
                  <Search className="size-4 text-ink-500" aria-hidden /> Discover events
                </Link>
                <Link href={organizerHref} className={link}>
                  <Sparkles className="size-4 text-ink-500" aria-hidden /> For organizers
                </Link>
                <Link href="/about" className={link}>
                  <Info className="size-4 text-ink-500" aria-hidden /> About us
                </Link>
                <InstallApp className={cn(link, "w-full text-grove-700")} />
              </nav>
              <div className="mt-6 grid gap-2">
                <Link href="/signup" className={buttonClass("primary", "lg", "w-full")}>Create account</Link>
                <Link href="/login" className={buttonClass("secondary", "lg", "w-full")}>Sign in</Link>
              </div>
            </>
          )}
        </div>,
        document.body,
      ) : null}
    </div>
  );
}
