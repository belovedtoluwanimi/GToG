import { Fragment, Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, BadgeCheck, CreditCard, Lock, QrCode, Search, ShieldCheck, Zap } from "lucide-react";
import { ButtonLink } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { EventCard, EventCardSkeleton } from "@/components/events/EventCard";
import { Reveal } from "@/components/marketing/Reveal";
import { InstallGuide } from "@/components/marketing/InstallGuide";
import { CategoryRail, DashboardMockup, PayoutSplit, ScanDemo, TicketPhone, VenueChip } from "@/components/marketing/Mockups";
import { getDb } from "@/lib/db";
import { listPublicEvents } from "@/lib/services/events";
import { photo } from "@/lib/imagery";
import { platformFeePercent } from "@/lib/config";

export const dynamic = "force-dynamic";

function Words({ text, delay = 0 }: { text: string; delay?: number }) {
  return (
    <>
      {text.split(" ").map((w, i) => (
        <Fragment key={i}>
          <span style={{ animationDelay: `${delay + i * 70}ms` }}>{w}</span>{" "}
        </Fragment>
      ))}
    </>
  );
}

export default function HomePage() {
  const fee = platformFeePercent();
  return (
    <>
      {/* ------------------------------------------------------------ Hero */}
      <section className="on-dark relative isolate overflow-hidden bg-ink-950 text-ivory-100">
        <Image src={photo("hero-crowd-phone")} alt="" fill priority sizes="100vw" className="-z-20 object-cover object-[70%_center] opacity-70" />
        <div aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,rgb(8_11_10/0.96)_0%,rgb(8_11_10/0.82)_42%,rgb(8_11_10/0.35)_75%,rgb(8_11_10/0.55)_100%)]" />
        <div aria-hidden className="absolute inset-x-0 bottom-0 -z-10 h-40 bg-gradient-to-t from-ink-950 to-transparent" />
        <div className="container-page grid min-h-[min(46rem,calc(100dvh-4rem))] items-center gap-12 py-16 lg:grid-cols-[1.2fr_1fr] lg:py-20">
          <div>
            <p className="eyebrow inline-flex items-center gap-2 rounded-full bg-white/8 px-3 py-1.5 text-zest-400 ring-1 ring-white/15 backdrop-blur animate-fade-up">
              <span className="relative flex size-1.5">
                <span className="ping-soft absolute inset-0 rounded-full bg-zest-400" />
                <span className="relative size-1.5 rounded-full bg-zest-400" />
              </span>
              Tickets for what&apos;s happening
            </p>
            <h1 className="word-rise mt-6 max-w-2xl text-[2.75rem] font-semibold leading-[1.02] tracking-[-0.04em] sm:text-7xl">
              <Words text="Find the room." />
              <span className="text-grove-300">
                <Words text="Get in with one scan." delay={260} />
              </span>
            </h1>
            <p className="mt-6 max-w-lg text-lg leading-relaxed text-ivory-200/80 animate-fade-up [animation-delay:500ms]">
              Discover concerts, conferences and community nights, and keep every ticket in one place. Organizers sell, get paid
              automatically, and check guests in from any phone.
            </p>
            <div className="mt-9 flex flex-wrap gap-3 animate-fade-up [animation-delay:650ms]">
              <ButtonLink href="/events" size="lg" variant="zest" icon={<Search className="size-4" />}>
                Discover events
              </ButtonLink>
              <ButtonLink href="/organize" size="lg" variant="ghost" className="text-ivory-100 ring-1 ring-white/25 backdrop-blur hover:bg-white/10 hover:text-white">
                Sell tickets <ArrowRight className="size-4" />
              </ButtonLink>
            </div>
            <ul className="mt-10 flex flex-wrap gap-x-6 gap-y-2 text-sm text-ivory-200/70 animate-fade-up [animation-delay:800ms]">
              <li className="flex items-center gap-1.5">
                <Lock className="size-3.5 text-zest-400" aria-hidden /> Payments by Paystack
              </li>
              <li className="flex items-center gap-1.5">
                <BadgeCheck className="size-3.5 text-zest-400" aria-hidden /> Verified before issue
              </li>
              <li className="flex items-center gap-1.5">
                <QrCode className="size-3.5 text-zest-400" aria-hidden /> One code per guest
              </li>
            </ul>
          </div>

          <div className="relative mx-auto hidden w-full max-w-sm justify-center lg:flex" aria-hidden>
            <div className="animate-fade-up [animation-delay:300ms]">
              <div className="float-slow w-[16.5rem] rotate-[4deg]">
                <TicketPhone />
              </div>
            </div>
            <VenueChip className="pop-loop absolute -left-10 top-24" />
            <div className="absolute -right-6 bottom-28 animate-fade-up [animation-delay:900ms]">
              <div className="float-slower rounded-xl bg-ink-900/90 px-4 py-3 text-xs ring-1 ring-white/10 backdrop-blur">
                <p className="text-ink-300">New order</p>
                <p className="font-display text-base font-semibold text-white">+ ₦50,000</p>
                <p className="text-zest-400">1 × VIP · just now</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------- Categories */}
      <section className="bg-ink-950 pb-16 pt-4" aria-labelledby="browse-heading">
        <div className="container-page mb-6 flex items-end justify-between">
          <h2 id="browse-heading" className="text-sm font-medium text-ink-300">
            Browse by what you&apos;re into
          </h2>
          <Link href="/events" className="text-sm font-medium text-zest-400 hover:text-zest-300">
            All events →
          </Link>
        </div>
        <CategoryRail />
      </section>

      {/* ---------------------------------------------------------- Events */}
      <section className="container-page py-20" aria-labelledby="upcoming-heading">
        <Reveal className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow text-grove-700">On sale now</p>
            <h2 id="upcoming-heading" className="mt-2 text-4xl font-semibold">
              Upcoming events
            </h2>
          </div>
          <Link href="/events" className="inline-flex items-center gap-1.5 text-sm font-medium text-grove-700 hover:text-grove-800">
            Browse all events <ArrowRight className="size-4" />
          </Link>
        </Reveal>
        <Suspense fallback={<EventGridSkeleton />}>
          <UpcomingEvents />
        </Suspense>
      </section>

      {/* ------------------------------------------------------- Door demo */}
      <section className="on-dark relative overflow-hidden bg-ink-900 text-ivory-100" aria-labelledby="door-heading">
        <div aria-hidden className="absolute -right-40 top-0 size-[36rem] rounded-full bg-grove-600/20 blur-3xl" />
        <div className="container-page relative py-20 md:py-28">
          <Reveal>
            <p className="eyebrow text-zest-400">At the door</p>
            <h2 id="door-heading" className="mt-3 max-w-xl text-4xl font-semibold sm:text-5xl">
              Check-in that takes about a second.
            </h2>
          </Reveal>
          <div className="mt-14">
            <ScanDemo />
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------- Get the app */}
      <section id="get-the-app" className="on-dark relative scroll-mt-16 overflow-hidden bg-ink-950 text-ivory-100" aria-labelledby="app-heading">
        <div aria-hidden className="absolute -left-40 bottom-0 size-[32rem] rounded-full bg-zest-400/10 blur-3xl" />
        <div className="container-page relative py-20 md:py-28">
          <Reveal>
            <p className="eyebrow text-zest-400">Get the app</p>
            <h2 id="app-heading" className="mt-3 max-w-xl text-4xl font-semibold sm:text-5xl">
              Grove Ticket on your phone, in a few taps.
            </h2>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-ivory-200/80">
              No app store needed. Add Grove Ticket to your Home Screen and your tickets are one tap away. Watch how, step by step.
            </p>
          </Reveal>
          <div className="mt-14">
            <InstallGuide />
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------- For organizers */}
      <section className="container-page grid gap-14 py-20 md:py-28 lg:grid-cols-[0.9fr_1.1fr] lg:items-center" aria-labelledby="org-heading">
        <Reveal>
          <p className="eyebrow text-grove-700">For organizers</p>
          <h2 id="org-heading" className="mt-3 text-4xl font-semibold sm:text-5xl">
            See every sale as it happens.
          </h2>
          <p className="mt-5 max-w-md text-lg leading-relaxed text-ink-500">
            Ticket tiers, live revenue, the guest list and a door scanner, all in one dashboard. No spreadsheets, no paper lists.
          </p>
          <ul className="mt-8 space-y-4">
            {[
              [ShieldCheck, "No overselling", "Seats are held while a buyer pays, so the last ticket can only go to one person."],
              [Zap, "Automatic payouts", "Your share settles straight to your bank through Paystack."],
              [CreditCard, "Free and paid tiers", "Early bird, VIP, RSVP, each with its own price, capacity and limit."],
            ].map(([Icon, t, b], i) => {
              const I = Icon as typeof ShieldCheck;
              return (
                <Reveal as="li" key={t as string} index={i + 1} className="flex gap-4">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-grove-50 text-grove-700 ring-1 ring-grove-200">
                    <I className="size-5" aria-hidden />
                  </span>
                  <div>
                    <h3 className="font-semibold">{t as string}</h3>
                    <p className="mt-0.5 text-sm leading-relaxed text-ink-500">{b as string}</p>
                  </div>
                </Reveal>
              );
            })}
          </ul>
          <ButtonLink href="/organize" size="lg" className="mt-10">
            Start organizing
          </ButtonLink>
        </Reveal>
        <DashboardMockup />
      </section>

      {/* ---------------------------------------------------------- Payouts */}
      <section className="on-dark bg-grove-900 text-ivory-50" aria-labelledby="split-heading">
        <div className="container-page grid items-center gap-12 py-20 md:py-24 lg:grid-cols-2">
          <Reveal>
            <p className="eyebrow text-zest-400">Transparent pricing</p>
            <h2 id="split-heading" className="mt-3 text-4xl font-semibold">
              Get paid without chasing anyone.
            </h2>
            <p className="mt-5 max-w-md text-lg leading-relaxed text-grove-100/80">
              Paystack splits every payment as it&apos;s made: your share settles to your bank account, and Grove Ticket keeps a flat {fee}%. Free
              events cost nothing.
            </p>
          </Reveal>
          <Reveal index={1}>
            <PayoutSplit feePercent={fee} />
          </Reveal>
        </div>
      </section>

      {/* --------------------------------------------------------------- CTA */}
      <section className="on-dark relative isolate overflow-hidden text-ivory-50">
        <Image src={photo("festival-confetti")} alt="" fill sizes="100vw" className="-z-20 object-cover" />
        <div aria-hidden className="absolute inset-0 -z-10 bg-ink-950/75" />
        <Reveal className="container-page flex flex-col items-center py-24 text-center md:py-32">
          <h2 className="max-w-2xl text-4xl font-semibold sm:text-5xl">Your next event starts here.</h2>
          <p className="mt-4 max-w-md text-lg text-ivory-200/80">Find something to go to tonight, or publish your own in minutes.</p>
          <div className="mt-9 flex flex-wrap justify-center gap-3">
            <ButtonLink href="/events" size="lg" variant="zest">
              Discover events
            </ButtonLink>
            <ButtonLink href="/organize" size="lg" variant="inverse">
              Host an event
            </ButtonLink>
          </div>
        </Reveal>
      </section>
    </>
  );
}

async function UpcomingEvents() {
  const { events } = await listPublicEvents(getDb(), { limit: 6 });
  if (events.length === 0) {
    return (
      <EmptyState
        className="mt-10"
        title="No events on sale yet"
        description="Public events appear here as soon as organizers publish them."
        action={<ButtonLink href="/organize">Publish the first one</ButtonLink>}
      />
    );
  }
  return (
    <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {events.map((e, i) => (
        <Reveal key={e.id} index={i % 3}>
          <EventCard event={e} priority={i < 3} />
        </Reveal>
      ))}
    </div>
  );
}

function EventGridSkeleton() {
  return (
    <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: 3 }, (_, i) => (
        <EventCardSkeleton key={i} />
      ))}
    </div>
  );
}
