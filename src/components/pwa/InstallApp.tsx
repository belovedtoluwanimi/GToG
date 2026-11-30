"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Download, EllipsisVertical, PlusSquare, Share, X } from "lucide-react";
import { INSTALL_EVENT } from "./AppShell";
import { cn } from "@/lib/cn";

type Mode = "hidden" | "prompt" | "ios" | "android";

/** Instagram, Facebook, WhatsApp, TikTok and similar open links in their own browser, which can't install apps. */
function inAppBrowser() {
  return /Instagram|FBAN|FBAV|FB_IAB|WhatsApp|Snapchat|TikTok|musical_ly|BytedanceWebview|Twitter|LinkedInApp|Line\//i.test(navigator.userAgent);
}

function subscribe(cb: () => void) {
  window.addEventListener(INSTALL_EVENT, cb);
  const mq = window.matchMedia("(display-mode: standalone)");
  mq.addEventListener("change", cb);
  return () => {
    window.removeEventListener(INSTALL_EVENT, cb);
    mq.removeEventListener("change", cb);
  };
}

function currentMode(): Mode {
  const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (standalone) return "hidden"; // already running as the app
  if (window.__gtInstallPrompt) return "prompt";
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  if (ios) return "ios";
  // Android without a ready prompt: Chrome hasn't offered one-tap install (yet), or this is another
  // browser. Still show the button, and explain how to add it from the browser's own menu.
  return /Android/i.test(ua) ? "android" : "hidden";
}

/**
 * "Install the app": uses the browser's install prompt where there is one (Android, desktop Chrome/Edge).
 * Otherwise, on phones, it shows how to add the app from the browser's own menu: always on iPhone/iPad
 * (no prompt exists there), and on Android whenever Chrome hasn't offered one, so the button the
 * landing-page walkthrough points to is always in the menu. Hidden once running as the installed app.
 */
export function InstallApp({ className, label = "Install the app" }: { className?: string; label?: string }) {
  const mode = useSyncExternalStore(subscribe, currentMode, () => "hidden" as Mode);
  const [steps, setSteps] = useState<"ios" | "android" | null>(null);

  if (mode === "hidden") return null;
  return (
    <>
      <button
        type="button"
        className={className}
        onClick={async () => {
          if (mode === "ios" || mode === "android") return setSteps(mode);
          const prompt = window.__gtInstallPrompt;
          if (!prompt) return;
          await prompt.prompt();
          await prompt.userChoice.catch(() => null);
          window.__gtInstallPrompt = null; // a prompt can only be used once
          window.dispatchEvent(new Event(INSTALL_EVENT));
        }}
      >
        <Download className="size-4 shrink-0" aria-hidden /> {label}
      </button>
      {steps ? <ManualSteps platform={steps} onClose={() => setSteps(null)} /> : null}
    </>
  );
}

function ManualSteps({ platform, onClose }: { platform: "ios" | "android"; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  const inApp = inAppBrowser();
  const browser = platform === "ios" ? "Safari" : "Chrome";

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-ink-950/50 p-4 sm:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="install-steps-title"
        className="w-full max-w-sm rounded-xl bg-ivory-50 p-6 text-ink-900 shadow-xl animate-fade-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <h2 id="install-steps-title" className="font-display text-lg font-semibold">
            Add Grove Ticket to your {platform === "ios" ? "Home Screen" : "home screen"}
          </h2>
          <button type="button" onClick={onClose} className="-m-1 rounded-sm p-1 text-ink-500 hover:text-ink-900" aria-label="Close" autoFocus>
            <X className="size-5" aria-hidden />
          </button>
        </div>
        {inApp ? (
          <p className="mt-4 rounded-md bg-warn-50 p-3 text-sm leading-relaxed text-ink-800">
            You&apos;re in an app&apos;s built-in browser, which can&apos;t add apps. Tap the app&apos;s menu (usually ⋯ or ⋮ at the top) and choose{" "}
            <strong>Open in {platform === "ios" ? "Safari" : "Chrome"}</strong> (or &ldquo;Open in browser&rdquo;), then follow these steps there.
          </p>
        ) : null}
        <ol className="mt-5 space-y-4 text-sm">
          {platform === "ios" ? (
            <>
              <Step n={1}>
                Tap the <strong>Share</strong> button <Share className="inline size-4 align-text-bottom text-grove-700" aria-label="Share icon" /> in
                Safari&apos;s toolbar.
              </Step>
              <Step n={2}>
                Scroll down and tap <strong>Add to Home Screen</strong>{" "}
                <PlusSquare className="inline size-4 align-text-bottom text-grove-700" aria-label="Add to Home Screen icon" />.
              </Step>
              <Step n={3}>
                Tap <strong>Add</strong>. Grove Ticket now opens from your Home Screen like any other app.
              </Step>
            </>
          ) : (
            <>
              <Step n={1}>
                Tap Chrome&apos;s menu <EllipsisVertical className="inline size-4 align-text-bottom text-grove-700" aria-label="three dots" /> at the
                top right of the screen (next to the address bar).
              </Step>
              <Step n={2}>
                Tap <strong>Add to home screen</strong> (on some phones it says <strong>Install app</strong>).
              </Step>
              <Step n={3}>
                Tap <strong>Install</strong>. Grove Ticket now opens from your home screen like any other app.
              </Step>
            </>
          )}
        </ol>
        <p className="mt-5 text-xs text-ink-500">
          {platform === "ios"
            ? "In Chrome on iPhone, the Share button is in the address bar. If you don't see Add to Home Screen, open this page in Safari."
            : "Using Samsung Internet? Tap the ☰ menu at the bottom, then Add page to → Home screen."}
          {inApp ? null : ` These steps are for ${browser}.`}
        </p>
      </div>
    </div>,
    document.body,
  );
}

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className={cn("flex size-6 shrink-0 items-center justify-center rounded-full bg-grove-50 text-xs font-semibold text-grove-700")}>{n}</span>
      <span className="leading-relaxed">{children}</span>
    </li>
  );
}
