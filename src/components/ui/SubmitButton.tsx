"use client";

import { useFormStatus } from "react-dom";
import { Button, type ButtonSize, type ButtonVariant } from "./Button";
import type { ReactNode } from "react";

export function SubmitButton({
  children,
  pendingLabel,
  variant,
  size,
  className,
  icon,
  name,
  value,
  disabled,
}: {
  children: ReactNode;
  pendingLabel?: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
  icon?: ReactNode;
  name?: string;
  value?: string;
  disabled?: boolean;
}) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant={variant} size={size} className={className} loading={pending} icon={icon} name={name} value={value} disabled={disabled}>
      {pending && pendingLabel ? pendingLabel : children}
    </Button>
  );
}
