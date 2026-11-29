import type { NextRequest } from "next/server";

/**
 * Rejects cross-site state-changing requests. The session cookie is SameSite=Lax, so browsers already
 * withhold it from cross-site POSTs; this is the second layer (the same check Server Actions do).
 */
export function isSameOrigin(req: NextRequest): boolean {
  if (req.headers.get("sec-fetch-site") === "cross-site") return false;
  const origin = req.headers.get("origin");
  if (!origin) return true; // non-browser clients; they can't carry a victim's cookie anyway
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    return false;
  }
  const hosts = [req.headers.get("x-forwarded-host")?.split(",")[0]?.trim(), req.headers.get("host"), req.nextUrl.host];
  return hosts.some((h) => h && h === originHost);
}
