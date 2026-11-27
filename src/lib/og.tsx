// Shared drawing helpers for generated Open Graph images (rendered by next/og).
export const OG_SIZE = { width: 1200, height: 630 };

const FRAME =
  "M14 4H34A10 10 0 0 1 44 14V19.5A4.5 4.5 0 0 0 44 28.5V34A10 10 0 0 1 34 44H14A10 10 0 0 1 4 34V28.5A4.5 4.5 0 0 0 4 19.5V14A10 10 0 0 1 14 4Z";

/** Symbol rendered with plain paths (exact leaf halves; Satori has limited clip-path support). */
export function OgMark({ size = 64 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48">
      <path d={FRAME} fill="none" stroke="#F6F3EC" strokeWidth={4.2} />
      <g transform="translate(10.6 10.6) scale(0.56)">
        <path d="M7 41A34 34 0 0 1 20.37 13.97L31.23 24.83A52 52 0 0 1 7 41Z" fill="#2FBF84" />
        <path d="M24.28 10.68A34 34 0 0 1 42.8 5.2A52 52 0 0 1 34.63 21.03Z" fill="#C8F169" />
      </g>
    </svg>
  );
}
