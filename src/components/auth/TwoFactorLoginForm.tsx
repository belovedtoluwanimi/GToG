"use client";

import { useActionState } from "react";
import { Field, FormMessage, Input } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { verifyLoginCodeAction } from "@/lib/actions/two-factor";

export function TwoFactorLoginForm({ next }: { next: string }) {
  const [state, action] = useActionState(verifyLoginCodeAction, {});
  return (
    <form action={action} className="space-y-5" noValidate>
      <input type="hidden" name="next" value={next} />
      {state.error ? <FormMessage>{state.error}</FormMessage> : null}
      <Field label="Sign-in code" error={state.fieldErrors?.code} hint="The 6-digit code from your authenticator app, or a backup code.">
        {(p) => (
          <Input
            {...p}
            name="code"
            autoComplete="one-time-code"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={16}
            required
            autoFocus
            className="text-center font-mono text-lg tracking-[0.3em]"
          />
        )}
      </Field>
      <SubmitButton size="lg" className="w-full" pendingLabel="Checking…">
        Continue
      </SubmitButton>
    </form>
  );
}
