import type { Metadata } from "next";
import Link from "next/link";
import { ResetPasswordForm } from "@/components/auth/AuthForms";
import { getDb } from "@/lib/db";
import { isAuthTokenValid } from "@/lib/services/users";
import { buttonClass } from "@/components/ui/Button";

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function ResetPasswordPage({ searchParams }: PageProps<"/reset-password">) {
  const token = (await searchParams).token;
  const valid = typeof token === "string" && token.length < 200 && (await isAuthTokenValid(getDb(), token, "reset_password"));
  if (!valid) {
    return (
      <>
        <h1 className="text-3xl font-semibold">This link has expired</h1>
        <p className="mt-2 text-ink-500">Reset links work once and last one hour. Request a fresh one to continue.</p>
        <Link href="/forgot-password" className={buttonClass("primary", "lg", "mt-8 w-full")}>
          Request a new link
        </Link>
      </>
    );
  }
  return (
    <>
      <h1 className="text-3xl font-semibold">Choose a new password</h1>
      <p className="mt-2 text-ink-500">You&apos;ll be signed out on other devices once it&apos;s changed.</p>
      <div className="mt-8">
        <ResetPasswordForm token={token} />
      </div>
    </>
  );
}
