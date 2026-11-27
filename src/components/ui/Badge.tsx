import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

type Tone = "neutral" | "success" | "warning" | "danger" | "live" | "dark";

const tones: Record<Tone, string> = {
  neutral: "bg-ivory-200 text-ink-700 ring-ivory-300",
  success: "bg-grove-50 text-grove-700 ring-grove-200",
  warning: "bg-warn-50 text-warn-600 ring-warn-600/20",
  danger: "bg-danger-50 text-danger-700 ring-danger-600/20",
  live: "bg-ink-900 text-zest-400 ring-ink-900",
  dark: "bg-ink-800 text-ivory-100 ring-ink-700",
};

export function Badge({ tone = "neutral", children, className, dot }: { tone?: Tone; children: ReactNode; className?: string; dot?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-xs px-2 py-0.5 text-xs font-medium ring-1 ring-inset", tones[tone], className)}>
      {dot ? <span className="size-1.5 rounded-full bg-current" aria-hidden /> : null}
      {children}
    </span>
  );
}
