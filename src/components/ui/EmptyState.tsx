import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { LogoMark } from "@/components/brand/Logo";

export function EmptyState({
  title,
  description,
  action,
  icon,
  className,
}: {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  icon?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center rounded-lg border border-dashed border-ivory-400 bg-ivory-50/60 px-6 py-14 text-center", className)}>
      <div className="mb-4 text-ink-300">{icon ?? <LogoMark tone="mono" className="size-10" />}</div>
      <h3 className="text-lg font-semibold text-ink-900">{title}</h3>
      {description ? <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-ink-500">{description}</p> : null}
      {action ? <div className="mt-6">{action}</div> : null}
    </div>
  );
}
