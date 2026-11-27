"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { AlertTriangle, CameraOff, CheckCircle2, Keyboard, RotateCcw, X, XCircle } from "lucide-react";
import { checkInAction, undoCheckInAction } from "@/lib/actions/organizer";
import { LogoMark } from "@/components/brand/Logo";
import { Spinner } from "@/components/ui/Spinner";
import { cn } from "@/lib/cn";

type Result = Awaited<ReturnType<typeof checkInAction>>;

type BarcodeDetectorLike = { detect(source: CanvasImageSource): Promise<{ rawValue: string }[]> };
declare global {
  interface Window {
    BarcodeDetector?: new (opts: { formats: string[] }) => BarcodeDetectorLike;
  }
}

const RESULT_MS = 2600;

export function Scanner({ eventId, eventTitle, initialCheckedIn, total }: { eventId: string; eventTitle: string; initialCheckedIn: number; total: number }) {
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const busy = useRef(false);
  const lastCode = useRef<{ code: string; at: number } | null>(null);
  const [camera, setCamera] = useState<"starting" | "on" | "denied" | "unavailable">("starting");
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<(Result & { code: string }) | null>(null);
  const [count, setCount] = useState(initialCheckedIn);
  const [manual, setManual] = useState(false);
  const [manualCode, setManualCode] = useState("");
  const dismissTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const submit = useCallback(
    async (raw: string) => {
      const code = raw.trim();
      if (!code || busy.current) return;
      const now = Date.now();
      if (lastCode.current && lastCode.current.code === code && now - lastCode.current.at < 4000) return;
      lastCode.current = { code, at: now };
      busy.current = true;
      setChecking(true);
      clearTimeout(dismissTimer.current);
      let res: Result;
      try {
        res = await checkInAction(eventId, code);
      } catch {
        res = { ok: false, reason: "error", message: "No connection. Check your internet and scan again." };
      }
      setChecking(false);
      setResult({ ...res, code });
      if (res.ok) setCount((c) => c + 1);
      try {
        navigator.vibrate?.(res.ok ? 80 : [60, 60, 60]);
      } catch {}
      dismissTimer.current = setTimeout(() => {
        setResult(null);
        busy.current = false;
      }, res.ok ? RESULT_MS : RESULT_MS + 1500);
    },
    [eventId],
  );

  const next = () => {
    clearTimeout(dismissTimer.current);
    setResult(null);
    busy.current = false;
  };

  useEffect(() => {
    let stream: MediaStream | null = null;
    let raf = 0;
    let stopped = false;
    let last = 0;
    const detector = typeof window !== "undefined" && window.BarcodeDetector ? new window.BarcodeDetector({ formats: ["qr_code"] }) : null;

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) return setCamera("unavailable");
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
      } catch (err) {
        const name = (err as DOMException)?.name;
        setCamera(name === "NotAllowedError" || name === "SecurityError" ? "denied" : "unavailable");
        setManual(true);
        return;
      }
      if (stopped || !video.current) return stream.getTracks().forEach((t) => t.stop());
      video.current.srcObject = stream;
      await video.current.play().catch(() => {});
      setCamera("on");
      loop();
    }

    async function loop() {
      if (stopped) return;
      raf = requestAnimationFrame(loop);
      const v = video.current;
      const now = performance.now();
      if (!v || v.readyState < 2 || busy.current || now - last < 140) return;
      last = now;
      try {
        if (detector) {
          const codes = await detector.detect(v);
          if (codes[0]?.rawValue) submit(codes[0].rawValue);
          return;
        }
        const w = Math.min(640, v.videoWidth);
        const h = Math.round((v.videoHeight / v.videoWidth) * w);
        canvas.current ??= document.createElement("canvas");
        const c = canvas.current;
        c.width = w;
        c.height = h;
        const ctx = c.getContext("2d", { willReadFrequently: true });
        if (!ctx) return;
        ctx.drawImage(v, 0, 0, w, h);
        const found = jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: "dontInvert" });
        if (found?.data) submit(found.data);
      } catch {
        // transient decode errors are expected; keep scanning
      }
    }

    start();
    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
      clearTimeout(dismissTimer.current);
    };
  }, [submit]);

  const tone = result ? (result.ok ? "ok" : "reason" in result && result.reason === "already_used" ? "warn" : "bad") : null;

  return (
    <div className="relative flex min-h-dvh flex-col">
      <header className="relative z-10 flex items-center gap-3 px-4 pb-3 pt-[max(1rem,env(safe-area-inset-top))]">
        <LogoMark tone="dark" className="size-7" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{eventTitle}</p>
          <p className="text-xs text-ink-300" aria-live="polite">
            <span className="font-semibold text-zest-400 tabular-nums">{count}</span> of {total} checked in
          </p>
        </div>
        <Link href={`/organizer/events/${eventId}`} className="flex size-10 items-center justify-center rounded-full bg-white/10 hover:bg-white/20" aria-label="Close scanner">
          <X className="size-5" />
        </Link>
      </header>

      <div className="relative mx-4 flex-1 overflow-hidden rounded-xl bg-ink-900">
        <video ref={video} className="absolute inset-0 size-full object-cover" muted playsInline aria-label="Camera preview" />
        {camera === "on" ? (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="relative aspect-square w-[min(70vw,18rem)]">
              {["left-0 top-0 border-l-4 border-t-4 rounded-tl-xl", "right-0 top-0 border-r-4 border-t-4 rounded-tr-xl", "left-0 bottom-0 border-l-4 border-b-4 rounded-bl-xl", "right-0 bottom-0 border-r-4 border-b-4 rounded-br-xl"].map((c) => (
                <span key={c} className={cn("absolute size-10 border-zest-400", c)} />
              ))}
            </div>
          </div>
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-8 text-center">
            {camera === "starting" ? (
              <>
                <Spinner className="size-6" />
                <p className="text-sm text-ink-300">Starting camera…</p>
              </>
            ) : (
              <>
                <CameraOff className="size-8 text-ink-300" aria-hidden />
                <p className="max-w-xs text-sm text-ink-300">
                  {camera === "denied"
                    ? "Camera access was blocked. Allow camera access in your browser settings, or type ticket codes below."
                    : "No camera is available on this device. Type ticket codes below."}
                </p>
              </>
            )}
          </div>
        )}
        {checking ? (
          <div className="absolute inset-0 flex items-center justify-center bg-ink-950/60">
            <Spinner className="size-8 text-zest-400" />
            <span className="sr-only">Checking ticket</span>
          </div>
        ) : null}
      </div>

      <div className="px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4">
        {manual ? (
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              lastCode.current = null;
              submit(manualCode);
              setManualCode("");
            }}
          >
            <label htmlFor="manual-code" className="sr-only">
              Ticket code
            </label>
            <input
              id="manual-code"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="XXXX-XXXX-XXXX"
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              className="h-12 min-w-0 flex-1 rounded-md border border-white/15 bg-white/5 px-4 font-mono text-base uppercase tracking-wider text-white placeholder:text-ink-500 focus:border-zest-400 focus:outline-none"
            />
            <button type="submit" className="h-12 rounded-md bg-zest-400 px-5 font-semibold text-ink-900 hover:bg-zest-300">
              Check
            </button>
          </form>
        ) : (
          <button type="button" onClick={() => setManual(true)} className="mx-auto flex h-11 items-center gap-2 rounded-full px-4 text-sm text-ink-300 hover:bg-white/10 hover:text-white">
            <Keyboard className="size-4" aria-hidden /> Enter code manually
          </button>
        )}
      </div>

      {result ? (
        <div
          role="alert"
          className={cn(
            "fixed inset-0 z-20 flex flex-col items-center justify-center px-8 text-center animate-fade-in",
            tone === "ok" && "bg-grove-600",
            tone === "warn" && "bg-[#b25e09]",
            tone === "bad" && "bg-danger-600",
          )}
          onClick={next}
        >
          <div className="animate-pop">
            {tone === "ok" ? <CheckCircle2 className="mx-auto size-24" strokeWidth={1.6} /> : tone === "warn" ? <AlertTriangle className="mx-auto size-24" strokeWidth={1.6} /> : <XCircle className="mx-auto size-24" strokeWidth={1.6} />}
          </div>
          <p className="mt-6 font-display text-5xl font-semibold tracking-tight">{result.ok ? "Admit" : tone === "warn" ? "Already used" : "Don't admit"}</p>
          {"holderName" in result && result.holderName ? (
            <p className="mt-4 text-2xl font-medium">
              {result.holderName}
              {"ticketType" in result && result.ticketType ? <span className="block text-base font-normal opacity-85">{result.ticketType}</span> : null}
            </p>
          ) : null}
          {!result.ok ? <p className="mt-4 max-w-sm text-lg opacity-95">{result.message}</p> : null}
          {!result.ok && "checkedInAt" in result && result.checkedInAt ? (
            <p className="mt-2 text-sm opacity-85">First scanned at {new Date(result.checkedInAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</p>
          ) : null}
          <div className="mt-10 flex gap-3">
            <button type="button" onClick={next} className="h-12 rounded-full bg-white px-6 font-semibold text-ink-900">
              Scan next
            </button>
            {result.ok ? (
              <button
                type="button"
                onClick={async (e) => {
                  e.stopPropagation();
                  if (await undoCheckInAction(eventId, result.code)) setCount((c) => Math.max(0, c - 1));
                  next();
                }}
                className="flex h-12 items-center gap-2 rounded-full bg-white/15 px-5 font-medium hover:bg-white/25"
              >
                <RotateCcw className="size-4" aria-hidden /> Undo
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
