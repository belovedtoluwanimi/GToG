import Image from "next/image";
import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { TicketPhone, VenueChip } from "@/components/marketing/Mockups";
import { photo } from "@/lib/imagery";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_1.1fr]">
      <aside className="on-dark relative isolate hidden overflow-hidden bg-ink-950 text-ivory-100 lg:flex lg:flex-col">
        <Image src={photo("music-purple-crowd")} alt="" fill priority sizes="50vw" className="-z-20 object-cover opacity-60" />
        <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-ink-950 via-ink-950/60 to-ink-950/40" />
        <div className="p-10">
          <Link href="/" aria-label="Grove Ticket home" className="inline-block rounded-sm">
            <Logo tone="dark" />
          </Link>
        </div>
        <div className="relative flex flex-1 items-center justify-center px-10" aria-hidden>
          <div className="animate-fade-up">
            <div className="float-slow w-[14.5rem] rotate-[-4deg]">
              <TicketPhone image="festival-lights" title="Afrobeats Live" meta="Fri 12 Dec · 8:00 PM" tier="Regular" />
            </div>
          </div>
          <VenueChip className="pop-loop absolute bottom-16 right-10" />
        </div>
        <p className="max-w-sm p-10 text-sm leading-relaxed text-ivory-200/80">
          Your tickets, your events and your door list, all in one Grove Ticket account.
        </p>
      </aside>
      <main id="main" className="flex flex-col px-5 py-8 sm:px-10">
        <Link href="/" aria-label="Grove Ticket home" className="self-start rounded-sm lg:hidden">
          <Logo compact />
        </Link>
        <div className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-[25rem] animate-fade-up">{children}</div>
        </div>
      </main>
    </div>
  );
}
