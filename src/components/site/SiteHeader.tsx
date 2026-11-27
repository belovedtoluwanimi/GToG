import Link from "next/link";
import { Ticket, LayoutDashboard, UserRound, LogOut } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { ButtonLink } from "@/components/ui/Button";
import { getCurrentUser } from "@/lib/auth/session";
import { logoutAction } from "@/lib/actions/auth";
import { MobileNav } from "./MobileNav";
import { NavLink } from "./NavLink";
import { cn } from "@/lib/cn";

export async function SiteHeader({ tone = "light" }: { tone?: "light" | "dark" }) {
  let user = null;
  try {
    user = await getCurrentUser();
  } catch {
    user = null; // header must render even if the database is unreachable
  }
  const dark = tone === "dark";
  const organizerHref = user?.organizerName ? "/organizer" : user ? "/organizer/onboarding" : "/organize";

  return (
    <header
      className={cn(
        "sticky top-0 z-40 border-b backdrop-blur-md",
        dark ? "on-dark border-white/10 bg-ink-950/80 text-ivory-100" : "border-ivory-300/80 bg-ivory-100/85 text-ink-900",
      )}
    >
      <div className="container-page flex h-16 items-center gap-6">
        <Link href="/" className="-m-1 rounded-sm p-1" aria-label="Grove Ticket home">
          <Logo tone={dark ? "dark" : "light"} compact />
        </Link>

        <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
          <NavLink href="/events" dark={dark}>
            Discover
          </NavLink>
          <NavLink href={organizerHref} dark={dark} match="/organiz">
            {user?.organizerName ? "Organizer" : "For organizers"}
          </NavLink>
        </nav>

        <div className="ml-auto hidden items-center gap-2 md:flex">
          {user ? (
            <>
              <NavLink href="/tickets" dark={dark}>
                <Ticket className="size-4" aria-hidden /> My tickets
              </NavLink>
              <details className="group relative">
                <summary
                  className={cn(
                    "flex size-9 cursor-pointer list-none items-center justify-center rounded-full text-sm font-semibold ring-1 transition-colors [&::-webkit-details-marker]:hidden",
                    dark ? "bg-ink-700 text-ivory-100 ring-white/15 hover:ring-white/40" : "bg-ivory-200 text-ink-800 ring-ivory-400 hover:ring-ink-400",
                  )}
                  aria-label="Account menu"
                >
                  {user.name.trim().charAt(0).toUpperCase()}
                </summary>
                <div className="absolute right-0 mt-2 w-60 overflow-hidden rounded-md border border-ivory-300 bg-ivory-50 text-ink-900 shadow-raised animate-fade-in">
                  <div className="border-b border-ivory-300 px-4 py-3">
                    <p className="truncate text-sm font-medium">{user.name}</p>
                    <p className="truncate text-xs text-ink-500">{user.email}</p>
                  </div>
                  <div className="p-1.5 text-sm">
                    <MenuLink href="/tickets" icon={<Ticket className="size-4" />}>My tickets</MenuLink>
                    {user.organizerName ? <MenuLink href="/organizer" icon={<LayoutDashboard className="size-4" />}>Organizer dashboard</MenuLink> : null}
                    <MenuLink href="/account" icon={<UserRound className="size-4" />}>Account</MenuLink>
                    <form action={logoutAction}>
                      <button type="submit" className="flex w-full items-center gap-2.5 rounded-sm px-2.5 py-2 text-left text-ink-700 hover:bg-ivory-200 hover:text-ink-900">
                        <LogOut className="size-4" aria-hidden /> Sign out
                      </button>
                    </form>
                  </div>
                </div>
              </details>
            </>
          ) : (
            <>
              <NavLink href="/login" dark={dark}>
                Sign in
              </NavLink>
              <ButtonLink href="/signup" size="sm" variant={dark ? "zest" : "primary"}>
                Create account
              </ButtonLink>
            </>
          )}
        </div>

        <MobileNav
          dark={dark}
          user={user ? { name: user.name, email: user.email, isOrganizer: Boolean(user.organizerName) } : null}
          organizerHref={organizerHref}
          logout={logoutAction}
        />
      </div>
    </header>
  );
}

function MenuLink({ href, icon, children }: { href: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <Link href={href} className="flex items-center gap-2.5 rounded-sm px-2.5 py-2 text-ink-700 hover:bg-ivory-200 hover:text-ink-900">
      <span aria-hidden>{icon}</span>
      {children}
    </Link>
  );
}
