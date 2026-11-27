"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { BadgeCheck } from "lucide-react";
import { Field, FormMessage, Input, Select } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { Spinner } from "@/components/ui/Spinner";
import { toast } from "@/components/ui/Toaster";
import { resolveAccountNameAction, savePayoutAction } from "@/lib/actions/organizer";

export function PayoutForm({ banks, defaults }: { banks: { name: string; code: string }[]; defaults: { bankCode: string; accountNumber: string } | null }) {
  const [state, action] = useActionState(savePayoutAction, {});
  const [bankCode, setBankCode] = useState(defaults?.bankCode ?? "");
  const [accountNumber, setAccountNumber] = useState(defaults?.accountNumber ?? "");
  const [lookup, setLookup] = useState<{ name?: string; error?: string } | null>(null);
  const [looking, startLookup] = useTransition();
  const lastKey = useRef("");

  useEffect(() => {
    if (state.success) toast(state.success);
  }, [state]);

  useEffect(() => {
    const key = `${bankCode}:${accountNumber}`;
    if (!bankCode || !/^\d{10}$/.test(accountNumber) || key === lastKey.current) return;
    lastKey.current = key;
    startLookup(async () => setLookup(await resolveAccountNameAction(bankCode, accountNumber)));
  }, [bankCode, accountNumber]);

  const e = state.fieldErrors ?? {};
  const ready = Boolean(bankCode && /^\d{10}$/.test(accountNumber));
  return (
    <form action={action} className="space-y-5" noValidate>
      {state.error ? <FormMessage>{state.error}</FormMessage> : null}
      {state.success ? <FormMessage tone="success">{state.success}</FormMessage> : null}
      <Field label="Bank" error={e.bankCode}>
        {(p) => (
          <Select {...p} name="bankCode" value={bankCode} onChange={(ev) => setBankCode(ev.target.value)} required>
            <option value="" disabled>
              Choose your bank
            </option>
            {banks.map((b) => (
              <option key={b.code} value={b.code}>
                {b.name}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label="Account number" error={e.accountNumber} hint="10-digit NUBAN">
        {(p) => (
          <Input
            {...p}
            name="accountNumber"
            value={accountNumber}
            onChange={(ev) => setAccountNumber(ev.target.value.replace(/\D/g, "").slice(0, 10))}
            inputMode="numeric"
            autoComplete="off"
            required
          />
        )}
      </Field>
      <div aria-live="polite" className="min-h-12">
        {looking ? (
          <p className="flex items-center gap-2 text-sm text-ink-500">
            <Spinner className="size-4" /> Verifying with Paystack…
          </p>
        ) : lookup?.name ? (
          <p className="flex items-center gap-2 rounded-md border border-grove-200 bg-grove-50 px-3.5 py-3 text-sm text-grove-800 animate-fade-in">
            <BadgeCheck className="size-4 shrink-0" aria-hidden /> <span>
              Account holder: <strong className="font-semibold">{lookup.name}</strong>
            </span>
          </p>
        ) : lookup?.error ? (
          <p className="text-sm text-danger-600">{lookup.error}</p>
        ) : null}
      </div>
      <SubmitButton disabled={!ready || !lookup?.name} pendingLabel="Setting up payouts…">
        {defaults ? "Update payout account" : "Set up payouts"}
      </SubmitButton>
    </form>
  );
}
