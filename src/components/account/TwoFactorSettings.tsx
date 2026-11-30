"use client";

import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import { Copy, Download, ShieldCheck } from "lucide-react";
import { Field, FormMessage, Input } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { Button } from "@/components/ui/Button";
import { toast } from "@/components/ui/Toaster";
import {
  cancelTwoFactorSetupAction,
  confirmTwoFactorSetupAction,
  disableTwoFactorAction,
  regenerateRecoveryCodesAction,
  startTwoFactorSetupAction,
} from "@/lib/actions/two-factor";

type Props =
  | { status: "off" }
  | { status: "setup"; qr: string; secret: string }
  | { status: "on"; since: string; recoveryCodesLeft: number };

export function TwoFactorSettings(props: Props) {
  if (props.status === "on") return <Enabled since={props.since} left={props.recoveryCodesLeft} />;
  if (props.status === "setup") return <Setup qr={props.qr} secret={props.secret} />;
  return <Off />;
}

function Off() {
  const [state, action] = useActionState(async () => startTwoFactorSetupAction(), {});
  return (
    <form action={action} className="space-y-4 text-sm text-ink-600">
      <p>
        Add a second step when you sign in: a 6-digit code from an authenticator app on your phone, such as Google Authenticator. Someone who
        learns your password still can&apos;t get in without your phone.
      </p>
      {state.error ? <FormMessage>{state.error}</FormMessage> : null}
      <SubmitButton variant="secondary" size="sm" pendingLabel="Starting…">
        Set up two-step sign-in
      </SubmitButton>
    </form>
  );
}

function Setup({ qr, secret }: { qr: string; secret: string }) {
  const [state, action] = useActionState(confirmTwoFactorSetupAction, {});
  if (state.codes) return <RecoveryCodes codes={state.codes} intro={state.success} />;
  return (
    <div className="space-y-5 text-sm text-ink-600">
      <ol className="list-decimal space-y-2 pl-5">
        <li>
          Install an authenticator app on your phone: <span className="font-medium text-ink-800">Google Authenticator</span>, Microsoft
          Authenticator or Authy all work.
        </li>
        <li>In the app, tap + and scan this QR code.</li>
      </ol>
      {/* eslint-disable-next-line @next/next/no-img-element -- data URL generated on the server */}
      <img src={qr} alt="QR code to add Grove Ticket to your authenticator app" width={192} height={192} className="rounded-md border border-ivory-300 bg-white p-2" />
      <p>
        Can&apos;t scan? Choose &ldquo;Enter a setup key&rdquo; and type:
        <code className="mt-1 block select-all break-all rounded bg-ivory-200 px-2 py-1.5 font-mono text-[0.8125rem] text-ink-900">{secret}</code>
      </p>
      <form action={action} className="space-y-4">
        {state.error ? <FormMessage>{state.error}</FormMessage> : null}
        <Field label="3. Enter the 6-digit code the app shows" error={state.fieldErrors?.code}>
          {(p) => (
            <Input
              {...p}
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9 ]*"
              maxLength={7}
              required
              className="max-w-40 text-center font-mono text-lg tracking-[0.3em]"
            />
          )}
        </Field>
        <div className="flex flex-wrap gap-3">
          <SubmitButton size="sm" pendingLabel="Checking…">
            Turn on
          </SubmitButton>
          <Button type="submit" size="sm" variant="ghost" formAction={cancelTwoFactorSetupAction} formNoValidate>
            Cancel
          </Button>
        </div>
      </form>
    </div>
  );
}

