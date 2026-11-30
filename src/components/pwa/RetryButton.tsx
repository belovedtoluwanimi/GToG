"use client";

import { buttonClass } from "@/components/ui/Button";

export function RetryButton() {
  return (
    <button type="button" onClick={() => window.location.reload()} className={buttonClass("primary", "lg", "mt-8")}>
      Try again
    </button>
  );
}
