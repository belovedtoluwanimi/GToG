import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { authorizationUrl, createPkce, googleEnabled } from "@/lib/google";
import { safeNext } from "@/lib/actions/state";

const OAUTH_COOKIE = "grove_oauth";

/** Starts "Continue with Google": stores state + PKCE verifier in a short-lived httpOnly cookie. */
export async function GET(req: NextRequest) {
  const next = safeNext(req.nextUrl.searchParams.get("next"), "");
  if (!googleEnabled()) {
    return NextResponse.redirect(new URL(`/login?error=google_unavailable${next ? `&next=${encodeURIComponent(next)}` : ""}`, req.url));
  }
  const { state, verifier, challenge } = createPkce();
  (await cookies()).set(OAUTH_COOKIE, Buffer.from(JSON.stringify({ state, verifier, next })).toString("base64url"), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/auth/google",
    maxAge: 600,
  });
  return NextResponse.redirect(authorizationUrl(state, challenge));
}