function Enabled({ since, left }: { since: string; left: number }) {
  const [codesState, regenerate] = useActionState(regenerateRecoveryCodesAction, {});
  const [offState, disable] = useActionState(disableTwoFactorAction, {});
  const [panel, setPanel] = useState<"none" | "codes" | "off">("none");
  const [dismissed, setDismissed] = useState<string[] | null>(null);

  if (codesState.codes && codesState.codes !== dismissed) {
    return (
      <RecoveryCodes
        codes={codesState.codes}
        intro={codesState.success}
        onDone={() => {
          setDismissed(codesState.codes!);
          setPanel("none");
        }}
      />
    );
  }

  return (
    <div className="space-y-4 text-sm text-ink-600">
      <p className="flex items-center gap-2 text-grove-700">
        <ShieldCheck className="size-4" aria-hidden /> On since {since}. You&apos;ll enter a code from your app each time you sign in.
      </p>
      <p className={left <= 2 ? "text-warn-600" : undefined}>
        {left === 0 ? "You have no backup codes left. Make new ones now." : `${left} backup code${left === 1 ? "" : "s"} left.`}
      </p>
      <div className="flex flex-wrap gap-3">
        <Button size="sm" variant="secondary" onClick={() => setPanel(panel === "codes" ? "none" : "codes")} aria-expanded={panel === "codes"}>
          New backup codes
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setPanel(panel === "off" ? "none" : "off")} aria-expanded={panel === "off"}>
          Turn off
        </Button>
      </div>
      {panel === "codes" ? (
        <CodeConfirmForm
          action={regenerate}
          state={codesState}
          label="Enter a code from your app to make new backup codes"
          submit="Make new codes"
          hint="Your old backup codes will stop working."
        />
      ) : null}
      {panel === "off" ? (
        <CodeConfirmForm
          action={disable}
          state={offState}
          label="Enter a code from your app (or a backup code) to turn this off"
          submit="Turn off two-step sign-in"
          danger
        />
      ) : null}
    </div>
  );
}

function CodeConfirmForm({
  action,
  state,
  label,
  submit,
  hint,
  danger,
}: {
  action: (fd: FormData) => void;
  state: { error?: string; fieldErrors?: Record<string, string> };
  label: string;
  submit: string;
  hint?: string;
  danger?: boolean;
}) {
  return (
    <form action={action} className="space-y-4 rounded-md border border-ivory-300 bg-ivory-100 p-4">
      {state.error ? <FormMessage>{state.error}</FormMessage> : null}
      <Field label={label} error={state.fieldErrors?.code} hint={hint}>
        {(p) => <Input {...p} name="code" autoComplete="one-time-code" maxLength={16} required autoFocus className="max-w-48 font-mono tracking-widest" />}
      </Field>
      <SubmitButton size="sm" variant={danger ? "danger" : "primary"} pendingLabel="Checking…">
        {submit}
      </SubmitButton>
    </form>
  );
}

function RecoveryCodes({ codes, intro, onDone }: { codes: string[]; intro?: string; onDone?: () => void }) {
  const router = useRouter();
  const text = `Grove Ticket backup codes\nEach code works once. Keep them somewhere safe.\n\n${codes.join("\n")}\n`;
  return (
    <div className="space-y-4 text-sm text-ink-600">
      {intro ? <FormMessage tone="success">{intro}</FormMessage> : null}
      <p>
        <span className="font-medium text-ink-800">Save these backup codes now.</span> If you lose your phone, each one lets you sign in once.
        You won&apos;t see them again.
      </p>
      <ul className="grid grid-cols-2 gap-x-6 gap-y-1.5 rounded-md border border-ivory-300 bg-white p-4 font-mono text-[0.9375rem] text-ink-900">
        {codes.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-3">
        <Button
          size="sm"
          variant="secondary"
          icon={<Copy className="size-4" />}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(text);
              toast("Backup codes copied.");
            } catch {
              toast("Couldn't copy. Select the codes and copy them by hand.", "error");
            }
          }}
        >
          Copy
        </Button>
        <Button
          size="sm"
          variant="secondary"
          icon={<Download className="size-4" />}
          onClick={() => {
            const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
            const a = Object.assign(document.createElement("a"), { href: url, download: "grove-ticket-backup-codes.txt" });
            a.click();
            URL.revokeObjectURL(url);
          }}
        >
          Download
        </Button>
        <Button
          size="sm"
          onClick={() => {
            onDone?.();
            router.refresh();
          }}
        >
          I&apos;ve saved them
        </Button>
      </div>
    </div>
  );
}
