import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { InstallApp } from "@/components/pwa/InstallApp";

export function SiteFooter() {
  return (
    <footer className="on-dark mt-auto bg-ink-900 text-ivory-200">
      <div className="container-page grid gap-10 py-14 md:grid-cols-[1.4fr_1fr_1fr]">
        <div className="max-w-xs space-y-4">
          <Logo tone="dark" />
          <p className="text-sm leading-relaxed text-ink-300">
            Ticketing from the Grove Connect family. Verified payments, one QR code per guest, and check-in that takes a second.
          </p>
          <InstallApp className="inline-flex items-center gap-2 rounded-md border border-white/15 px-3 py-2 text-sm font-medium text-ivory-100 hover:border-white/30 hover:bg-white/5" />
        </div>
        <FooterCol title="Attend" links={[["Discover events", "/events"], ["My tickets", "/tickets"], ["About us", "/about"], ["Create account", "/signup"]]} />
        <FooterCol title="Organize" links={[["Why Grove Ticket", "/organize"], ["Organizer dashboard", "/organizer"], ["Create an event", "/organizer/events/new"]]} />
      </div>
      <div className="border-t border-white/10">
        <div className="container-page flex flex-col gap-2 py-6 text-xs text-ink-400 sm:flex-row sm:justify-between">
          <p>© {new Date().getFullYear()} Grove Ticket · Part of Grove Connect</p>
          <p className="flex flex-wrap gap-x-4 gap-y-1">
            <Link href="/privacy" className="hover:text-ivory-200">Privacy Policy</Link>
            <Link href="/terms" className="hover:text-ivory-200">Terms of Service</Link>
            <span>Payments processed securely by Paystack.</span>
          </p>
        </div>
      </div>
    </footer>
  );
}

function FooterCol({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <div>
      <p className="eyebrow text-ink-400">{title}</p>
      <ul className="mt-4 space-y-2.5 text-sm">
        {links.map(([label, href]) => (
          <li key={href}>
            <Link href={href} className="text-ivory-200/90 transition-colors hover:text-white">
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
