"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { removeAvatar, setAvatar } from "../services/avatar";
import { getDb } from "../db";
import {
  IDLE_TIMEOUT_CHOICES,
  beginSignIn,
  clientIp,
  createSession,
  destroyAllSessions,
  destroySession,
  getAuthSessionId,
  getCurrentUser,
  verifyPath,
} from "../auth/session";
import { eq } from "drizzle-orm";
import { sessions } from "../db/schema";
import { rateLimit } from "../rate-limit";
import { emailSchema, fieldErrors, loginSchema, passwordSchema, signupSchema } from "../validation";
import {
  authenticate,
  changePassword,
  consumeAuthToken,
  createAuthToken,
  findUserByEmail,
  markEmailVerified,
  registerUser,
  setIdleTimeout,
  setPassword,
  updateProfile,
} from "../services/users";
import { appUrl, emailEnabled } from "../config";
import { layoutEmail, sendEmail } from "../email";
import { flash } from "../flash";
import { rethrowIfNavigation, toFormState } from "./handle";
import { safeNext, type FormState } from "./state";

async function sendVerificationEmail(userId: string, email: string, name: string) {
  const token = await createAuthToken(getDb(), userId, "verify_email");
  const url = `${appUrl()}/verify-email?token=${encodeURIComponent(token)}`;
  return sendEmail({
    to: email,
    subject: "Confirm your email for Grove Ticket",
    text: `Hi ${name},\n\nConfirm your email address to secure your Grove Ticket account:\n${url}\n\nThis link expires in 48 hours.`,
    html: layoutEmail({
      heading: "Confirm your email",
      body: `Hi ${name}, confirm your email address to secure your Grove Ticket account.`,
      cta: { label: "Confirm email", url },
      footnote: "This link expires in 48 hours. If you didn't create an account, you can ignore this email.",
    }),
  });
}

export async function signupAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = { name: String(formData.get("name") ?? ""), email: String(formData.get("email") ?? "") };
  const parsed = signupSchema.safeParse({ ...values, password: formData.get("password") });
  if (!parsed.success) return { error: "Check the highlighted fields.", fieldErrors: fieldErrors(parsed.error), values };
  try {
    // Per-IP limits are generous: carrier-grade NAT and venue Wi-Fi put many people behind one IP.
    if (!(await rateLimit(`signup:${await clientIp()}`, 40, 3600))) {
      return { error: "Too many sign-up attempts. Please wait a while and try again.", values };
    }
    const user = await registerUser(getDb(), parsed.data);
    await createSession(user.id);
    await sendVerificationEmail(user.id, user.email, user.name);
    await flash(`Welcome to Grove Ticket, ${user.name.split(" ")[0]}.`);
  } catch (err) {
    return toFormState(err, values);
  }
  redirect(safeNext(formData.get("next"), "/events"));
}

export async function loginAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = { email: String(formData.get("email") ?? "") };
  const parsed = loginSchema.safeParse({ email: formData.get("email"), password: formData.get("password") });
  if (!parsed.success) return { error: "Enter your email and password.", fieldErrors: fieldErrors(parsed.error), values };
  try {
    const ip = await clientIp();
    const allowed =
      (await rateLimit(`login:ip:${ip}`, 120, 900)) && (await rateLimit(`login:email:${parsed.data.email}`, 8, 900));
    if (!allowed) return { error: "Too many sign-in attempts. Wait 15 minutes, or reset your password.", values };
    const user = await authenticate(getDb(), parsed.data.email, parsed.data.password);
    if (!user) return { error: "That email and password don't match an account.", values };
    if ((await beginSignIn(user.id)) === "needs_code") {
      redirect(verifyPath(safeNext(formData.get("next"), "")));
    }
  } catch (err) {
    rethrowIfNavigation(err);
    return toFormState(err, values);
  }
  redirect(safeNext(formData.get("next"), "/tickets"));
}

export async function logoutAction() {
  await destroySession();
  await flash("You're signed out.");
  redirect("/");
}

export async function requestPasswordResetAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = { email: String(formData.get("email") ?? "") };
  const parsed = emailSchema.safeParse(formData.get("email"));
  if (!parsed.success) return { fieldErrors: { email: parsed.error.issues[0].message }, values };
  if (!emailEnabled() && process.env.NODE_ENV === "production") {
    return {
      error: "Password reset emails aren't available right now. Please contact Grove Ticket support to regain access.",
      values,
    };
  }
  try {
    if (!(await rateLimit(`reset:${parsed.data}`, 3, 3600)) || !(await rateLimit(`reset:ip:${await clientIp()}`, 10, 3600))) {
      return { error: "Too many reset requests. Please wait an hour and try again.", values };
    }
    const db = getDb();
    const user = await findUserByEmail(db, parsed.data);
    if (user) {
      const token = await createAuthToken(db, user.id, "reset_password");
      const url = `${appUrl()}/reset-password?token=${encodeURIComponent(token)}`;
      await sendEmail({
        to: user.email,
        subject: "Reset your Grove Ticket password",
        text: `Hi ${user.name},\n\nReset your password using this link (valid for 1 hour):\n${url}\n\nIf you didn't ask for this, ignore this email.`,
        html: layoutEmail({
          heading: "Reset your password",
          body: `Hi ${user.name}, use the button below to choose a new password. The link is valid for 1 hour.`,
          cta: { label: "Choose a new password", url },
          footnote: "If you didn't request a reset, you can safely ignore this email — your password won't change.",
        }),
      });
    }
  } catch (err) {
    return toFormState(err, values);
  }
  // Same response whether or not the account exists.
  return { success: `If an account exists for ${parsed.data}, a reset link is on its way. Check your inbox.` };
}

