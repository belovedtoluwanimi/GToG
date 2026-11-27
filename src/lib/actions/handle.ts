import "server-only";
import { UserError, NotFoundError } from "../errors";
import { ServiceUnavailableError } from "../db";
import type { FormState } from "./state";

/** Converts thrown errors into user-facing form state; unexpected errors are logged, never leaked. */
export function toFormState(err: unknown, values?: Record<string, string>): FormState {
  if (err instanceof UserError) return { error: err.message, fieldErrors: err.fieldErrors, values };
  if (err instanceof NotFoundError) return { error: "That item no longer exists or you don't have access to it.", values };
  if (err instanceof ServiceUnavailableError) return { error: "Grove Ticket is temporarily unavailable. Please try again shortly.", values };
  console.error("[action] unexpected error", err);
  return { error: "Something went wrong on our side. Your changes were not saved — please try again.", values };
}

/** Rethrows Next.js control-flow errors (redirect / notFound) so they aren't swallowed. */
export function rethrowIfNavigation(err: unknown) {
  if (err && typeof err === "object" && "digest" in err && typeof (err as { digest: unknown }).digest === "string") {
    const d = (err as { digest: string }).digest;
    if (d.startsWith("NEXT_REDIRECT") || d.startsWith("NEXT_HTTP_ERROR_FALLBACK") || d === "NEXT_NOT_FOUND") throw err;
  }
}
