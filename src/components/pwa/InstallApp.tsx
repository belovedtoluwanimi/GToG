"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Download, PlusSquare, Share, X } from "lucide-react";
import { INSTALL_EVENT } from "./AppShell";
import { cn } from "@/lib/cn";

type Mode = "hidden" | "prompt" | "ios";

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
  return ios ? "ios" : "hidden";
}

/**
 * "Install the app": uses the browser's install prompt where there is one (Android, desktop Chrome/Edge),
 * and shows Add to Home Screen steps on iPhone/iPad, which have no prompt. Renders nothing when the app
 * is already installed or the browser can't install it.
 */
export function InstallApp({ className, label = "Install the app" }: { className?: string; label?: string }) {
  const mode = useSyncExternalStore(subscribe, currentMode, () => "hidden" as Mode);
  const [steps, setSteps] = useState(false);

  if (mode === "hidden") return null;
  return (
    <>
      <button
        type="button"
        className={className}
        onClick={async () => {
          if (mode === "ios") return setSteps(true);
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
      {steps ? <IosSteps onClose={() => setSteps(false)} /> : null}
    </>
  );
}

function IosSteps({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-ink-950/50 p-4 sm:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="ios-install-title"
        className="w-full max-w-sm rounded-xl bg-ivory-50 p-6 text-ink-900 shadow-xl animate-fade-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <h2 id="ios-install-title" className="font-display text-lg font-semibold">
            Add Grove Ticket to your Home Screen
          </h2>
          <button type="button" onClick={onClose} className="-m-1 rounded-sm p-1 text-ink-500 hover:text-ink-900" aria-label="Close" autoFocus>
            <X className="size-5" aria-hidden />
          </button>
        </div>
        <ol className="mt-5 space-y-4 text-sm">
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
        </ol>
        <p className="mt-5 text-xs text-ink-500">In Chrome on iPhone, the Share button is in the address bar. If you don&apos;t see Add to Home Screen, open this page in Safari.</p>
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
