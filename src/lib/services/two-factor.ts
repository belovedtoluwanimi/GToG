import "server-only";
import { randomBytes } from "node:crypto";
import { and, count, eq, gt, isNull, lt, or, sql } from "drizzle-orm";
import type { DbOrTx } from "../db";
import { loginChallenges, recoveryCodes, sessions, users } from "../db/schema";
import { generateToken, hashToken } from "../auth/tokens";
import { generateTotpSecret, matchTotp } from "../auth/totp";
import { UserError } from "../errors";

const RECOVERY_CODE_COUNT = 10;
const CHALLENGE_MINUTES = 10;
// Crockford base32 without look-alikes, same as ticket codes.
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

export function normalizeRecoveryCode(input: string): string {
  return input.toUpperCase().replace(/[\s-]/g, "").replace(/[IL]/g, "1").replace(/O/g, "0").replace(/U/g, "V");
}

function newRecoveryCode(): string {
  const bytes = randomBytes(10);
  let s = "";
  for (let i = 0; i < 10; i++) s += ALPHABET[bytes[i] & 31];
  return `${s.slice(0, 5)}-${s.slice(5)}`;
}

export async function getTwoFactorState(db: DbOrTx, userId: string) {
  const [u] = await db
    .select({ enabledAt: users.totpEnabledAt, pendingSecret: users.totpPendingSecret })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  const [{ remaining }] = await db
    .select({ remaining: count() })
    .from(recoveryCodes)
    .where(and(eq(recoveryCodes.userId, userId), isNull(recoveryCodes.usedAt)));
  return { enabledAt: u?.enabledAt ?? null, pendingSecret: u?.enabledAt ? null : (u?.pendingSecret ?? null), recoveryCodesLeft: remaining };
}

export async function isTwoFactorEnabled(db: DbOrTx, userId: string) {
  const [u] = await db.select({ on: users.totpEnabledAt }).from(users).where(eq(users.id, userId)).limit(1);
  return Boolean(u?.on);
}

/** Starts setup: stores a fresh secret that only becomes active once a code from it is confirmed. */
export async function beginTwoFactorSetup(db: DbOrTx, userId: string) {
  if (await isTwoFactorEnabled(db, userId)) throw new UserError("Two-step sign-in is already on.");
  const secret = generateTotpSecret();
  await db.update(users).set({ totpPendingSecret: secret, updatedAt: new Date() }).where(eq(users.id, userId));
  return secret;
}

export async function cancelTwoFactorSetup(db: DbOrTx, userId: string) {
  await db.update(users).set({ totpPendingSecret: null }).where(and(eq(users.id, userId), isNull(users.totpEnabledAt)));
}

async function replaceRecoveryCodes(db: DbOrTx, userId: string) {
  const codes = Array.from({ length: RECOVERY_CODE_COUNT }, newRecoveryCode);
  await db.delete(recoveryCodes).where(eq(recoveryCodes.userId, userId));
  await db.insert(recoveryCodes).values(codes.map((c) => ({ userId, codeHash: hashToken(normalizeRecoveryCode(c)) })));
  return codes;
}

/** Turns two-step sign-in on if `code` comes from the pending secret. Returns the backup codes to show once. */
export async function confirmTwoFactorSetup(db: import("../db").Database, userId: string, code: string) {
  const [u] = await db.select({ pending: users.totpPendingSecret, on: users.totpEnabledAt }).from(users).where(eq(users.id, userId)).limit(1);
  if (u?.on) throw new UserError("Two-step sign-in is already on.");
  if (!u?.pending) throw new UserError("Setup has expired. Start again.");
  const step = matchTotp(u.pending, code);
  if (step === null) {
    throw new UserError("That code didn't match. Check the time on your phone is set automatically, then try the newest code.", {
      code: "Code didn't match",
    });
  }
  return db.transaction(async (tx) => {
    await tx
      .update(users)
      .set({ totpSecret: u.pending, totpPendingSecret: null, totpEnabledAt: new Date(), totpLastStep: step, updatedAt: new Date() })
      .where(eq(users.id, userId));
    return replaceRecoveryCodes(tx, userId);
  });
}

