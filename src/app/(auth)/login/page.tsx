import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth/AuthForms";
import { getCurrentUser } from "@/lib/auth/session";
import { safeNext } from "@/lib/actions/state";
import { googleEnabled } from "@/lib/google";
import { GoogleButton, AuthDivider } from "@/components/auth/GoogleButton";

const ERRORS: Record<string, string> = {
  google_unavailable: "Google sign-in isn't available right now. Use your email and password.",
  google_cancelled: "Google sign-in was cancelled.",
  google_failed: "We couldn't sign you in with Google. Please try again.",
  google_unverified: "Your Google account's email isn't verified, so it can't be used to sign in.",
  rate_limited: "Too many sign-in attempts. Wait a few minutes and try again.",
  two_factor_expired: "Your sign-in timed out before the code was entered. Sign in again.",
};

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  const next = safeNext(sp.next, "");
  if (await getCurrentUser()) redirect(next || "/tickets");
  const notice =
    typeof sp.error === "string" && ERRORS[sp.error]
      ? ERRORS[sp.error]
      : sp.reason === "idle"
      ? "You were signed out after being inactive. Sign in again to continue."
      : sp.reason === "expired"
      ? "Your session has ended. Sign in again to continue."
      : next.startsWith("/tickets/")
        ? "Sign in with the account you used to get your ticket."
        : next
        ? "Sign in to continue."
        : undefined;
  return (
    <>
      <h1 className="text-3xl font-semibold">Welcome back</h1>
      <p className="mt-2 text-ink-500">Sign in to see your tickets and manage your events.</p>
      <div className="mt-8">
        {googleEnabled() ? (
          <>
            <GoogleButton next={next} />
            <AuthDivider />
          </>
        ) : null}
        <LoginForm next={next} notice={notice} />
      </div>
      <p className="mt-8 text-center text-sm text-ink-500">
        New to Grove Ticket?{" "}
        <Link href={`/signup${next ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-medium text-grove-700 hover:text-grove-800">
          Create an account
        </Link>
      </p>
    </>
  );
}
