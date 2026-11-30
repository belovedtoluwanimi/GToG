import { timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db";
import { exchangeCodeForProfile, googleEnabled } from "@/lib/google";
import { signInWithGoogle } from "@/lib/services/users";
import { beginSignIn, clientIp, verifyPath } from "@/lib/auth/session";
import { rateLimit } from "@/lib/rate-limit";
import { flash } from "@/lib/flash";
import { safeNext } from "@/lib/actions/state";
import { UserError } from "@/lib/errors";

const COOKIE = "grove_oauth";

function same(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export async function GET(req: NextRequest) {
  const jar = await cookies();
  const raw = jar.get(COOKIE)?.value;
  jar.delete({ name: COOKIE, path: "/api/auth/google" });
  const fail = (code: string) => NextResponse.redirect(new URL(`/login?error=${code}`, req.url));

  if (!googleEnabled()) return fail("google_unavailable");
  const params = req.nextUrl.searchParams;
  if (params.get("error")) return fail("google_cancelled"); // e.g. access_denied
  const code = params.get("code");
  const state = params.get("state");

  let saved: { state: string; verifier: string; next: string };
  try {
    saved = JSON.parse(Buffer.from(raw ?? "", "base64url").toString("utf8"));
  } catch {
    return fail("google_failed");
  }
  if (!code || !state || !saved?.state || !same(state, saved.state)) return fail("google_failed");
  if (!(await rateLimit(`google:${await clientIp()}`, 30, 900))) return fail("rate_limited");

  try {
    const profile = await exchangeCodeForProfile(code, saved.verifier);
    const { user, created } = await signInWithGoogle(getDb(), profile);
    if ((await beginSignIn(user.id)) === "needs_code") {
      return NextResponse.redirect(new URL(verifyPath(safeNext(saved.next, "")), req.url));
    }
    await flash(created ? `Welcome to Grove Ticket, ${user.name.split(" ")[0]}.` : `Signed in as ${user.email}.`);
  } catch (err) {
    if (err instanceof UserError) return fail("google_unverified");
    console.error("[auth] Google sign-in failed", err);
    return fail("google_failed");
  }
  return NextResponse.redirect(new URL(safeNext(saved.next, "/tickets"), req.url));
}
