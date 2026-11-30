import Link from "next/link";
import { CalendarPlus, Ticket } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { ButtonLink } from "@/components/ui/Button";
import { getCurrentUser } from "@/lib/auth/session";
import { logoutAction } from "@/lib/actions/auth";
import { MobileNav } from "./MobileNav";
import { AccountMenu } from "./AccountMenu";
import { isPlatformAdmin, supportEmail } from "@/lib/config";
import { NavLink } from "./NavLink";
import { IdleSignOut } from "@/components/account/IdleSignOut";
import { cn } from "@/lib/cn";

export async function SiteHeader({ tone = "light" }: { tone?: "light" | "dark" }) {
  let user = null;
  try {
    user = await getCurrentUser();
  } catch {
    user = null; // header must render even if the database is unreachable
  }
  const dark = tone === "dark";
  const navUser = user ? { name: user.name, email: user.email, isOrganizer: Boolean(user.organizerName), isAdmin: isPlatformAdmin(user), avatarUrl: user.avatarImageId ? `/api/images/${user.avatarImageId}` : null } : null;
  const support = supportEmail();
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
          <NavLink href="/about" dark={dark}>
            About us
          </NavLink>
        </nav>

        <div className="ml-auto hidden items-center gap-2 md:flex">
          {user ? (
            <>
              <NavLink href="/tickets" dark={dark}>
                <Ticket className="size-4" aria-hidden /> My tickets
              </NavLink>
              {user.organizerName ? (
                <ButtonLink href="/organizer/events/new" size="sm" variant={dark ? "zest" : "primary"} className="hidden lg:inline-flex">
                  <CalendarPlus className="size-4" aria-hidden /> Create event
                </ButtonLink>
              ) : null}
              <AccountMenu user={navUser!} dark={dark} supportEmail={support} logout={logoutAction} />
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
          user={navUser}
          supportEmail={support}
          organizerHref={organizerHref}
          logout={logoutAction}
        />
      </div>
      {user?.idleTimeoutMinutes ? <IdleSignOut minutes={user.idleTimeoutMinutes} /> : null}
    </header>
  );
}
