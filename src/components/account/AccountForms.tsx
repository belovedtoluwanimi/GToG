"use client";

import { useActionState, useEffect, useRef } from "react";
import { Field, FormMessage, Input, Select } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { changePasswordAction, resendVerificationAction, setIdleTimeoutAction, updateProfileAction } from "@/lib/actions/auth";
import { toast } from "@/components/ui/Toaster";

export function ProfileForm({ name, organizerName }: { name: string; organizerName: string | null }) {
  const [state, action] = useActionState(updateProfileAction, {});
  useEffect(() => {
    if (state.success) toast(state.success);
  }, [state]);
  return (
    <form action={action} className="space-y-5">
      {state.error ? <FormMessage>{state.error}</FormMessage> : null}
      <Field label="Full name" error={state.fieldErrors?.name} hint="Shown on tickets you buy.">
        {(p) => <Input {...p} name="name" defaultValue={name} autoComplete="name" required />}
      </Field>
      {organizerName !== null ? (
        <Field label="Organizer name" error={state.fieldErrors?.organizerName} hint="Shown publicly on your event pages.">
          {(p) => <Input {...p} name="organizerName" defaultValue={organizerName} required />}
        </Field>
      ) : null}
      <SubmitButton pendingLabel="Saving…">Save profile</SubmitButton>
    </form>
  );
}

export function PasswordForm() {
  const [state, action] = useActionState(changePasswordAction, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.success) {
      toast(state.success);
      ref.current?.reset();
    }
  }, [state]);
  return (
    <form ref={ref} action={action} className="space-y-5">
      {state.error ? <FormMessage>{state.error}</FormMessage> : null}
      <Field label="Current password" error={state.fieldErrors?.currentPassword}>
        {(p) => <PasswordInput {...p} name="currentPassword" autoComplete="current-password" required />}
      </Field>
      <Field label="New password" error={state.fieldErrors?.password} hint="At least 8 characters with a letter and a number.">
        {(p) => <PasswordInput {...p} name="newPassword" autoComplete="new-password" required />}
      </Field>
      <Field label="Confirm new password" error={state.fieldErrors?.confirm}>
        {(p) => <PasswordInput {...p} name="confirm" autoComplete="new-password" required />}
      </Field>
      <SubmitButton variant="secondary" pendingLabel="Updating…">
        Change password
      </SubmitButton>
    </form>
  );
}

export function ResendVerification() {
  const [state, action] = useActionState(async () => resendVerificationAction(), {});
  return (
    <form action={action} className="space-y-3">
      {state.error ? <FormMessage>{state.error}</FormMessage> : null}
      {state.success ? <FormMessage tone="success">{state.success}</FormMessage> : null}
      <SubmitButton variant="secondary" size="sm" pendingLabel="Sending…">
        Send confirmation link
      </SubmitButton>
    </form>
  );
}

const IDLE_OPTIONS = [
  { value: "15", label: "15 minutes" },
  { value: "60", label: "1 hour" },
  { value: "1440", label: "1 day" },
  { value: "10080", label: "7 days" },
  { value: "default", label: "30 days (default)" },
];

export function IdleTimeoutForm({ minutes }: { minutes: number | null }) {
  const [state, action] = useActionState(setIdleTimeoutAction, {});
  // Saving refreshes the header (which runs the timer), so confirm inline rather than with a toast.
  return (
    <form action={action} className="space-y-4">
      {state.error ? <FormMessage>{state.error}</FormMessage> : null}
      {state.success ? <FormMessage tone="success">{state.success}</FormMessage> : null}
      <Field
        label="Sign me out after I've been inactive for"
        hint="Use a short time on a shared or borrowed phone. If it's short, open your ticket before you reach the door."
      >
        {(p) => (
          <Select {...p} name="idleTimeout" defaultValue={minutes ? String(minutes) : "default"}>
            {IDLE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <SubmitButton variant="secondary" size="sm" pendingLabel="Saving…">
        Save
      </SubmitButton>
    </form>
  );
}
