import type { Metadata } from "next";
import { CheckCircle2, XCircle } from "lucide-react";
import { verifyEmailToken } from "@/lib/actions/auth";
import { ButtonLink } from "@/components/ui/Button";

export const metadata: Metadata = { title: "Confirm email", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function VerifyEmailPage({ searchParams }: PageProps<"/verify-email">) {
  const token = (await searchParams).token;
  const ok = typeof token === "string" && token.length < 200 && (await verifyEmailToken(token));
  return ok ? (
    <div className="text-center">
      <CheckCircle2 className="mx-auto size-12 text-grove-600 animate-pop" aria-hidden />
      <h1 className="mt-5 text-3xl font-semibold">Email confirmed</h1>
      <p className="mt-2 text-ink-500">Thanks, your account is verified.</p>
      <ButtonLink href="/events" size="lg" className="mt-8 w-full">
        Discover events
      </ButtonLink>
    </div>
  ) : (
    <div className="text-center">
      <XCircle className="mx-auto size-12 text-danger-600" aria-hidden />
      <h1 className="mt-5 text-3xl font-semibold">Link expired or already used</h1>
      <p className="mt-2 text-ink-500">Sign in and request a new confirmation link from your account page.</p>
      <ButtonLink href="/account" size="lg" className="mt-8 w-full">
        Go to account
      </ButtonLink>
    </div>
  );
}
