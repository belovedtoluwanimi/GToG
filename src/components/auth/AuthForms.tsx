"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { Field, FormMessage, Input } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { PasswordInput } from "./PasswordInput";
import {
  loginAction,
  requestPasswordResetAction,
  resetPasswordAction,
  signupAction,
} from "@/lib/actions/auth";
import { cn } from "@/lib/cn";

export function LoginForm({ next, notice }: { next?: string; notice?: string }) {
  const [state, action] = useActionState(loginAction, {});
  return (
    <form action={action} className="space-y-5" noValidate>
      <input type="hidden" name="next" value={next ?? ""} />
      {notice && !state.error ? <FormMessage tone="info">{notice}</FormMessage> : null}
      {state.error ? <FormMessage>{state.error}</FormMessage> : null}
      <Field label="Email" error={state.fieldErrors?.email}>
        {(p) => <Input {...p} name="email" type="email" autoComplete="email" inputMode="email" required defaultValue={state.values?.email} autoFocus />}
      </Field>
      <Field
        label={
          <span className="flex w-full justify-between">
            Password
          </span>
        }
        error={state.fieldErrors?.password}
      >
        {(p) => <PasswordInput {...p} name="password" autoComplete="current-password" required />}
      </Field>
      <div className="-mt-2 text-right">
        <Link href="/forgot-password" className="text-sm font-medium text-grove-700 hover:text-grove-800">
          Forgot password?
        </Link>
      </div>
      <SubmitButton size="lg" className="w-full" pendingLabel="Signing in…">
        Sign in
      </SubmitButton>
    </form>
  );
}

const RULES = [
  { test: (p: string) => p.length >= 8, label: "8+ characters" },
  { test: (p: string) => /[A-Za-z]/.test(p), label: "A letter" },
  { test: (p: string) => /[0-9]/.test(p), label: "A number" },
];

function PasswordRules({ value }: { value: string }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[0.8125rem]" aria-label="Password requirements">
      {RULES.map((r) => {
        const ok = r.test(value);
        return (
          <li key={r.label} className={cn("flex items-center gap-1 transition-colors", ok ? "text-grove-700" : "text-ink-400")}>
            <Check className={cn("size-3.5", ok ? "opacity-100" : "opacity-30")} aria-hidden />
            {r.label}
            <span className="sr-only">{ok ? "(met)" : "(not met)"}</span>
          </li>
        );
      })}
    </ul>
  );
}

export function SignupForm({ next }: { next?: string }) {
  const [state, action] = useActionState(signupAction, {});
  const [pw, setPw] = useState("");
  return (
    <form action={action} className="space-y-5" noValidate>
      <input type="hidden" name="next" value={next ?? ""} />
      {state.error ? <FormMessage>{state.error}</FormMessage> : null}
      <Field label="Full name" error={state.fieldErrors?.name}>
        {(p) => <Input {...p} name="name" autoComplete="name" required defaultValue={state.values?.name} autoFocus />}
      </Field>
      <Field label="Email" error={state.fieldErrors?.email}>
        {(p) => <Input {...p} name="email" type="email" autoComplete="email" inputMode="email" required defaultValue={state.values?.email} />}
      </Field>
      <Field label="Password" error={state.fieldErrors?.password}>
        {(p) => (
          <div className="space-y-2">
            <PasswordInput {...p} name="password" autoComplete="new-password" required value={pw} onChange={(e) => setPw(e.target.value)} />
            <PasswordRules value={pw} />
          </div>
        )}
      </Field>
      <SubmitButton size="lg" className="w-full" pendingLabel="Creating your account…">
        Create account
      </SubmitButton>
    </form>
  );
}

export function ForgotPasswordForm() {
  const [state, action] = useActionState(requestPasswordResetAction, {});
  if (state.success) {
    return (
      <div className="space-y-5">
        <FormMessage tone="success">{state.success}</FormMessage>
        <p className="text-sm text-ink-500">The link expires in one hour. Don&apos;t see it? Check spam, or try again in a few minutes.</p>
        <Link href="/login" className="text-sm font-medium text-grove-700 hover:text-grove-800">
          ← Back to sign in
        </Link>
      </div>
    );
  }
  return (
    <form action={action} className="space-y-5" noValidate>
      {state.error ? <FormMessage>{state.error}</FormMessage> : null}
      <Field label="Email" error={state.fieldErrors?.email}>
        {(p) => <Input {...p} name="email" type="email" autoComplete="email" inputMode="email" required defaultValue={state.values?.email} autoFocus />}
      </Field>
      <SubmitButton size="lg" className="w-full" pendingLabel="Sending link…">
        Send reset link
      </SubmitButton>
    </form>
  );
}

export function ResetPasswordForm({ token }: { token: string }) {
  const [state, action] = useActionState(resetPasswordAction, {});
  const [pw, setPw] = useState("");
  return (
    <form action={action} className="space-y-5" noValidate>
      <input type="hidden" name="token" value={token} />
      {state.error ? (
        <FormMessage>
          {state.error}{" "}
          <Link href="/forgot-password" className="font-medium underline">
            Request a new link
          </Link>
        </FormMessage>
      ) : null}
      <Field label="New password" error={state.fieldErrors?.password}>
        {(p) => (
          <div className="space-y-2">
            <PasswordInput {...p} name="password" autoComplete="new-password" required value={pw} onChange={(e) => setPw(e.target.value)} autoFocus />
            <PasswordRules value={pw} />
          </div>
        )}
      </Field>
      <Field label="Confirm new password" error={state.fieldErrors?.confirm}>
        {(p) => <PasswordInput {...p} name="confirm" autoComplete="new-password" required />}
      </Field>
      <SubmitButton size="lg" className="w-full" pendingLabel="Saving…">
        Set new password
      </SubmitButton>
    </form>
  );
}
