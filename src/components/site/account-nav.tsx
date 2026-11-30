import { CalendarPlus, Info, LayoutDashboard, LifeBuoy, Search, ShieldCheck, Sparkles, Ticket, UserRound, Wallet } from "lucide-react";
import type { ReactNode } from "react";

export type NavUser = { name: string; email: string; isOrganizer: boolean; isAdmin: boolean; avatarUrl: string | null };
export type NavItem = { href: string; label: string; icon: ReactNode; external?: boolean };
export type NavSection = { title?: string; items: NavItem[] };

const icon = "size-4";

/** What a signed-in person can reach from the account menu, desktop and mobile alike. */
export function accountSections(user: NavUser, supportEmail: string | null): NavSection[] {
  const sections: NavSection[] = [
    {
      items: [
        { href: "/tickets", label: "My tickets", icon: <Ticket className={icon} /> },
        { href: "/events", label: "Discover events", icon: <Search className={icon} /> },
        { href: "/about", label: "About us", icon: <Info className={icon} /> },
      ],
    },
    user.isOrganizer
      ? {
          title: "Organizer",
          items: [
            { href: "/organizer", label: "Dashboard", icon: <LayoutDashboard className={icon} /> },
            { href: "/organizer/events/new", label: "Create event", icon: <CalendarPlus className={icon} /> },
            { href: "/organizer/payouts", label: "Payouts", icon: <Wallet className={icon} /> },
          ],
        }
      : { items: [{ href: "/organizer/onboarding", label: "Host your own event", icon: <Sparkles className={icon} /> }] },
  ];
  const settings: NavItem[] = [{ href: "/account", label: "Account settings", icon: <UserRound className={icon} /> }];
  if (user.isAdmin) settings.push({ href: "/admin", label: "Platform admin", icon: <ShieldCheck className={icon} /> });
  if (supportEmail) settings.push({ href: `mailto:${supportEmail}`, label: "Help & support", icon: <LifeBuoy className={icon} />, external: true });
  sections.push({ items: settings });
  return sections;
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
}
