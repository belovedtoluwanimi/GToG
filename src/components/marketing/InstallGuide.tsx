"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, Download, Lock, Menu, Pause, Play, PlusSquare, RotateCcw, Search, Share, Sparkles, Ticket, X } from "lucide-react";
import { PhoneFrame } from "./Frames";
import { InstallApp } from "@/components/pwa/InstallApp";
import { cn } from "@/lib/cn";

type Platform = "android" | "iphone";
type Step = { title: string; body: string; screen: React.ReactNode };

const STEP_MS = 3200;
const HOST = "g-to-g.vercel.app";

/**
 * "How to install the app": a short animated walkthrough on a phone, for Android (Chrome) and iPhone
 * (Safari). Plays like a video with play/pause, replay and per-step progress, and can be stepped through
 * by hand. Starts paused for people who prefer reduced motion.
 */
export function InstallGuide() {
  const [platform, setPlatform] = useState<Platform>("android");
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(true);
  const steps = platform === "android" ? ANDROID : IPHONE;

  useEffect(() => {
    // Guess the visitor's phone, and respect reduced motion. Runs once, in the browser only.
    const ua = navigator.userAgent;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) setPlatform("iphone");
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) setPlaying(false);
  }, []);

  useEffect(() => {
    if (!playing) return;
    const id = setTimeout(() => setStep((s) => (s + 1) % steps.length), STEP_MS);
    return () => clearTimeout(id);
  }, [playing, step, steps.length]);

  const choose = (p: Platform) => {
    setPlatform(p);
    setStep(0);
  };

  return (
    <div className="grid items-center gap-12 lg:grid-cols-[1fr_auto]">
      <div>
        <div role="tablist" aria-label="Phone type" className="inline-flex rounded-full border border-white/15 bg-white/5 p-1">
          {(
            [
              ["android", "Android"],
              ["iphone", "iPhone"],
            ] as const
          ).map(([p, label]) => (
            <button
              key={p}
              role="tab"
              type="button"
              aria-selected={platform === p}
              onClick={() => choose(p)}
              className={cn(
                "rounded-full px-5 py-2 text-sm font-semibold transition-colors",
                platform === p ? "bg-zest-400 text-ink-900" : "text-ivory-200/80 hover:text-ivory-50",
              )}
            >
              {label}
            </button>
          ))}
        </div>

        <ol className="mt-8 space-y-2" aria-label={`Steps for ${platform === "android" ? "Android" : "iPhone"}`}>
          {steps.map((s, i) => (
            <li key={s.title}>
              <button
                type="button"
                onClick={() => {
                  setStep(i);
                  setPlaying(false);
                }}
                aria-current={i === step ? "step" : undefined}
                className={cn("flex w-full gap-4 rounded-lg p-3 text-left transition-all", i === step ? "bg-white/[0.07] opacity-100" : "opacity-50 hover:opacity-80")}
              >
                <span
                  className={cn(
                    "flex size-9 shrink-0 items-center justify-center rounded-full border font-display text-sm font-semibold",
                    i === step ? "border-zest-400 bg-zest-400 text-ink-900" : "border-white/20 text-zest-400",
                  )}
                >
                  {i + 1}
                </span>
                <span>
                  <span className="block font-semibold text-white">{s.title}</span>
                  <span className="mt-0.5 block text-sm leading-relaxed text-ink-300">{s.body}</span>
                </span>
              </button>
            </li>
          ))}
        </ol>

        <div className="mt-8 flex flex-wrap items-center gap-3">
          <InstallApp
            label="Install it now"
            className="inline-flex items-center gap-2 rounded-md bg-zest-400 px-5 py-3 text-sm font-semibold text-ink-900 hover:bg-zest-300"
          />
          <p className="text-sm text-ink-300">It&apos;s free, takes seconds, and uses almost no storage.</p>
        </div>
      </div>

      <div className="order-first mx-auto w-[16.5rem] lg:order-none">
        <PhoneFrame>
          <div key={`${platform}-${step}`} className="absolute inset-0 animate-fade-in" aria-hidden>
            {steps[step].screen}
          </div>
        </PhoneFrame>

        {/* Video-style controls: progress per step, play/pause, replay. */}
        <div className="mt-5 flex items-center gap-3">
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-ivory-50 hover:bg-white/20"
            aria-label={playing ? "Pause walkthrough" : "Play walkthrough"}
          >
            {playing ? <Pause className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}
          </button>
          <div className="flex flex-1 gap-1.5">
            {steps.map((s, i) => (
              <span key={s.title} className="h-1 flex-1 overflow-hidden rounded-full bg-white/15">
                <span
                  key={`${platform}-${step}-${playing}`}
                  className={cn("block h-full rounded-full bg-zest-400", i < step ? "w-full" : i > step ? "w-0" : playing ? "install-progress" : "w-full")}
                  style={i === step && playing ? { animationDuration: `${STEP_MS}ms` } : undefined}
                />
              </span>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              setStep(0);
              setPlaying(true);
            }}
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-ivory-50 hover:bg-white/20"
            aria-label="Start again"
          >
            <RotateCcw className="size-4" aria-hidden />
          </button>
        </div>
        <p className="mt-3 text-center text-xs text-ink-400" aria-live="polite">
          Step {step + 1} of {steps.length}: {steps[step].title}
        </p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ Screens */

/** See-through ring that shows where to tap, without hiding the label under it. Positioned in % of its box. */
function Tap({ x, y }: { x: string; y: string }) {
  return (
    <span className="pointer-events-none absolute z-30" style={{ left: x, top: y }}>
      <span className="absolute size-8 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-zest-400 [animation:ping-soft_1.2s_ease-out_infinite]" />
      <span className="absolute size-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-[2.5px] border-zest-400 bg-zest-400/15 shadow-[0_0_0_2px_rgba(14,19,17,0.35)]" />
    </span>
  );
}

function SiteHome({ dim = false }: { dim?: boolean }) {
  return (
    <div className={cn("absolute inset-0 flex flex-col bg-ivory-100", dim && "opacity-40")}>
      <div className="flex items-center justify-between bg-ivory-50 px-3 py-2.5">
        <span className="flex items-center gap-1.5">
          <AppIcon className="size-5 rounded-md" />
          <span className="font-display text-[0.7rem] font-semibold text-ink-900">Grove Ticket</span>
        </span>
        <Menu className="size-4 text-ink-900" />
      </div>
      <div className="bg-ink-950 px-3 pb-5 pt-4 text-ivory-50">
        <p className="text-[0.5rem] uppercase tracking-widest text-zest-400">Lagos · This week</p>
        <p className="mt-1 font-display text-[0.95rem] font-semibold leading-tight">Find events worth showing up for.</p>
        <div className="mt-3 flex items-center gap-1.5 rounded-md bg-white/10 px-2 py-1.5 text-[0.55rem] text-ivory-200/80">
          <Search className="size-3" /> Search events
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 p-3">
        {["bg-grove-700", "bg-[#6b3fa0]", "bg-[#b8562b]", "bg-grove-900"].map((c) => (
          <div key={c} className="overflow-hidden rounded-md bg-ivory-50 shadow-sm">
            <div className={cn("h-12", c)} />
            <div className="space-y-1 p-1.5">
              <div className="h-1.5 w-4/5 rounded bg-ink-900/70" />
              <div className="h-1 w-1/2 rounded bg-ink-900/30" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function AppIcon({ className }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- tiny static icon in an illustration
    <img src="/pwa/icon-192.png" alt="" className={className} />
  );
}

function ChromeBar() {
  return (
    <div className="flex items-center gap-1.5 bg-[#f1f3f4] px-2.5 pb-2 pt-8">
      <span className="flex flex-1 items-center gap-1 truncate rounded-full bg-white px-2.5 py-1 text-[0.55rem] text-ink-700">
        <Lock className="size-2.5 shrink-0" /> {HOST}
      </span>
      <span className="text-[0.8rem] leading-none text-ink-700">⋮</span>
    </div>
  );
}

function SafariBar() {
  return (
    <div className="absolute inset-x-0 bottom-0 z-10 bg-[#f7f7f7]/95 px-3 pb-4 pt-2 backdrop-blur">
      <div className="flex items-center justify-center gap-1 rounded-lg bg-[#e9e9eb] py-1.5 text-[0.55rem] text-ink-800">
        <Lock className="size-2.5" /> {HOST}
      </div>
      <div className="mt-2 flex items-center justify-between px-2 text-[#007aff]">
        <ChevronLeft className="size-4" />
        <ChevronLeft className="size-4 rotate-180 opacity-40" />
        <Share className="size-4" />
        <span className="text-[0.7rem]">▢</span>
        <span className="text-[0.7rem]">⧉</span>
      </div>
    </div>
  );
}

function HomeScreen({ installed, tapIcon }: { installed: boolean; tapIcon?: boolean }) {
  const apps = ["bg-[#34a853]", "bg-[#4285f4]", "bg-[#fbbc05]", "bg-[#ea4335]", "bg-[#25d366]", "bg-[#1877f2]", "bg-[#e1306c]"];
  return (
    <div className="absolute inset-0 bg-gradient-to-b from-[#2d5f4f] via-[#1f3d4a] to-[#141b2b] px-4 pt-14">
      <p className="text-center font-display text-3xl font-light text-white/90">9:41</p>
      <div className="mt-8 grid grid-cols-4 gap-x-3 gap-y-4">
        {apps.map((c) => (
          <span key={c} className="flex flex-col items-center gap-1">
            <span className={cn("size-10 rounded-xl", c)} />
            <span className="h-1 w-7 rounded bg-white/40" />
          </span>
        ))}
        {installed ? (
          <span className="relative flex flex-col items-center gap-1 animate-pop">
            <AppIcon className="size-10 rounded-xl" />
            <span className="text-[0.45rem] font-medium text-white">Grove Ticket</span>
            {tapIcon ? <Tap x="50%" y="40%" /> : null}
          </span>
        ) : null}
      </div>
    </div>
  );
}

function AppOpen() {
  return (
    <div className="absolute inset-0 flex flex-col bg-ink-950 text-ivory-50">
      <div className="flex items-center justify-between px-3 pb-2.5 pt-9">
        <span className="flex items-center gap-1.5">
          <AppIcon className="size-5 rounded-md" />
          <span className="font-display text-[0.7rem] font-semibold">Grove Ticket</span>
        </span>
        <Ticket className="size-4 text-zest-400" />
      </div>
      <div className="mx-3 mt-2 overflow-hidden rounded-xl bg-ivory-50 text-ink-900">
        <div className="h-16 bg-gradient-to-br from-grove-700 to-grove-900 p-2.5 text-ivory-50">
          <p className="text-[0.5rem] text-zest-400">VIP</p>
          <p className="font-display text-[0.8rem] font-semibold">Rooftop Sessions</p>
        </div>
        <div className="grid grid-cols-6 gap-0.5 p-4">
          {Array.from({ length: 36 }, (_, i) => (
            <span key={i} className={cn("aspect-square rounded-[1px]", (i * 7 + (i % 5)) % 3 ? "bg-ink-900" : "bg-transparent")} />
          ))}
        </div>
      </div>
      <p className="mt-auto px-4 pb-6 text-center text-[0.55rem] text-ink-300">Full screen, no browser bar: just like an app.</p>
    </div>
  );
}

const ANDROID: Step[] = [
  {
    title: "Open Grove Ticket in Chrome",
    body: `Go to ${HOST} in Chrome on your Android phone.`,
    screen: (
      <>
        <ChromeBar />
        <div className="relative h-full">
          <SiteHome />
        </div>
      </>
    ),
  },
  {
    title: "Open the menu",
    body: "Tap the menu button ☰ at the top right of the page.",
    screen: (
      <>
        <ChromeBar />
        <div className="relative h-full">
          <SiteHome />
          <Tap x="91%" y="3.5%" />
        </div>
      </>
    ),
  },
  {
    title: "Tap “Install the app”",
    body: "It's at the bottom of the menu. If Chrome can't install it in one tap yet, the button shows you how to add it from Chrome's ⋮ menu instead.",
    screen: (
      <>
        <ChromeBar />
        <div className="relative h-full bg-ivory-100 px-3 pt-3">
          {[
            [Search, "Discover events"],
            [Sparkles, "For organizers"],
          ].map(([I, t]) => {
            const Icon = I as typeof Search;
            return (
              <div key={t as string} className="flex items-center gap-2 rounded-md px-2 py-2.5 text-[0.65rem] font-medium text-ink-800">
                <Icon className="size-3.5 text-ink-500" /> {t as string}
              </div>
            );
          })}
          <div className="relative flex items-center gap-2 rounded-md bg-grove-50 px-2 py-2.5 text-[0.65rem] font-semibold text-grove-700 ring-1 ring-grove-200">
            <Download className="size-3.5" /> Install the app
            <Tap x="40%" y="50%" />
          </div>
        </div>
      </>
    ),
  },
  {
    title: "Confirm with “Install”",
    body: "Chrome asks once. Tap Install.",
    screen: (
      <>
        <ChromeBar />
        <div className="relative h-full">
          <SiteHome dim />
          <div className="absolute inset-x-3 top-[30%] rounded-2xl bg-white p-4 shadow-xl animate-pop">
            <p className="text-[0.75rem] font-semibold text-ink-900">Install app?</p>
            <div className="mt-3 flex items-center gap-2">
              <AppIcon className="size-8 rounded-lg" />
              <span>
                <span className="block text-[0.65rem] font-semibold text-ink-900">Grove Ticket</span>
                <span className="block text-[0.5rem] text-ink-500">{HOST}</span>
              </span>
            </div>
            <div className="relative mt-4 flex justify-end gap-4 text-[0.65rem] font-semibold">
              <span className="text-[#1a73e8]">Cancel</span>
              <span className="relative rounded-full bg-[#1a73e8] px-3 py-1 text-white">
                Install
                <Tap x="50%" y="50%" />
              </span>
            </div>
          </div>
        </div>
      </>
    ),
  },
  {
    title: "Open it from your Home screen",
    body: "Grove Ticket is now an app icon. Tap it any time to see your tickets.",
    screen: <HomeScreen installed tapIcon />,
  },
  {
    title: "That's it",
    body: "It opens full screen, like any other app, and updates by itself.",
    screen: <AppOpen />,
  },
];

const IPHONE: Step[] = [
  {
    title: "Open Grove Ticket in Safari",
    body: `Go to ${HOST} in Safari on your iPhone.`,
    screen: (
      <div className="relative h-full pt-7">
        <div className="relative h-full">
          <SiteHome />
        </div>
        <SafariBar />
      </div>
    ),
  },
  {
    title: "Tap the Share button",
    body: "It's the square with an arrow pointing up, in Safari's bottom bar.",
    screen: (
      <div className="relative h-full pt-7">
        <div className="relative h-full">
          <SiteHome />
        </div>
        <SafariBar />
        <Tap x="50%" y="95.3%" />
      </div>
    ),
  },
  {
    title: "Choose “Add to Home Screen”",
    body: "Scroll down the list if you don't see it straight away.",
    screen: (
      <div className="relative h-full pt-7">
        <div className="relative h-full">
          <SiteHome dim />
        </div>
        <div className="absolute inset-x-0 bottom-0 rounded-t-2xl bg-[#f2f2f7] px-3 pb-6 pt-3 animate-fade-up">
          <div className="flex items-center gap-2 rounded-xl bg-white p-2">
            <AppIcon className="size-7 rounded-md" />
            <span className="text-[0.6rem] font-semibold text-ink-900">Grove Ticket</span>
            <X className="ml-auto size-3 text-ink-400" />
          </div>
          <div className="mt-2 divide-y divide-ink-900/10 rounded-xl bg-white text-[0.6rem] text-ink-900">
            <div className="flex justify-between px-3 py-2">
              Copy <span className="text-ink-400">⧉</span>
            </div>
            <div className="flex justify-between px-3 py-2">
              Add to Reading List <span className="text-ink-400">∞</span>
            </div>
            <div className="relative flex justify-between bg-[#e5f0ff] px-3 py-2 font-semibold">
              Add to Home Screen <PlusSquare className="size-3" />
              <Tap x="35%" y="50%" />
            </div>
            <div className="flex justify-between px-3 py-2">
              Find on Page <Search className="size-3 text-ink-400" />
            </div>
          </div>
        </div>
      </div>
    ),
  },
  {
    title: "Tap “Add”",
    body: "Keep the name “Grove Ticket” and tap Add at the top right.",
    screen: (
      <div className="absolute inset-0 bg-[#f2f2f7] pt-9">
        <div className="flex items-center justify-between px-3 text-[0.65rem]">
          <span className="text-[#007aff]">Cancel</span>
          <span className="font-semibold text-ink-900">Add to Home Screen</span>
          <span className="relative font-semibold text-[#007aff]">
            Add
            <Tap x="50%" y="50%" />
          </span>
        </div>
        <div className="mx-3 mt-5 flex items-center gap-3 rounded-xl bg-white p-3">
          <AppIcon className="size-11 rounded-xl" />
          <span className="flex-1">
            <span className="block border-b border-ink-900/10 pb-1 text-[0.7rem] text-ink-900">Grove Ticket</span>
            <span className="mt-1 block text-[0.5rem] text-ink-400">{HOST}</span>
          </span>
        </div>
        <p className="mx-4 mt-2 text-[0.5rem] leading-snug text-ink-500">An icon will be added to your Home Screen so you can quickly access this website.</p>
      </div>
    ),
  },
  {
    title: "Open it from your Home Screen",
    body: "Grove Ticket is now an app icon. Tap it any time to see your tickets.",
    screen: <HomeScreen installed tapIcon />,
  },
  {
    title: "That's it",
    body: "It opens full screen, like any other app, and updates by itself.",
    screen: <AppOpen />,
  },
];
