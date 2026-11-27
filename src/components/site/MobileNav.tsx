"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { buttonClass } from "@/components/ui/Button";

type Props = {
  dark: boolean;
  user: { name: string; email: string; isOrganizer: boolean } | null;
  organizerHref: string;
  logout: () => Promise<void>;
};

export function MobileNav({ dark, user, organizerHref, logout }: Props) {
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

  const link = "block rounded-md px-3 py-3 text-base font-medium text-ink-800 hover:bg-ivory-200";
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
      {open ? (
        <div id="mobile-menu" className="fixed inset-x-0 top-16 bottom-0 z-50 overflow-y-auto border-t border-ivory-300 bg-ivory-100 px-5 pb-10 pt-4 text-ink-900 animate-fade-in">
          {user ? (
            <div className="mb-3 border-b border-ivory-300 px-3 pb-4">
              <p className="font-medium">{user.name}</p>
              <p className="text-sm text-ink-500">{user.email}</p>
            </div>
          ) : null}
          <nav aria-label="Mobile" className="space-y-1">
            <Link href="/events" className={link}>Discover events</Link>
            {user ? <Link href="/tickets" className={link}>My tickets</Link> : null}
            <Link href={organizerHref} className={link}>{user?.isOrganizer ? "Organizer dashboard" : "For organizers"}</Link>
            {user ? <Link href="/account" className={link}>Account</Link> : null}
          </nav>
          <div className="mt-6 grid gap-2">
            {user ? (
              <form action={logout}>
                <button type="submit" className={buttonClass("secondary", "lg", "w-full")}>Sign out</button>
              </form>
            ) : (
              <>
                <Link href="/signup" className={buttonClass("primary", "lg", "w-full")}>Create account</Link>
                <Link href="/login" className={buttonClass("secondary", "lg", "w-full")}>Sign in</Link>
              </>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
