import { cn } from "@/lib/cn";

const FRAME =
  "M14 4H34A10 10 0 0 1 44 14V19.5A4.5 4.5 0 0 0 44 28.5V34A10 10 0 0 1 34 44H14A10 10 0 0 1 4 34V28.5A4.5 4.5 0 0 0 4 19.5V14A10 10 0 0 1 14 4Z";
// Leaf (asymmetric vesica, r=34 / r=52) split along the tear line x − y = 8.2 with a 3.6 gap;
// the stub is nudged +1.8/−1.8 along the leaf axis. Intersections are pre-computed.
const LEAF_BODY = "M7 41A34 34 0 0 1 20.37 13.97L31.23 24.83A52 52 0 0 1 7 41Z";
const LEAF_STUB = "M24.28 10.68A34 34 0 0 1 42.8 5.2A52 52 0 0 1 34.63 21.03Z";

type Tone = "light" | "dark" | "mono";

const palette: Record<Tone, { frame: string; body: string; stub: string; text: string; label: string }> = {
  light: { frame: "#0E1311", body: "#0B7A53", stub: "#075E40", text: "#0E1311", label: "#0B7A53" },
  dark: { frame: "#F6F3EC", body: "#2FBF84", stub: "#C8F169", text: "#F6F3EC", label: "#C8F169" },
  mono: { frame: "currentColor", body: "currentColor", stub: "currentColor", text: "currentColor", label: "currentColor" },
};

/** The Grove Ticket symbol: Grove frame with ticket notches, holding a leaf torn at the perforation. */
export function LogoMark({ tone = "light", className, title }: { tone?: Tone; className?: string; title?: string }) {
  const c = palette[tone];
  return (
    <svg viewBox="0 0 48 48" className={cn("shrink-0", className)} role={title ? "img" : undefined} aria-hidden={title ? undefined : true}>
      {title ? <title>{title}</title> : null}
      <path d={FRAME} fill="none" stroke={c.frame} strokeWidth={4.2} />
      <g transform="translate(10.6 10.6) scale(0.56)">
        <path d={LEAF_BODY} fill={c.body} />
        <path d={LEAF_STUB} fill={c.stub} />
      </g>
    </svg>
  );
}

/** Primary lockup: symbol + "Grove" wordmark + tracked "TICKET" label, mirroring Grove Connect. */
export function Logo({ tone = "light", className, compact = false }: { tone?: Tone; className?: string; compact?: boolean }) {
  const c = palette[tone];
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark tone={tone} className={compact ? "size-7" : "size-9"} />
      <span className="flex flex-col leading-none" aria-label="Grove Ticket">
        <span aria-hidden className={cn("font-display font-bold tracking-[-0.02em]", compact ? "text-[1.15rem]" : "text-[1.4rem]")} style={{ color: c.text }}>
          Grove
        </span>
        <span aria-hidden className={cn("font-display font-medium uppercase", compact ? "mt-[3px] text-[0.5rem] tracking-[0.42em]" : "mt-1 text-[0.56rem] tracking-[0.45em]")} style={{ color: c.label }}>
          Ticket
        </span>
      </span>
    </span>
  );
}