/**
 * Checks a code from the authenticator app, or an unused backup code (which is then spent).
 * Atomic, so the same code can't be accepted twice even by concurrent requests.
 */
export async function verifySecondFactor(db: DbOrTx, userId: string, input: string): Promise<"app" | "recovery" | null> {
  const code = input.trim();
  if (/^\d{3}\s?\d{3}$/.test(code)) {
    const [u] = await db.select({ secret: users.totpSecret, last: users.totpLastStep }).from(users).where(eq(users.id, userId)).limit(1);
    if (!u?.secret) return null;
    const step = matchTotp(u.secret, code, { lastStep: u.last });
    if (step === null) return null;
    const [ok] = await db
      .update(users)
      .set({ totpLastStep: step })
      .where(and(eq(users.id, userId), or(isNull(users.totpLastStep), lt(users.totpLastStep, step))))
      .returning({ id: users.id });
    return ok ? "app" : null;
  }
  const normalized = normalizeRecoveryCode(code);
  if (normalized.length !== 10) return null;
  const [spent] = await db
    .update(recoveryCodes)
    .set({ usedAt: new Date() })
    .where(and(eq(recoveryCodes.userId, userId), eq(recoveryCodes.codeHash, hashToken(normalized)), isNull(recoveryCodes.usedAt)))
    .returning({ id: recoveryCodes.id });
  return spent ? "recovery" : null;
}

function wrongCode(): never {
  throw new UserError("That code isn't right. Use the current code from your authenticator app, or one of your backup codes.", {
    code: "Code isn't right",
  });
}

export async function disableTwoFactor(db: import("../db").Database, userId: string, code: string) {
  if (!(await verifySecondFactor(db, userId, code))) wrongCode();
  await db.transaction(async (tx) => {
    await tx
      .update(users)
      .set({ totpSecret: null, totpPendingSecret: null, totpEnabledAt: null, totpLastStep: null, updatedAt: new Date() })
      .where(eq(users.id, userId));
    await tx.delete(recoveryCodes).where(eq(recoveryCodes.userId, userId));
    await tx.delete(loginChallenges).where(eq(loginChallenges.userId, userId));
  });
}

export async function regenerateRecoveryCodes(db: DbOrTx, userId: string, code: string) {
  if (!(await isTwoFactorEnabled(db, userId))) throw new UserError("Two-step sign-in is off.");
  if (!(await verifySecondFactor(db, userId, code))) wrongCode();
  return replaceRecoveryCodes(db, userId);
}

/** Records that the first sign-in step passed. The returned token goes in a short-lived cookie. */
export async function createLoginChallenge(db: DbOrTx, userId: string) {
  const token = generateToken();
  await db.insert(loginChallenges).values({ id: hashToken(token), userId, expiresAt: new Date(Date.now() + CHALLENGE_MINUTES * 60_000) });
  if (Math.random() < 0.05) await db.delete(loginChallenges).where(lt(loginChallenges.expiresAt, new Date()));
  return { token, expiresAt: new Date(Date.now() + CHALLENGE_MINUTES * 60_000) };
}

export async function getLoginChallenge(db: DbOrTx, token: string) {
  const [row] = await db
    .select({ userId: loginChallenges.userId, email: users.email })
    .from(loginChallenges)
    .innerJoin(users, eq(users.id, loginChallenges.userId))
    .where(and(eq(loginChallenges.id, hashToken(token)), gt(loginChallenges.expiresAt, new Date())))
    .limit(1);
  return row ?? null;
}

/** Deletes the challenge; returns false if someone else already used it. */
export async function consumeLoginChallenge(db: DbOrTx, token: string) {
  const rows = await db.delete(loginChallenges).where(eq(loginChallenges.id, hashToken(token))).returning({ id: loginChallenges.id });
  return rows.length > 0;
}

/** Signs out every other device; used after turning two-step sign-in on. */
export async function revokeOtherSessions(db: DbOrTx, userId: string, keepSessionId: string | null) {
  await db
    .delete(sessions)
    .where(keepSessionId ? and(eq(sessions.userId, userId), sql`${sessions.id} <> ${keepSessionId}`) : eq(sessions.userId, userId));
}
