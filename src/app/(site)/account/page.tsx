import type { Metadata } from "next";
import { BadgeCheck, MailWarning } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { ProfileForm, PasswordForm, ResendVerification } from "@/components/account/AccountForms";
import { logoutAction } from "@/lib/actions/auth";
import { Button, ButtonLink } from "@/components/ui/Button";
import { getDb } from "@/lib/db";
import { getSignInMethods } from "@/lib/services/users";

export const metadata: Metadata = { title: "Account", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const user = await requireUser();
  const methods = await getSignInMethods(getDb(), user.id);
  return (
    <div className="container-page max-w-3xl py-10 md:py-14">
      <h1 className="text-4xl font-semibold tracking-tight">Account</h1>
      <p className="mt-2 text-ink-500">{user.email}</p>

      <div className="mt-10 space-y-6">
        <Section title="Email">
          {user.emailVerifiedAt ? (
            <p className="flex items-center gap-2 text-sm text-grove-700">
              <BadgeCheck className="size-4" aria-hidden /> {user.email} is confirmed.
            </p>
          ) : (
            <div className="space-y-4">
              <p className="flex items-start gap-2 text-sm text-ink-600">
                <MailWarning className="mt-0.5 size-4 shrink-0 text-warn-600" aria-hidden />
                Confirm {user.email} so we can reach you about your tickets and help you recover your account.
              </p>
              <ResendVerification />
            </div>
          )}
        </Section>
        <Section title="Profile">
          <ProfileForm name={user.name} organizerName={user.organizerName} />
        </Section>
        <Section title="Sign-in methods">
          <ul className="space-y-2 text-sm">
            <li className="flex justify-between gap-3">
              <span className="text-ink-600">Google</span>
              <span className="font-medium">{methods.google ? `Connected · ${methods.google.email}` : "Not connected"}</span>
            </li>
            <li className="flex justify-between gap-3">
              <span className="text-ink-600">Password</span>
              <span className="font-medium">{methods.hasPassword ? "Set" : "Not set"}</span>
            </li>
          </ul>
        </Section>
        <Section title="Password">
          {methods.hasPassword ? (
            <PasswordForm />
          ) : (
            <div className="space-y-4 text-sm text-ink-600">
              <p>You sign in with Google. To also sign in with a password, we&apos;ll email you a link to create one.</p>
              <ButtonLink href="/forgot-password" variant="secondary" size="sm">
                Create a password
              </ButtonLink>
            </div>
          )}
        </Section>
        <Section title="Session">
          <form action={logoutAction}>
            <Button type="submit" variant="secondary">
              Sign out
            </Button>
          </form>
        </Section>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-4 rounded-lg border border-ivory-300 bg-ivory-50 p-6 md:grid-cols-[10rem_1fr]">
      <h2 className="text-base font-semibold">{title}</h2>
      <div className="max-w-md">{children}</div>
    </section>
  );
}
