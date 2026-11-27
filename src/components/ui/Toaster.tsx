"use client";

import { useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { CheckCircle2, AlertCircle, X } from "lucide-react";
import { cn } from "@/lib/cn";

type Toast = { id: number; message: string; tone: "success" | "error" };

const EVENT = "grove:toast";
const FLASH_COOKIE = "grove_flash";

/** Show a toast from any client component. */
export function toast(message: string, tone: Toast["tone"] = "success") {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { message, tone } }));
}

function readFlash(): Omit<Toast, "id"> | null {
  const match = document.cookie.split("; ").find((c) => c.startsWith(`${FLASH_COOKIE}=`));
  if (!match) return null;
  document.cookie = `${FLASH_COOKIE}=; Max-Age=0; path=/`;
  try {
    const b64 = match.slice(FLASH_COOKIE.length + 1).replace(/-/g, "+").replace(/_/g, "/");
    const bytes = Uint8Array.from(atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4)), (c) => c.charCodeAt(0));
    const parsed = JSON.parse(new TextDecoder().decode(bytes));
    if (typeof parsed?.message === "string") return { message: parsed.message, tone: parsed.tone === "error" ? "error" : "success" };
  } catch {}
  return null;
}

export function Toaster() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const pathname = usePathname();
  const search = useSearchParams();

  useEffect(() => {
    let n = 0;
    const push = (t: Omit<Toast, "id">) => {
      const id = Date.now() + n++;
      setToasts((list) => [...list.slice(-2), { ...t, id }]);
      setTimeout(() => setToasts((list) => list.filter((x) => x.id !== id)), 4500);
    };
    const onToast = (e: Event) => push((e as CustomEvent).detail);
    window.addEventListener(EVENT, onToast);
    const flash = readFlash();
    if (flash) push(flash);
    return () => window.removeEventListener(EVENT, onToast);
  }, [pathname, search]);

  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-0 z-[100] flex flex-col items-center gap-2 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:items-end">
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          className={cn(
            "pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-md bg-ink-900 px-4 py-3 text-sm text-ivory-100 shadow-pop animate-fade-up",
          )}
        >
          {t.tone === "success" ? (
            <CheckCircle2 className="mt-px size-4.5 shrink-0 text-zest-400" aria-hidden />
          ) : (
            <AlertCircle className="mt-px size-4.5 shrink-0 text-[#ff8a80]" aria-hidden />
          )}
          <p className="flex-1 leading-snug">{t.message}</p>
          <button
            type="button"
            onClick={() => setToasts((list) => list.filter((x) => x.id !== t.id))}
            className="-m-1 rounded p-1 text-ink-300 hover:text-white"
            aria-label="Dismiss"
          >
            <X className="size-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
