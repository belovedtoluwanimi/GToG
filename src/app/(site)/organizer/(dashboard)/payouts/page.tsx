import type { Metadata } from "next";
import Link from "next/link";
import { BadgeCheck, ChevronLeft, Percent, ShieldCheck, Zap } from "lucide-react";
import { getDb } from "@/lib/db";
import { requireOrganizer } from "@/lib/auth/session";
import { getPayoutAccount, maskAccountNumber } from "@/lib/services/users";
import { getBanks } from "@/lib/services/payouts";
import { PayoutForm } from "@/components/organizer/PayoutForm";
import { paymentsEnabled, paystackFeeBearer, platformFeePercent } from "@/lib/config";
import { FormMessage } from "@/components/ui/Field";

export const metadata: Metadata = { title: "Payouts", robots: { index: false } };

export default async function PayoutsPage() {
  const user = await requireOrganizer();
  const account = await getPayoutAccount(getDb(), user.id);
  const enabled = paymentsEnabled();
  let banks: { name: string; code: string }[] = [];
  let bankError = false;
  if (enabled) {
    try {
      banks = (await getBanks()).map((b) => ({ name: b.name, code: b.code }));
    } catch (err) {
      console.error("[payouts] bank list failed", err);
      bankError = true;
    }
  }
  const fee = platformFeePercent();

  return (
    <div className="container-page max-w-4xl py-10">
      <Link href="/organizer" className="inline-flex items-center gap-1 text-sm text-ink-500 hover:text-ink-900">
        <ChevronLeft className="size-4" aria-hidden /> Dashboard
      </Link>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight">Payouts</h1>
      <p className="mt-2 max-w-2xl text-ink-500">
        Connect the bank account your ticket revenue settles to. Each payment is split by Paystack the moment it&apos;s made: your share goes to
        this account automatically, and Grove Ticket keeps a {fee}% commission.
      </p>

      <div className="mt-8 grid gap-8 md:grid-cols-[1fr_17rem]">
        <div className="rounded-lg border border-ivory-300 bg-ivory-50 p-6">
          {!enabled ? (
            <FormMessage tone="info">
              Online payments aren&apos;t configured on this Grove Ticket deployment yet, so payouts can&apos;t be connected. Free events work as normal.
            </FormMessage>
          ) : bankError ? (
            <FormMessage>We couldn&apos;t load the bank list from Paystack. Refresh the page to try again.</FormMessage>
          ) : (
            <PayoutForm banks={banks} defaults={account?.bankCode ? { bankCode: account.bankCode, accountNumber: account.accountNumber } : null} />
          )}
        </div>
        <aside className="space-y-4 text-sm text-ink-600">
          {account?.subaccountCode ? (
            <div className="rounded-lg border border-grove-200 bg-grove-50 p-4">
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-grove-700">
                <BadgeCheck className="size-3.5" aria-hidden /> Verified payout account
              </p>
              <p className="mt-2 font-medium text-ink-900">{account.accountName}</p>
              <p>
                {account.bankName} · {maskAccountNumber(account.accountNumber)}
              </p>
            </div>
          ) : null}
          <div className="space-y-3 rounded-lg border border-ivory-300 bg-ivory-50 p-4">
            <p className="flex gap-2">
              <Percent className="mt-0.5 size-4 shrink-0 text-grove-600" aria-hidden />
              <span>
                <strong className="font-medium text-ink-900">{fee}% Grove Ticket commission</strong> on paid tickets. Free tickets are free.
              </span>
            </p>
            <p className="flex gap-2">
              <Zap className="mt-0.5 size-4 shrink-0 text-grove-600" aria-hidden />
              <span>
                Paystack settles your share on its normal schedule (usually next business day).
                {paystackFeeBearer() === "subaccount" ? " Paystack's processing fee is deducted from your share." : " Grove Ticket covers Paystack's processing fee."}
              </span>
            </p>
            <p className="flex gap-2">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-grove-600" aria-hidden />
              <span>The account holder name is verified with your bank through Paystack. Buyers never see these details.</span>
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
