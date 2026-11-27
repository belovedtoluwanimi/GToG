"use client";

import { useActionState, useMemo, useState } from "react";
import Link from "next/link";
import { Lock, Minus, Plus } from "lucide-react";
import { FormMessage } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { buttonClass } from "@/components/ui/Button";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/cn";
import type { FormState } from "@/lib/actions/state";

export type SelectorTicket = {
  id: string;
  name: string;
  description: string;
  price: number;
  remaining: number;
  maxPerOrder: number;
  salesEnded: boolean;
};

type Props = {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  currency: string;
  tickets: SelectorTicket[];
  signedIn: boolean;
  loginHref: string;
  saleState: "on_sale" | "draft" | "ended";
  paymentsEnabled: boolean;
};

export function TicketSelector({ action, currency, tickets, signedIn, loginHref, saleState, paymentsEnabled }: Props) {
  const [state, formAction] = useActionState(action, {});
  const [qty, setQty] = useState<Record<string, number>>(() =>
    tickets.length === 1 && tickets[0].remaining > 0 && !tickets[0].salesEnded ? { [tickets[0].id]: 1 } : {},
  );
  const { total, count } = useMemo(() => {
    let total = 0;
    let count = 0;
    for (const t of tickets) {
      total += (qty[t.id] ?? 0) * t.price;
      count += qty[t.id] ?? 0;
    }
    return { total, count };
  }, [qty, tickets]);

  const set = (id: string, n: number) => setQty((q) => ({ ...q, [id]: n }));
  const paidBlocked = total > 0 && !paymentsEnabled;

  return (
    <form action={formAction} className="space-y-4">
      <ul className="divide-y divide-ivory-300 overflow-hidden rounded-md border border-ivory-300 bg-white/60">
        {tickets.map((t) => {
          const max = Math.min(t.maxPerOrder, t.remaining);
          const unavailable = t.remaining <= 0 || t.salesEnded || saleState !== "on_sale";
          const n = qty[t.id] ?? 0;
          return (
            <li key={t.id} className={cn("flex items-start gap-4 p-4", unavailable && "opacity-60")}>
              <div className="min-w-0 flex-1">
                <p className="font-medium text-ink-900">{t.name}</p>
                <p className="mt-0.5 font-display font-semibold text-ink-900">{formatMoney(t.price, currency)}</p>
                {t.description ? <p className="mt-1 text-sm leading-snug text-ink-500">{t.description}</p> : null}
                <p className="mt-1.5 text-xs text-ink-500">
                  {t.salesEnded ? "Sales ended" : t.remaining <= 0 ? "Sold out" : t.remaining <= 10 ? `Only ${t.remaining} left` : `Limit ${t.maxPerOrder} per person`}
                </p>
              </div>
              {unavailable ? null : (
                <div className="flex items-center gap-1" role="group" aria-label={`${t.name} quantity`}>
                  <StepButton label={`Remove one ${t.name}`} disabled={n <= 0} onClick={() => set(t.id, n - 1)}>
                    <Minus className="size-4" />
                  </StepButton>
                  <output aria-live="polite" className="w-8 text-center font-display text-base font-semibold tabular-nums">
                    {n}
                  </output>
                  <StepButton label={`Add one ${t.name}`} disabled={n >= max} onClick={() => set(t.id, n + 1)}>
                    <Plus className="size-4" />
                  </StepButton>
                  <input type="hidden" name={`qty:${t.id}`} value={n} />
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {state.error ? <FormMessage>{state.error}</FormMessage> : null}

      {saleState === "draft" ? (
        <FormMessage tone="info">This is a preview of your draft. Publish the event to start selling.</FormMessage>
      ) : saleState === "ended" ? (
        <FormMessage tone="info">This event has ended.</FormMessage>
      ) : (
        <>
          <div className="flex items-baseline justify-between text-sm">
            <span className="text-ink-500">
              {count} ticket{count === 1 ? "" : "s"}
            </span>
            <span className="font-display text-xl font-semibold text-ink-900">{count ? formatMoney(total, currency) : "—"}</span>
          </div>
          {paidBlocked ? (
            <FormMessage tone="info">Online payment isn&apos;t available for this event right now, so paid tickets can&apos;t be bought.</FormMessage>
          ) : null}
          {signedIn ? (
            <SubmitButton size="lg" className="w-full" disabled={count === 0 || paidBlocked} pendingLabel={total > 0 ? "Reserving your tickets…" : "Issuing your tickets…"}>
              {count === 0 ? "Select tickets" : total > 0 ? `Continue to payment · ${formatMoney(total, currency)}` : "Get free tickets"}
            </SubmitButton>
          ) : (
            <Link href={loginHref} className={buttonClass("primary", "lg", "w-full")}>
              Sign in to get tickets
            </Link>
          )}
          {total > 0 ? (
            <p className="flex items-center justify-center gap-1.5 text-xs text-ink-500">
              <Lock className="size-3" aria-hidden /> Secure checkout by Paystack. Tickets are held for 20 minutes.
            </p>
          ) : null}
        </>
      )}
    </form>
  );
}

function StepButton({ label, disabled, onClick, children }: { label: string; disabled: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className="flex size-10 items-center justify-center rounded-md border border-ivory-400 bg-ivory-50 text-ink-800 transition-colors hover:border-ink-400 active:scale-95 disabled:opacity-35"
    >
      {children}
    </button>
  );
}
