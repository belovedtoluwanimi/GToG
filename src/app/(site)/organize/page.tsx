import type { Metadata } from "next";
import Image from "next/image";
import { CreditCard, Gauge, ListChecks, ScanLine, ShieldCheck, Ticket } from "lucide-react";
import { ButtonLink } from "@/components/ui/Button";
import { getCurrentUser } from "@/lib/auth/session";
import { Reveal } from "@/components/marketing/Reveal";
import { DashboardMockup, PayoutSplit, ScanDemo } from "@/components/marketing/Mockups";
import { photo } from "@/lib/imagery";
import { platformFeePercent } from "@/lib/config";

export const metadata: Metadata = {
  title: "Sell tickets with Grove Ticket",
  description: "Create events, sell free and paid tickets with Paystack split payments, and check guests in with a QR scanner on any phone.",
  alternates: { canonical: "/organize" },
};
export const dynamic = "force-dynamic";

export default async function OrganizePage() {
  let user = null;
  try {
    user = await getCurrentUser();
  } catch {}
  const cta = user?.organizerName ? "/organizer" : user ? "/organizer/onboarding" : "/signup?next=/organizer/onboarding";
  const ctaLabel = user?.organizerName ? "Go to dashboard" : "Start organizing";
  const fee = platformFeePercent();

  return (
    <>
      <section className="on-dark relative isolate overflow-hidden bg-ink-950 text-ivory-100">
        <Image src={photo("conference-audience")} alt="" fill priority sizes="100vw" className="-z-20 object-cover opacity-45" />
        <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-b from-ink-950/70 via-ink-950/80 to-ink-950" />
        <div className="container-page pb-10 pt-20 text-center md:pt-28">
          <p className="eyebrow text-zest-400 animate-fade-up">For organizers</p>
          <h1 className="mx-auto mt-5 max-w-3xl text-[2.6rem] font-semibold leading-[1.03] tracking-[-0.035em] sm:text-7xl animate-fade-up [animation-delay:100ms]">
            Sell out. Check in. <span className="text-grove-300">Get paid.</span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg leading-relaxed text-ivory-200/80 animate-fade-up [animation-delay:200ms]">
            Ticket tiers, secure Paystack payments with automatic payouts, a live guest list and a door scanner on any phone. Free events are always free.
          </p>
          <div className="mt-9 flex justify-center gap-3 animate-fade-up [animation-delay:300ms]">
            <ButtonLink href={cta} size="lg" variant="zest">
              {ctaLabel}
            </ButtonLink>
          </div>
          <div className="mx-auto mt-16 max-w-4xl text-left animate-fade-up [animation-delay:450ms]">
            <DashboardMockup />
          </div>
        </div>
      </section>

      <section className="container-page py-20 md:py-28">
        <Reveal className="max-w-xl">
          <h2 className="text-4xl font-semibold">Everything between “tickets on sale” and “doors close”.</h2>
        </Reveal>
        <div className="mt-14 grid gap-x-10 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
          {[
            { icon: Ticket, title: "Ticket tiers", body: "Free RSVPs, early bird, VIP. Each tier has its own price, capacity, per-person limit and sales cut-off." },
            { icon: CreditCard, title: "Paystack payments", body: "Buyers pay through Paystack's hosted checkout. A ticket is created only after we confirm the payment with Paystack ourselves." },
            { icon: ShieldCheck, title: "No overselling", body: "Seats are held while someone pays and released if they don't finish. Two buyers can never get the same last ticket." },
            { icon: Gauge, title: "Live dashboard", body: "Your payout, tickets issued, check-ins and recent orders for every event, updated as they happen." },
            { icon: ListChecks, title: "Guest list & export", body: "Search attendees by name, email or code, and export the full list to CSV." },
            { icon: ScanLine, title: "Door scanner", body: "Open the scanner on any phone. Green means admit. Red tells you why." },
          ].map((f, i) => (
            <Reveal key={f.title} index={i % 3}>
              <span className="flex size-11 items-center justify-center rounded-lg bg-grove-50 text-grove-700 ring-1 ring-grove-200">
                <f.icon className="size-5" aria-hidden />
              </span>
              <h3 className="mt-4 text-lg font-semibold">{f.title}</h3>
              <p className="mt-2 leading-relaxed text-ink-500">{f.body}</p>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="on-dark bg-grove-900 text-ivory-50" aria-labelledby="split-heading">
        <div className="container-page grid items-center gap-12 py-20 md:py-24 lg:grid-cols-2">
          <Reveal>
            <p className="eyebrow text-zest-400">Pricing</p>
            <h2 id="split-heading" className="mt-3 text-4xl font-semibold">
              {fee}% on paid tickets. Nothing on free ones.
            </h2>
            <p className="mt-5 max-w-md text-lg leading-relaxed text-grove-100/80">
              Connect your bank once. Paystack verifies the account name, and every sale is split automatically as it happens: your share settles to
              you, and Grove Ticket&apos;s commission is taken at the same moment. You never have to request a payout.
            </p>
          </Reveal>
          <Reveal index={1}>
            <PayoutSplit feePercent={fee} />
          </Reveal>
        </div>
      </section>

      <section className="on-dark bg-ink-900 text-ivory-100">
        <div className="container-page py-20 md:py-28">
          <Reveal>
            <p className="eyebrow text-zest-400">Door scanner</p>
            <h2 className="mt-3 max-w-xl text-4xl font-semibold">Your phone is the scanner.</h2>
          </Reveal>
          <div className="mt-14">
            <ScanDemo />
          </div>
        </div>
      </section>

      <section className="on-dark relative isolate overflow-hidden text-ivory-50">
        <Image src={photo("music-hands-up")} alt="" fill sizes="100vw" className="-z-20 object-cover" />
        <div aria-hidden className="absolute inset-0 -z-10 bg-ink-950/75" />
        <Reveal className="container-page flex flex-col items-center py-24 text-center md:py-32">
          <h2 className="max-w-lg text-4xl font-semibold sm:text-5xl">Your first event can be live in ten minutes.</h2>
          <p className="mt-4 text-ivory-200/80">Drafts stay private until you publish.</p>
          <ButtonLink href={cta} size="lg" variant="zest" className="mt-9">
            {ctaLabel}
          </ButtonLink>
        </Reveal>
      </section>
    </>
  );
}
