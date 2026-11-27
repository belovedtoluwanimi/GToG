"use client";

import { useEffect, useRef, type ElementType, type ReactNode, type CSSProperties } from "react";

/**
 * Fades/raises its content into place the first time it scrolls into view.
 * `index` staggers siblings. Content is fully visible with reduced motion or if JS is unavailable.
 */
export function Reveal({
  children,
  as: Tag = "div",
  index = 0,
  className,
  style,
}: {
  children: ReactNode;
  as?: ElementType;
  index?: number;
  className?: string;
  style?: CSSProperties;
}) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") {
      el.dataset.revealed = "true";
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            (e.target as HTMLElement).dataset.revealed = "true";
            io.unobserve(e.target);
          }
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.12 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <Tag ref={ref} data-reveal="" className={className} style={{ ...style, ["--reveal-i" as string]: index }}>
      {children}
    </Tag>
  );
}
