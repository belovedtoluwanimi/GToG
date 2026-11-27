"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { cn } from "@/lib/cn";

export function CopyButton({ value, label = "Copy", className }: { value: string; label?: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1800);
        } catch {
          setCopied(false);
        }
      }}
      className={cn("inline-flex items-center gap-1.5 rounded-sm px-2 py-1 text-xs font-medium text-ink-500 transition-colors hover:bg-ivory-200 hover:text-ink-900", className)}
      aria-label={copied ? "Copied" : `${label}: ${value}`}
    >
      {copied ? <Check className="size-3.5 text-grove-600" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
      <span aria-live="polite">{copied ? "Copied" : label}</span>
    </button>
  );
}
