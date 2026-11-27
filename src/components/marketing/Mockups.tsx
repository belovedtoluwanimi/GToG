import Image from "next/image";
import Link from "next/link";
import QRCode from "qrcode";
import { CheckCircle2, MapPin, ScanLine, TrendingUp } from "lucide-react";
import { LogoMark } from "@/components/brand/Logo";
import { PhoneFrame, BrowserFrame } from "./Frames";
import { CountUp } from "./CountUp";
import { Reveal } from "./Reveal";
import { photo } from "@/lib/imagery";
import { cn } from "@/lib/cn";

/** Sample QR for illustrations. Encodes a non-ticket string, so scanning it admits nobody. */
async function sampleQr() {
  return QRCode.toString("GROVE-TICKET-SAMPLE", { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#0E1311", light: "#00000000" } });
}

/** Phone showing a Grove Ticket ticket screen (illustrative). */
export async function TicketPhone({ className, image = "music-stage-glow", title = "Rooftop Sessions", meta = "Sat 6 Dec · 5:00 PM", tier = "VIP" }: { className?: string; image?: string; title?: string; meta?: string; tier?: string }) {
  const qr = await sampleQr();
  return (
    <PhoneFrame className={className}>
      <div className="absolute inset-0 bg-ink-900 [--perforation-bg:var(--color-ink-900)]">
        <div className="px-4 pt-11">
          <div className="overflow-hidden rounded-2xl bg-ivory-50">
            <div className="relative h-28">
              <Image src={photo(image)} alt="" fill sizes="280px" className="object-cover" />
              <div className="absolute inset-0 bg-gradient-to-t from-grove-900/95 via-grove-900/40 to-transparent" />
              <div className="absolute inset-x-3 bottom-2.5 text-ivory-50">
                <div className="flex items-center justify-between">
                  <LogoMark tone="dark" className="size-5" />
                  <span className="eyebrow text-[0.5rem] text-zest-400">{tier}</span>
                </div>
                <p className="mt-1 font-display text-[0.95rem] font-semibold leading-tight">{title}</p>
                <p className="text-[0.6rem] text-grove-100">{meta}</p>
              </div>
            </div>
            <div className="perforation" />
            <div className="px-5 pb-4 pt-4">
              <div className="mx-auto aspect-square w-[72%] [&_svg]:size-full" dangerouslySetInnerHTML={{ __html: qr }} />
              <div className="mt-3 flex justify-between text-[0.55rem] text-ink-500">
                <span>
                  Holder
                  <span className="block text-[0.65rem] font-medium text-ink-900">Amara N.</span>
                </span>
                <span className="text-right">
                  Code
                  <span className="block font-mono text-[0.65rem] text-ink-900">7KQ2-M9XR-T4HB</span>
                </span>
              </div>
            </div>
          </div>
          <p className="mt-3 text-center text-[0.55rem] text-ink-400">Ticket 1 of 2 · Show at the door</p>
        </div>
      </div>
    </PhoneFrame>
  );
}

/** Looping scan → admit demonstration, paired with step captions. Replaces a product video. */
export async function ScanDemo() {
  const qr = await sampleQr();
  const steps = [
    ["Guest opens their ticket", "One QR code per person, stored in their Grove Ticket account."],
    ["Door staff scan it", "Any phone becomes a scanner. No app to install."],
    ["Instant, unmistakable result", "Green to admit. Red tells you why: already used, wrong event, or invalid."],
  ];
  return (
    <div className="grid items-center gap-12 lg:grid-cols-[1fr_auto]">
      <ol className="space-y-7" aria-label="How check-in works">
        {steps.map(([t, b], i) => (
          <li key={t} className={cn("flex gap-5", `demo-step-${i + 1}`)}>
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full border border-white/20 font-display text-sm font-semibold text-zest-400">
              {i + 1}
            </span>
            <div>
              <h3 className="text-lg font-semibold text-white">{t}</h3>
              <p className="mt-1 max-w-sm leading-relaxed text-ink-300">{b}</p>
            </div>
          </li>
        ))}
      </ol>
      <div className="relative mx-auto w-[16.5rem]" aria-hidden>
        <PhoneFrame>
          <div className="demo-scan-layer absolute inset-0 bg-ink-950">
            <Image src={photo("conference-hall")} alt="" fill sizes="264px" className="object-cover opacity-30 blur-[2px]" />
            <div className="absolute inset-x-0 top-9 z-10 flex items-center gap-2 px-4 text-[0.6rem] text-ivory-100">
              <LogoMark tone="dark" className="size-4" /> Rooftop Sessions · <span className="text-zest-400">212</span> in
            </div>
            <div className="absolute left-1/2 top-1/2 w-[62%] -translate-x-1/2 -translate-y-1/2 rounded-lg bg-ivory-50 p-3 shadow-pop">
              <div className="aspect-square [&_svg]:size-full" dangerouslySetInnerHTML={{ __html: qr }} />
            </div>
            {["left-[14%] top-[27%] border-l-[3px] border-t-[3px] rounded-tl-lg", "right-[14%] top-[27%] border-r-[3px] border-t-[3px] rounded-tr-lg", "left-[14%] bottom-[27%] border-l-[3px] border-b-[3px] rounded-bl-lg", "right-[14%] bottom-[27%] border-r-[3px] border-b-[3px] rounded-br-lg"].map((c) => (
              <span key={c} className={cn("absolute size-7 border-zest-400", c)} />
            ))}
            <span className="demo-sweep absolute inset-x-[16%] h-0.5 bg-zest-400 shadow-[0_0_14px_3px_rgb(200_241_105/0.7)]" />
          </div>
          <div className="demo-admit-layer absolute inset-0 flex flex-col items-center justify-center bg-grove-600 px-6 text-center text-white">
            <CheckCircle2 className="size-16" strokeWidth={1.6} />
            <p className="mt-4 font-display text-3xl font-semibold">Admit</p>
            <p className="mt-2 text-base font-medium">Amara Nwosu</p>
            <p className="text-xs opacity-80">VIP · Ticket 1 of 2</p>
            <span className="mt-8 rounded-full bg-white px-4 py-2 text-xs font-semibold text-ink-900">Scan next</span>
          </div>
        </PhoneFrame>
        <div className="pop-loop absolute -right-10 bottom-20 flex items-center gap-2 rounded-full bg-ivory-50 px-3.5 py-2 text-xs font-medium text-ink-900 shadow-pop">
          <span className="size-2 rounded-full bg-grove-500" /> Checked in · 0.4s
        </div>
      </div>
    </div>
  );
}

/** Organizer dashboard preview with animated figures (illustrative sample data). */
export function DashboardMockup() {
  const bars = [32, 48, 41, 66, 58, 82, 74, 96, 88, 100, 92, 78];
  const tiers = [
    ["Early bird", 100, "50 / 50"],
    ["Regular", 72, "216 / 300"],
    ["VIP", 41, "10 / 24"],
  ] as const;
  return (
    <Reveal>
      <BrowserFrame>
        <div className="grid gap-4 p-5 text-ink-900 sm:grid-cols-3">
          {[
            ["Your payout", 3_416_750, "₦"],
            ["Tickets issued", 276, ""],
            ["Checked in", 212, ""],
          ].map(([label, n, prefix]) => (
            <div key={label as string} className="rounded-lg border border-ivory-300 bg-white p-3.5">
              <p className="text-[0.7rem] text-ink-500">{label}</p>
              <p className="mt-1.5 font-display text-xl font-semibold">
                <CountUp to={n as number} prefix={prefix as string} />
              </p>
            </div>
          ))}
          <div className="rounded-lg border border-ivory-300 bg-white p-4 sm:col-span-2">
            <div className="flex items-center justify-between text-[0.7rem] text-ink-500">
              <span>Sales, last 12 days</span>
              <span className="flex items-center gap-1 text-grove-600">
                <TrendingUp className="size-3" /> +38%
              </span>
            </div>
            <Reveal className="mt-3 flex h-24 items-end gap-1.5">
              {bars.map((h, i) => (
                <span key={i} className="grow-y flex-1 rounded-t-sm bg-grove-500/80" style={{ height: `${h}%`, ["--reveal-i" as string]: i }} />
              ))}
            </Reveal>
          </div>
          <div className="rounded-lg border border-ivory-300 bg-white p-4">
            <p className="text-[0.7rem] text-ink-500">By tier</p>
            <Reveal className="mt-3 space-y-3">
              {tiers.map(([name, pct, label], i) => (
                <div key={name}>
                  <div className="flex justify-between text-[0.65rem]">
                    <span className="font-medium">{name}</span>
                    <span className="text-ink-500">{label}</span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-ivory-200">
                    <div className="grow-x h-full rounded-full bg-grove-500" style={{ width: `${pct}%`, ["--reveal-i" as string]: i }} />
                  </div>
                </div>
              ))}
            </Reveal>
          </div>
          <div className="rounded-lg border border-ivory-300 bg-white p-4 sm:col-span-3">
            <p className="text-[0.7rem] text-ink-500">Recent orders</p>
            <ul className="mt-2 divide-y divide-ivory-200 text-[0.75rem]">
              {[
                ["Tobi A.", "2 × Regular", "₦30,000", "just now"],
                ["Kemi O.", "1 × VIP", "₦50,000", "4 min ago"],
                ["Uche E.", "4 × Regular", "₦60,000", "11 min ago"],
              ].map(([n, q, a, t]) => (
                <li key={n} className="flex items-center justify-between py-2">
                  <span>
                    <span className="font-medium">{n}</span> <span className="text-ink-500">· {q}</span>
                  </span>
                  <span className="text-ink-500">
                    <span className="font-display font-semibold text-ink-900">{a}</span> · {t}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </BrowserFrame>
      <p className="mt-3 text-center text-xs text-ink-400">Illustrative preview of the organizer dashboard</p>
    </Reveal>
  );
}

/** Animated explanation of how a payment is split between organizer and Grove Ticket (scales as one SVG). */
export function PayoutSplit({ feePercent }: { feePercent: number }) {
  const total = 10_000;
  const fee = Math.round((total * feePercent) / 100);
  const fmt = (n: number) => `₦${n.toLocaleString("en-NG")}`;
  const toOrg = "M176 130 C 300 130, 320 62, 424 62";
  const toFee = "M176 130 C 300 130, 320 198, 424 198";
  return (
    <figure>
      <svg viewBox="0 0 640 260" className="w-full" role="img" aria-labelledby="split-desc">
        <desc id="split-desc">
          A guest pays {fmt(total)}. Paystack splits it automatically: {fmt(total - fee)} to the organizer&apos;s bank and {fmt(fee)} ({feePercent}%) to Grove Ticket.
        </desc>
        <path d={toOrg} fill="none" stroke="#2FBF84" strokeOpacity="0.55" strokeWidth="2" />
        <path d={toFee} fill="none" stroke="#2FBF84" strokeOpacity="0.35" strokeWidth="2" strokeDasharray="4 6" />
        <g className="motion-dots">
          {[0, 0.9, 1.8].map((d) => (
            <circle key={d} r="5" fill="#C8F169">
              <animateMotion dur="2.7s" begin={`${d}s`} repeatCount="indefinite" path={toOrg} />
            </circle>
          ))}
          <circle r="4" fill="#6FD3A4">
            <animateMotion dur="2.7s" begin="1.3s" repeatCount="indefinite" path={toFee} />
          </circle>
        </g>
        <g>
          <rect x="16" y="92" width="160" height="76" rx="14" fill="#ffffff" fillOpacity="0.08" stroke="#ffffff" strokeOpacity="0.16" />
          <text x="96" y="122" textAnchor="middle" fill="#a9b0ab" fontSize="17">Guest pays</text>
          <text x="96" y="150" textAnchor="middle" fill="#ffffff" fontSize="27" fontWeight="600" fontFamily="var(--font-display)">{fmt(total)}</text>
        </g>
        <g>
          <rect x="424" y="24" width="200" height="76" rx="14" fill="#0b7a53" />
          <text x="524" y="54" textAnchor="middle" fill="#cfeedd" fontSize="17">Organizer&apos;s bank</text>
          <text x="524" y="82" textAnchor="middle" fill="#ffffff" fontSize="27" fontWeight="600" fontFamily="var(--font-display)">{fmt(total - fee)}</text>
        </g>
        <g>
          <rect x="424" y="160" width="200" height="76" rx="14" fill="#ffffff" fillOpacity="0.08" stroke="#ffffff" strokeOpacity="0.16" />
          <text x="524" y="190" textAnchor="middle" fill="#a9b0ab" fontSize="17">Grove Ticket · {feePercent}%</text>
          <text x="524" y="218" textAnchor="middle" fill="#C8F169" fontSize="27" fontWeight="600" fontFamily="var(--font-display)">{fmt(fee)}</text>
        </g>
      </svg>
    </figure>
  );
}

const CATEGORY_TILES = [
  ["Music", "music-purple-crowd"],
  ["Nightlife", "nightlife-tunnel"],
  ["Conference", "conference-audience"],
  ["Food & Drink", "food-dining"],
  ["Arts & Culture", "arts-brushes"],
  ["Community", "community-friends"],
  ["Workshop", "workshop-room"],
  ["Tech", "tech-circuit"],
  ["Sports & Fitness", "sports-track"],
  ["Business", "business-laptop"],
] as const;

/** Auto-scrolling rail of category photo tiles linking into discovery filters. */
export function CategoryRail() {
  const tiles = [...CATEGORY_TILES, ...CATEGORY_TILES];
  return (
    <div className="relative overflow-hidden [mask-image:linear-gradient(90deg,transparent,#000_6%,#000_94%,transparent)]">
      <ul className="marquee gap-4 py-2">
        {tiles.map(([name, img], i) => (
          <li key={`${name}-${i}`} aria-hidden={i >= CATEGORY_TILES.length || undefined}>
            <Link
              href={`/events?category=${encodeURIComponent(name)}`}
              tabIndex={i >= CATEGORY_TILES.length ? -1 : undefined}
              className="group relative block h-44 w-64 overflow-hidden rounded-xl"
            >
              <Image src={photo(img)} alt="" fill sizes="256px" className="object-cover transition-transform duration-700 group-hover:scale-105" />
              <span className="absolute inset-0 bg-gradient-to-t from-ink-950/85 via-ink-950/20 to-transparent" />
              <span className="absolute bottom-3.5 left-4 font-display text-lg font-semibold text-white">{name}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function VenueChip({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center gap-2.5 rounded-xl bg-ivory-50 px-3.5 py-2.5 text-ink-900 shadow-pop", className)}>
      <span className="relative flex size-8 items-center justify-center rounded-lg bg-grove-600 text-white">
        <ScanLine className="size-4" />
      </span>
      <span className="text-xs leading-tight">
        <span className="block font-semibold">Admitted · Amara N.</span>
        <span className="flex items-center gap-1 text-ink-500">
          <MapPin className="size-3" /> The Deck, Lagos
        </span>
      </span>
    </div>
  );
}
