import type { Metadata } from "next";
import Image from "next/image";
import { HeartHandshake, MonitorPlay, QrCode, ShieldCheck, Ticket, Wallet } from "lucide-react";
import { ButtonLink } from "@/components/ui/Button";
import { Reveal } from "@/components/marketing/Reveal";
import { photo } from "@/lib/imagery";
import { LEGAL_OPERATOR, platformFeePercent, supportEmail } from "@/lib/config";

export const metadata: Metadata = {
  title: "About us",
  description: "Grove Ticket is ticketing from the Grove Connect family: verified payments, one QR code per guest, and secure online events.",
  alternates: { canonical: "/about" },
};
export const dynamic = "force-dynamic";

const PRINCIPLES = [
  {
    icon: ShieldCheck,
    title: "Every ticket is real",
    body: "A ticket is only issued after we confirm the payment with Paystack ourselves. No screenshots, no guesswork at the door.",
  },
  {
    icon: QrCode,
    title: "One guest, one code",
    body: "Each ticket has its own QR code that admits one person once. A copied code is caught the second time it's scanned.",
  },
  {
    icon: MonitorPlay,
    title: "Online events that stay private",
    body: "Grove rooms put the video inside Grove Ticket. Only ticket holders get in, one device per ticket, with no link to pass around.",
  },
  {
    icon: Wallet,
    title: "Organizers get paid as they sell",
    body: "Each sale is split automatically: the organizer's share settles to their bank, and our commission is taken at the same moment.",
  },
  {
    icon: Ticket,
    title: "Free events stay free",
    body: "No fees on free tickets, ever. Paid tickets carry one simple commission, shown upfront.",
  },
  {
    icon: HeartHandshake,
    title: "Your data is yours",
    body: "We collect what it takes to run your tickets and nothing more, and we never sell it.",
  },
];

export default function AboutPage() {
  const fee = platformFeePercent();
  const email = supportEmail();

  return (
    <>
      <section className="on-dark relative isolate overflow-hidden bg-ink-950 text-ivory-100">
        <Image src={photo("community-friends")} alt="" fill priority sizes="100vw" className="-z-20 object-cover opacity-40" />
        <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-b from-ink-950/60 via-ink-950/80 to-ink-950" />
        <div className="container-page pb-20 pt-20 text-center md:pb-28 md:pt-28">
          <p className="eyebrow text-zest-400 animate-fade-up">About us</p>
          <h1 className="mx-auto mt-5 max-w-3xl text-[2.6rem] font-semibold leading-[1.03] tracking-[-0.035em] sm:text-6xl animate-fade-up [animation-delay:100ms]">
            We help people <span className="text-grove-300">show up</span> for each other.
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg leading-relaxed text-ivory-200/80 animate-fade-up [animation-delay:200ms]">
            Grove Ticket is ticketing from the {LEGAL_OPERATOR} family. Concerts, conferences, workshops, church programmes and online classes:
            we make it simple to sell tickets, get paid, and know that everyone who walks in is meant to be there.
          </p>
        </div>
      </section>

      <section className="container-page grid gap-12 py-20 md:grid-cols-2 md:py-28">
        <Reveal>
          <p className="eyebrow text-grove-700">Why we built it</p>
          <h2 className="mt-3 text-4xl font-semibold">Fake transfers, shared links and long queues shouldn&apos;t be part of the night.</h2>
        </Reveal>
        <Reveal index={1} className="space-y-5 text-lg leading-relaxed text-ink-600">
          <p>
            Too many events still run on bank-transfer screenshots, printed lists and a WhatsApp link that ends up everywhere. Organizers lose money,
            guests wait at the gate, and online sessions fill up with people who never paid.
          </p>
          <p>
            Grove Ticket fixes the boring, important parts: verified payments, a ticket per guest, a scanner on any phone, and online events that only
            ticket holders can enter. Organizers keep their focus on the event itself.
          </p>
        </Reveal>
      </section>

      <section className="border-y border-ivory-300 bg-ivory-50" aria-labelledby="principles-heading">
        <div className="container-page py-20 md:py-28">
          <Reveal className="max-w-xl">
            <p className="eyebrow text-grove-700">What we stand for</p>
            <h2 id="principles-heading" className="mt-3 text-4xl font-semibold">
              Simple promises, kept every time.
            </h2>
          </Reveal>
          <div className="mt-14 grid gap-x-10 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
            {PRINCIPLES.map((p, i) => (
              <Reveal key={p.title} index={i % 3}>
                <span className="flex size-11 items-center justify-center rounded-lg bg-grove-50 text-grove-700 ring-1 ring-grove-200">
                  <p.icon className="size-5" aria-hidden />
                </span>
                <h3 className="mt-4 text-lg font-semibold">{p.title}</h3>
                <p className="mt-2 leading-relaxed text-ink-500">{p.body}</p>
              </Reveal>
            ))}
          </div>
          <p className="mt-12 text-sm text-ink-500">
            Our commission on paid tickets is {fee}%. Payments are processed securely by Paystack.
          </p>
        </div>
      </section>

      <section className="on-dark bg-grove-900 text-ivory-50">
        <Reveal className="container-page flex flex-col items-center py-20 text-center md:py-28">
          <h2 className="max-w-xl text-4xl font-semibold sm:text-5xl">Come find something worth showing up for.</h2>
          <div className="mt-9 flex flex-wrap justify-center gap-3">
            <ButtonLink href="/events" size="lg" variant="zest">
              Discover events
            </ButtonLink>
            <ButtonLink href="/organize" size="lg" variant="secondary">
              Host an event
            </ButtonLink>
          </div>
          {email ? (
            <p className="mt-8 text-sm text-grove-100/80">
              Questions? Write to us at{" "}
              <a href={`mailto:${email}`} className="font-medium text-ivory-50 underline underline-offset-4">
                {email}
              </a>
              .
            </p>
          ) : null}
        </Reveal>
      </section>
    </>
  );
}
