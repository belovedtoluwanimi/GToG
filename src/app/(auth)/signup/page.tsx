import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SignupForm } from "@/components/auth/AuthForms";
import { getCurrentUser } from "@/lib/auth/session";
import { safeNext } from "@/lib/actions/state";
import { googleEnabled } from "@/lib/google";
import { GoogleButton, AuthDivider } from "@/components/auth/GoogleButton";

export const metadata: Metadata = { title: "Create account", description: "Create a Grove Ticket account to get tickets and host events." };

export default async function SignupPage({ searchParams }: PageProps<"/signup">) {
  const next = safeNext((await searchParams).next, "");
  if (await getCurrentUser()) redirect(next || "/tickets");
  return (
    <>
      <h1 className="text-3xl font-semibold">Create your account</h1>
      <p className="mt-2 text-ink-500">One account for your tickets and the events you host.</p>
      <div className="mt-8">
        {googleEnabled() ? (
          <>
            <GoogleButton next={next} label="Sign up with Google" />
            <AuthDivider />
          </>
        ) : null}
        <SignupForm next={next} />
      </div>
      <p className="mt-6 text-center text-xs leading-relaxed text-ink-500">
        By creating an account you agree to our{" "}
        <Link href="/terms" className="font-medium text-grove-700 hover:text-grove-800">Terms of Service</Link> and{" "}
        <Link href="/privacy" className="font-medium text-grove-700 hover:text-grove-800">Privacy Policy</Link>.
      </p>
      <p className="mt-8 text-center text-sm text-ink-500">
        Already have an account?{" "}
        <Link href={`/login${next ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-medium text-grove-700 hover:text-grove-800">
          Sign in
        </Link>
      </p>
    </>
  );
}
