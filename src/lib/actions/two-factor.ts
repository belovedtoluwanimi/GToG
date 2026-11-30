"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "../db";
import { TWO_FACTOR_COOKIE, createSession, getAuthSessionId, getCurrentUser } from "../auth/session";
import { rateLimit } from "../rate-limit";
import {
  beginTwoFactorSetup,
  cancelTwoFactorSetup,
  confirmTwoFactorSetup,
  consumeLoginChallenge,
  disableTwoFactor,
  getLoginChallenge,
  getTwoFactorState,
  regenerateRecoveryCodes,
  revokeOtherSessions,
  verifySecondFactor,
} from "../services/two-factor";
import { flash } from "../flash";
import { rethrowIfNavigation, toFormState } from "./handle";
import { safeNext, type FormState } from "./state";

export type CodesState = FormState & { codes?: string[] };

const TOO_MANY = "Too many attempts. Wait 15 minutes and try again.";

/** Second step of signing in: the code from the authenticator app, or a backup code. */
export async function verifyLoginCodeAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const jar = await cookies();
  const token = jar.get(TWO_FACTOR_COOKIE)?.value;
  const next = safeNext(formData.get("next"), "/tickets");
  try {
    const db = getDb();
    const challenge = token ? await getLoginChallenge(db, token) : null;
    if (!token || !challenge) {
      jar.delete(TWO_FACTOR_COOKIE);
      return { error: "This sign-in has timed out. Sign in again." };
    }
    if (!(await rateLimit(`2fa:${challenge.userId}`, 6, 900))) return { error: TOO_MANY };
    const method = await verifySecondFactor(db, challenge.userId, String(formData.get("code") ?? ""));
    if (!method) {
      return { error: "That code isn't right. Use the current code from your app, or one of your backup codes.", fieldErrors: { code: "Code isn't right" } };
    }
    if (!(await consumeLoginChallenge(db, token))) return { error: "This sign-in has timed out. Sign in again." };
    jar.delete(TWO_FACTOR_COOKIE);
    await createSession(challenge.userId);
    if (method === "recovery") {
      const { recoveryCodesLeft } = await getTwoFactorState(db, challenge.userId);
      await flash(
        recoveryCodesLeft > 0
          ? `Signed in with a backup code. You have ${recoveryCodesLeft} left.`
          : "Signed in with your last backup code. Make new ones in Account settings.",
      );
    }
  } catch (err) {
    rethrowIfNavigation(err);
    return toFormState(err);
  }
  redirect(next);
}

export async function cancelLoginCodeAction() {
  const jar = await cookies();
  const token = jar.get(TWO_FACTOR_COOKIE)?.value;
  if (token) await consumeLoginChallenge(getDb(), token);
  jar.delete(TWO_FACTOR_COOKIE);
  redirect("/login");
}

async function signedIn() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/account");
  return user;
}

export async function startTwoFactorSetupAction(): Promise<FormState> {
  const user = await signedIn();
  try {
    await beginTwoFactorSetup(getDb(), user.id);
  } catch (err) {
    return toFormState(err);
  }
  revalidatePath("/account");
  return {};
}

export async function cancelTwoFactorSetupAction() {
  const user = await signedIn();
  await cancelTwoFactorSetup(getDb(), user.id);
  revalidatePath("/account");
}

export async function confirmTwoFactorSetupAction(_prev: CodesState, formData: FormData): Promise<CodesState> {
  const user = await signedIn();
  try {
    if (!(await rateLimit(`2fa-setup:${user.id}`, 10, 900))) return { error: TOO_MANY };
    const db = getDb();
    const codes = await confirmTwoFactorSetup(db, user.id, String(formData.get("code") ?? ""));
    // Anyone already signed in elsewhere got in without the code; sign them out.
    await revokeOtherSessions(db, user.id, await getAuthSessionId());
    return { success: "Two-step sign-in is on. Other devices have been signed out.", codes };
  } catch (err) {
    return toFormState(err);
  }
}

export async function disableTwoFactorAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await signedIn();
  try {
    if (!(await rateLimit(`2fa:${user.id}`, 6, 900))) return { error: TOO_MANY };
    await disableTwoFactor(getDb(), user.id, String(formData.get("code") ?? ""));
  } catch (err) {
    return toFormState(err);
  }
  revalidatePath("/account");
  return { success: "Two-step sign-in is off." };
}

export async function regenerateRecoveryCodesAction(_prev: CodesState, formData: FormData): Promise<CodesState> {
  const user = await signedIn();
  try {
    if (!(await rateLimit(`2fa:${user.id}`, 6, 900))) return { error: TOO_MANY };
    const codes = await regenerateRecoveryCodes(getDb(), user.id, String(formData.get("code") ?? ""));
    return { success: "New backup codes made. Your old ones no longer work.", codes };
  } catch (err) {
    return toFormState(err);
  }
}
