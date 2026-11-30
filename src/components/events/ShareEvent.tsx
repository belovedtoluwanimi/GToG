"use client";

import { useEffect, useState } from "react";
import { Check, Copy, Download, Mail, Share2 } from "lucide-react";
import { shareLinks, type ShareInput, type ShareTarget } from "@/lib/share";
import { cn } from "@/lib/cn";

const TARGETS: { key: Exclude<ShareTarget, "email">; label: string; icon: React.ReactNode }[] = [
  { key: "whatsapp", label: "WhatsApp", icon: <BrandIcon d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.3-.4.8-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.2 2.2 2.2 0 0 0 .1-1.3c0-.1-.2-.2-.4-.3Z" /> },
  { key: "facebook", label: "Facebook", icon: <BrandIcon d="M22 12a10 10 0 1 0-11.6 9.9v-7H7.9V12h2.5V9.8c0-2.5 1.5-3.9 3.8-3.9 1.1 0 2.2.2 2.2.2v2.5h-1.3c-1.2 0-1.6.8-1.6 1.6V12h2.8l-.4 2.9h-2.3v7A10 10 0 0 0 22 12Z" /> },
  { key: "x", label: "X", icon: <BrandIcon d="M17.8 3h3.1l-6.8 7.7L22 21h-6.2l-4.9-6.4L5.3 21H2.2l7.2-8.3L1.8 3h6.4l4.4 5.8L17.8 3Zm-1.1 16.2h1.7L7.4 4.7H5.6l11.1 14.5Z" /> },
  { key: "linkedin", label: "LinkedIn", icon: <BrandIcon d="M20.4 20.5h-3.6v-5.6c0-1.3 0-3-1.8-3s-2.1 1.4-2.1 2.9v5.7H9.3V9h3.4v1.6c.5-.9 1.6-1.8 3.4-1.8 3.6 0 4.3 2.4 4.3 5.5v6.2ZM5.3 7.4a2.1 2.1 0 1 1 0-4.2 2.1 2.1 0 0 1 0 4.2ZM7.1 20.5H3.6V9h3.5v11.5ZM22.2 0H1.8C.8 0 0 .8 0 1.7v20.6c0 .9.8 1.7 1.8 1.7h20.4c1 0 1.8-.8 1.8-1.7V1.7C24 .8 23.2 0 22.2 0Z" /> },
  { key: "telegram", label: "Telegram", icon: <BrandIcon d="M21.9 4.4 18.8 19c-.2 1-.8 1.3-1.7.8l-4.6-3.4-2.2 2.1c-.3.3-.5.5-1 .5l.3-4.7 8.6-7.8c.4-.3-.1-.5-.6-.2L7 13l-4.6-1.4c-1-.3-1-1 .2-1.5L20.5 3.3c.8-.3 1.6.2 1.4 1.1Z" /> },
];

function InstagramIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

function BrandIcon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden>
      <path d={d} />
    </svg>
  );
}

/**
 * Share an event: the phone's own share sheet (reaches Instagram, Snapchat, SMS…), direct links to the
 * big platforms and email, copy link, and (for organizers) a QR code to put on flyers.
 */
export function ShareEvent({
  url,
  title,
  text,
  qrDataUrl,
  slug,
  compact = false,
}: ShareInput & { qrDataUrl?: string; slug?: string; compact?: boolean }) {
  const links = shareLinks({ url, title, text });
  const [canNativeShare, setCanNativeShare] = useState(false);
  const [copied, setCopied] = useState(false);
  const [igNote, setIgNote] = useState<string | null>(null);

  /**
   * Instagram can't be opened with a link from the web. Instead: make a story image of the event and copy
   * the link. On phones, the share sheet sends the image straight to Instagram; elsewhere it downloads.
   */
  async function shareToInstagram() {
    setIgNote("Preparing your story image…");
    await navigator.clipboard?.writeText(url).catch(() => undefined);
    try {
      const res = await fetch(`/events/${slug}/story`);
      if (!res.ok) throw new Error("image");
      const blob = await res.blob();
      const file = new File([blob], `${slug ?? "event"}-story.png`, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title }).catch(() => undefined);
        setIgNote("Link copied. In Instagram, add a Link sticker to your story and paste it.");
        return;
      }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = file.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
      setIgNote("Story image downloaded and link copied. Post the image to your Instagram story, then add a Link sticker and paste the link (or put it in your bio).");
    } catch {
      setIgNote("Link copied. Paste it into your Instagram bio or a Link sticker on your story.");
    }
  }

  useEffect(() => {
    // navigator.share only exists in the browser, and mostly on phones.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCanNativeShare(typeof navigator !== "undefined" && typeof navigator.share === "function");
  }, []);

  const chip = cn(
    "inline-flex items-center gap-2 rounded-md border border-ivory-400 bg-ivory-50 font-medium text-ink-800 transition-colors hover:border-ink-300 hover:bg-white",
    compact ? "px-2.5 py-1.5 text-xs" : "px-3 py-2 text-sm",
  );

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {canNativeShare ? (
          <button
            type="button"
            className={cn(chip, "border-grove-600 bg-grove-600 text-white hover:border-grove-700 hover:bg-grove-700")}
            onClick={() => navigator.share({ title, text, url }).catch(() => undefined)}
          >
            <Share2 className="size-4" aria-hidden /> Share
          </button>
        ) : null}
        {TARGETS.map((t) => (
          <a key={t.key} href={links[t.key]} target="_blank" rel="noopener noreferrer" className={chip} aria-label={`Share on ${t.label}`}>
            {t.icon}
            <span className={compact ? "sr-only sm:not-sr-only" : undefined}>{t.label}</span>
          </a>
        ))}
        {slug ? (
          <button type="button" className={chip} onClick={() => void shareToInstagram()} aria-label="Share on Instagram">
            <InstagramIcon />
            <span className={compact ? "sr-only sm:not-sr-only" : undefined}>Instagram</span>
          </button>
        ) : null}
        <a href={links.email} className={chip} aria-label="Share by email">
          <Mail className="size-4" aria-hidden />
          <span className={compact ? "sr-only sm:not-sr-only" : undefined}>Email</span>
        </a>
        <button
          type="button"
          className={chip}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url);
              setCopied(true);
              setTimeout(() => setCopied(false), 1800);
            } catch {
              setCopied(false);
            }
          }}
        >
          {copied ? <Check className="size-4 text-grove-600" aria-hidden /> : <Copy className="size-4" aria-hidden />}
          <span aria-live="polite">{copied ? "Copied" : "Copy link"}</span>
        </button>
      </div>

      {igNote ? (
        <p className="mt-3 text-sm text-ink-600" role="status">
          {igNote}
        </p>
      ) : null}

      {qrDataUrl ? (
        <div className="mt-5 flex flex-wrap items-center gap-4 rounded-lg border border-ivory-300 bg-white p-4">
          {/* eslint-disable-next-line @next/next/no-img-element -- generated data URL */}
          <img src={qrDataUrl} alt={`QR code that opens the ${title} event page`} className="size-24 shrink-0" />
          <div className="min-w-0 flex-1 text-sm">
            <p className="font-medium text-ink-900">QR code for flyers and posters</p>
            <p className="mt-0.5 text-ink-500">Scanning it opens your event page, where people can get tickets.</p>
            <a href={qrDataUrl} download={`${slug ?? "event"}-qr.png`} className="mt-2 inline-flex items-center gap-1.5 font-medium text-grove-700 hover:text-grove-800">
              <Download className="size-4" aria-hidden /> Download QR code
            </a>
          </div>
        </div>
      ) : null}
    </div>
  );
}