export async function resetPasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const token = String(formData.get("token") ?? "");
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  if (password !== confirm) return { fieldErrors: { confirm: "Passwords don't match" } };
  try {
    const db = getDb();
    const check = passwordSchema.safeParse(password);
    if (!check.success) return { fieldErrors: { password: check.error.issues[0].message } };
    const userId = await consumeAuthToken(db, token, "reset_password");
    if (!userId) return { error: "This reset link has expired or was already used. Request a new one." };
    await setPassword(db, userId, password);
    await markEmailVerified(db, userId); // they proved control of the inbox
    await destroyAllSessions(userId);
    if ((await beginSignIn(userId)) === "needs_code") {
      await flash("Password updated. Enter your sign-in code to finish.");
      redirect(verifyPath("/tickets"));
    }
    await flash("Password updated. You're signed in.");
  } catch (err) {
    rethrowIfNavigation(err);
    return toFormState(err);
  }
  redirect("/tickets");
}

export async function verifyEmailToken(token: string): Promise<boolean> {
  const db = getDb();
  const userId = await consumeAuthToken(db, token, "verify_email");
  if (!userId) return false;
  await markEmailVerified(db, userId);
  return true;
}

export async function resendVerificationAction(): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) return { error: "Sign in first." };
  if (user.emailVerifiedAt) return { success: "Your email is already confirmed." };
  if (!(await rateLimit(`verify:${user.id}`, 3, 3600))) return { error: "We've sent several links already. Try again later." };
  const res = await sendVerificationEmail(user.id, user.email, user.name);
  if (!res.sent) {
    return res.reason === "not_configured"
      ? { error: "Email delivery isn't configured for this deployment yet." }
      : { error: "We couldn't send the email. Please try again shortly." };
  }
  return { success: `Confirmation link sent to ${user.email}.` };
}

export async function updateProfileAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/account");
  try {
    const organizerName = formData.has("organizerName") ? String(formData.get("organizerName")) : undefined;
    await updateProfile(getDb(), user.id, { name: String(formData.get("name") ?? ""), organizerName });
    return { success: "Profile saved." };
  } catch (err) {
    return toFormState(err);
  }
}

export async function changePasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/account");
  const next = String(formData.get("newPassword") ?? "");
  if (next !== String(formData.get("confirm") ?? "")) return { fieldErrors: { confirm: "Passwords don't match" } };
  try {
    if (!(await rateLimit(`pwchange:${user.id}`, 5, 900))) return { error: "Too many attempts. Try again in 15 minutes." };
    await changePassword(getDb(), user.id, String(formData.get("currentPassword") ?? ""), next);
    // Sign out other devices, keep this one.
    await destroyAllSessions(user.id);
    await createSession(user.id);
    return { success: "Password changed. Other devices have been signed out." };
  } catch (err) {
    return toFormState(err);
  }
}

export async function uploadAvatarAction(formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) return { error: "Sign in first." };
  const file = formData.get("file");
  if (!(file instanceof File)) return { error: "Choose a picture to upload." };
  try {
    if (!(await rateLimit(`avatar:${user.id}`, 20, 3600))) return { error: "Too many uploads. Try again later." };
    await setAvatar(getDb(), user.id, Buffer.from(await file.arrayBuffer()));
  } catch (err) {
    return toFormState(err);
  }
  revalidatePath("/", "layout");
  return { success: "Profile picture updated." };
}

export async function removeAvatarAction(): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) return { error: "Sign in first." };
  try {
    await removeAvatar(getDb(), user.id);
  } catch (err) {
    return toFormState(err);
  }
  revalidatePath("/", "layout");
  return { success: "Profile picture removed." };
}

export async function setIdleTimeoutAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/account");
  const raw = String(formData.get("idleTimeout") ?? "");
  const minutes = raw === "" || raw === "default" ? null : Number(raw);
  try {
    const db = getDb();
    await setIdleTimeout(db, user.id, minutes, IDLE_TIMEOUT_CHOICES);
    // Count from now, so a short limit doesn't sign this device out the moment it's saved.
    const sid = await getAuthSessionId();
    if (sid) await db.update(sessions).set({ lastSeenAt: new Date() }).where(eq(sessions.id, sid));
  } catch (err) {
    return toFormState(err);
  }
  revalidatePath("/", "layout");
  return { success: minutes ? "Automatic sign-out saved." : "You'll stay signed in for up to 30 days." };
}

/** Called by the browser when the inactivity limit passes with the app open. */
export async function idleSignOutAction() {
  await destroySession();
  redirect("/login?reason=idle");
}
