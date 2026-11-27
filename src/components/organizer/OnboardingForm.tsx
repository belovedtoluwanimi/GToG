"use client";

import { useActionState } from "react";
import { Field, FormMessage, Input } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { activateOrganizerAction } from "@/lib/actions/organizer";

export function OnboardingForm({ defaultName }: { defaultName: string }) {
  const [state, action] = useActionState(activateOrganizerAction, {});
  return (
    <form action={action} className="space-y-5">
      {state.error ? <FormMessage>{state.error}</FormMessage> : null}
      <Field label="Organizer name" hint="Shown on your event pages and tickets. You can change it later." error={state.fieldErrors?.organizerName}>
        {(p) => <Input {...p} name="organizerName" defaultValue={defaultName} required minLength={2} maxLength={80} autoFocus />}
      </Field>
      <SubmitButton size="lg" className="w-full" pendingLabel="Setting up…">
        Turn on organizer tools
      </SubmitButton>
    </form>
  );
}
