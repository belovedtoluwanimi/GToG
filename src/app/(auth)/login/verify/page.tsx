import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/db";
import { TWO_FACTOR_COOKIE, getCurrentUser } from "@/lib/auth/session";
import { getLoginChallenge } from "@/lib/services/two-factor";
import { cancelLoginCodeAction } from "@/lib/actions/two-factor";
import { safeNext } from "@/lib/actions/state";
import { TwoFactorLoginForm } from "@/components/auth/TwoFactorLoginForm";

export const metadata: Metadata = { title: "Enter your sign-in code", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function VerifyLoginPage({ searchParams }: PageProps<"/login/verify">) {
  const sp = await searchParams;
  const next = safeNext(sp.next, "/tickets");
  if (await getCurrentUser()) redirect(next);
  const token = (await cookies()).get(TWO_FACTOR_COOKIE)?.value;
  const challenge = token ? await getLoginChallenge(getDb(), token) : null;
  if (!challenge) redirect(`/login?error=two_factor_expired${next !== "/tickets" ? `&next=${encodeURIComponent(next)}` : ""}`);

  return (
    <>
      <h1 className="text-3xl font-semibold">Enter your sign-in code</h1>
      <p className="mt-2 text-ink-500">
        Two-step sign-in is on for <span className="font-medium text-ink-700">{challenge.email}</span>. Open your authenticator app and enter the
        code for Grove Ticket.
      </p>
      <div className="mt-8">
        <TwoFactorLoginForm next={next} />
      </div>
      <div className="mt-8 space-y-3 text-center text-sm text-ink-500">
        <p>Lost your phone? Enter one of the backup codes you saved when you turned this on.</p>
        <form action={cancelLoginCodeAction}>
          <button type="submit" className="font-medium text-grove-700 hover:text-grove-800">
            Use a different account
          </button>
        </form>
      </div>
    </>
  );
}
