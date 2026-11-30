"use client";

import { useEffect } from "react";

/** The browser's install prompt (Chrome/Edge/Samsung on Android and desktop). Not in TypeScript's DOM types yet. */
export type InstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

declare global {
  interface Window {
    __gtInstallPrompt?: InstallPromptEvent | null;
  }
}

/** Fired on window when installability changes, so install buttons anywhere can re-render. */
export const INSTALL_EVENT = "gt-installable";

/**
 * Mounted once in the root layout: registers the service worker (production only) and keeps hold of the
 * install prompt, which the browser fires once, early, before any install button has rendered.
 */
export function AppShell() {
  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault(); // we show our own "Install the app" button instead of the browser's mini-bar
      window.__gtInstallPrompt = e as InstallPromptEvent;
      window.dispatchEvent(new Event(INSTALL_EVENT));
    };
    const onInstalled = () => {
      window.__gtInstallPrompt = null;
      window.dispatchEvent(new Event(INSTALL_EVENT));
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);

    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {
        // Not fatal: the site works the same without it, just not offline.
      });
    }
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);
  return null;
}
