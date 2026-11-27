"use client";

import { useRef, type ReactNode } from "react";
import { Button, type ButtonVariant } from "./Button";

type TriggerProps = { label: ReactNode; icon?: ReactNode; variant?: ButtonVariant; className?: string; ariaLabel?: string };

/**
 * Native <dialog> confirmation: focus trapping, Escape and backdrop semantics come from the platform.
 * The confirm button submits `action` as a form so it works with server actions.
 */
export function ConfirmDialog({
  trigger,
  title,
  description,
  confirmLabel,
  action,
  variant = "danger",
  hiddenFields,
}: {
  trigger: TriggerProps;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  action: (formData: FormData) => void | Promise<void>;
  variant?: ButtonVariant;
  hiddenFields?: Record<string, string>;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <Button
        type="button"
        variant={trigger.variant ?? "secondary"}
        className={trigger.className}
        icon={trigger.icon}
        aria-label={trigger.ariaLabel}
        aria-haspopup="dialog"
        onClick={() => ref.current?.showModal()}
      >
        {trigger.label}
      </Button>
      <dialog
        ref={ref}
        className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-lg border border-ivory-300 bg-ivory-50 p-0 text-ink-900 shadow-pop backdrop:bg-ink-950/50 open:animate-pop"
        onClick={(e) => {
          if (e.target === e.currentTarget) e.currentTarget.close();
        }}
        aria-label={title}
      >
        <form action={action} className="p-6">
          {hiddenFields && Object.entries(hiddenFields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
          <h2 className="text-lg font-semibold">{title}</h2>
          <div className="mt-2 text-sm leading-relaxed text-ink-600">{description}</div>
          <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="secondary" onClick={() => ref.current?.close()}>
              Cancel
            </Button>
            <Button type="submit" variant={variant}>
              {confirmLabel}
            </Button>
          </div>
        </form>
      </dialog>
    </>
  );
}
