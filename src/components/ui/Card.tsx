import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

export function Card({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("rounded-lg border border-ivory-300 bg-ivory-50 shadow-card", className)} {...props} />;
}

export function Stat({ label, value, hint, className }: { label: string; value: React.ReactNode; hint?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("rounded-lg border border-ivory-300 bg-ivory-50 p-5", className)}>
      <dt className="text-[0.8125rem] text-ink-500">{label}</dt>
      <dd className="mt-2 font-display text-[1.75rem] font-semibold leading-none tracking-tight text-ink-900 tabular-nums">{value}</dd>
      {hint ? <dd className="mt-2 text-xs text-ink-500">{hint}</dd> : null}
    </div>
  );
}
