import "server-only";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import type { DbOrTx } from "../db";
import { authTokens, oauthAccounts, payoutAccounts, sessions, users } from "../db/schema";
import { getDummyHash, hashPassword, verifyPassword } from "../auth/password";
import { generateToken, hashToken } from "../auth/tokens";
import { UserError } from "../errors";
import { passwordSchema } from "../validation";

export async function findUserByEmail(db: DbOrTx, email: string) {
  const [user] = await db
    .select()
    .from(users)
    .where(sql`lower(${users.email}) = ${email.toLowerCase()}`)
    .limit(1);
  return user ?? null;
}

export async function registerUser(db: DbOrTx, input: { name: string; email: string; password: string }) {
  const existing = await findUserByEmail(db, input.email);
  if (existing) {
    throw new UserError("An account with this email already exists.", {
      email: "An account with this email already exists. Sign in instead.",
    });
  }
  const passwordHash = await hashPassword(input.password);
  const [user] = await db
    .insert(users)
    .values({ name: input.name, email: input.email.toLowerCase(), passwordHash })
    .onConflictDoNothing()
    .returning();
  if (!user) throw new UserError("An account with this email already exists.");
  return user;
}

/** Returns the user when credentials match. Constant-ish time whether or not the account exists. */
export async function authenticate(db: DbOrTx, email: string, password: string) {
  const user = await findUserByEmail(db, email);
  if (!user) {
    await verifyPassword(password, await getDummyHash());
    return null;
  }
  if (!user.passwordHash) {
    // Google-only account: no password to match, but keep timing uniform.
    await verifyPassword(password, await getDummyHash());
    return null;
  }
  return (await verifyPassword(password, user.passwordHash)) ? user : null;
}

const TOKEN_TTL = { verify_email: 48 * 3600_000, reset_password: 3600_000 } as const;

export async function createAuthToken(db: DbOrTx, userId: string, purpose: keyof typeof TOKEN_TTL) {
  const token = generateToken();
  // Only one live token per purpose.
  await db
    .update(authTokens)
    .set({ usedAt: new Date() })
    .where(and(eq(authTokens.userId, userId), eq(authTokens.purpose, purpose), isNull(authTokens.usedAt)));
  await db.insert(authTokens).values({
    id: hashToken(token),
    userId,
    purpose,
    expiresAt: new Date(Date.now() + TOKEN_TTL[purpose]),
  });
  return token;
}

/** Atomically marks a token as used. Returns its user id, or null if invalid/expired/used. */
export async function consumeAuthToken(db: DbOrTx, token: string, purpose: keyof typeof TOKEN_TTL) {
  const [row] = await db
    .update(authTokens)
    .set({ usedAt: new Date() })
    .where(
      and(
        eq(authTokens.id, hashToken(token)),
        eq(authTokens.purpose, purpose),
        isNull(authTokens.usedAt),
        gt(authTokens.expiresAt, new Date()),
      ),
    )
    .returning({ userId: authTokens.userId });
  return row?.userId ?? null;
}

export async function isAuthTokenValid(db: DbOrTx, token: string, purpose: keyof typeof TOKEN_TTL) {
  const [row] = await db
    .select({ id: authTokens.id })
    .from(authTokens)
    .where(
      and(
        eq(authTokens.id, hashToken(token)),
        eq(authTokens.purpose, purpose),
        isNull(authTokens.usedAt),
        gt(authTokens.expiresAt, new Date()),
      ),
    )
    .limit(1);
  return Boolean(row);
}

export async function setPassword(db: DbOrTx, userId: string, password: string) {
  const parsed = passwordSchema.safeParse(password);
  if (!parsed.success) throw new UserError(parsed.error.issues[0].message, { password: parsed.error.issues[0].message });
  await db
    .update(users)
    .set({ passwordHash: await hashPassword(password), updatedAt: new Date() })
    .where(eq(users.id, userId));
}

export async function changePassword(db: DbOrTx, userId: string, current: string, next: string) {
  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!user || !user.passwordHash || !(await verifyPassword(current, user.passwordHash))) {
    throw new UserError("Your current password is incorrect.", { currentPassword: "Incorrect password" });
  }
  await setPassword(db, userId, next);
}

export async function markEmailVerified(db: DbOrTx, userId: string) {
  await db.update(users).set({ emailVerifiedAt: new Date() }).where(and(eq(users.id, userId), isNull(users.emailVerifiedAt)));
}

export async function updateProfile(db: DbOrTx, userId: string, input: { name: string; organizerName?: string | null }) {
  const name = input.name.trim();
  if (name.length < 2 || name.length > 80) throw new UserError("Enter your name (2–80 characters).", { name: "Enter your name" });
  const patch: Partial<typeof users.$inferInsert> = { name, updatedAt: new Date() };
  if (input.organizerName !== undefined && input.organizerName !== null) {
    const org = input.organizerName.trim();
    if (org.length < 2 || org.length > 80) {
      throw new UserError("Organizer name must be 2–80 characters.", { organizerName: "Use 2–80 characters" });
    }
    patch.organizerName = org;
  }
  await db.update(users).set(patch).where(eq(users.id, userId));
}

export async function activateOrganizer(db: DbOrTx, userId: string, organizerName: string) {
  const org = organizerName.trim();
  if (org.length < 2 || org.length > 80) {
    throw new UserError("Organizer name must be 2–80 characters.", { organizerName: "Use 2–80 characters" });
  }
  await db.update(users).set({ organizerName: org, updatedAt: new Date() }).where(eq(users.id, userId));
}

export async function getPayoutAccount(db: DbOrTx, userId: string) {
  const [row] = await db.select().from(payoutAccounts).where(eq(payoutAccounts.userId, userId)).limit(1);
  return row ?? null;
}

export function maskAccountNumber(n: string) {
  return n.length <= 4 ? n : `${"•".repeat(Math.max(0, n.length - 4))}${n.slice(-4)}`;
}

/**
 * Signs in (or signs up) with a verified Google identity.
 * - A known Google account returns its linked user.
 * - An existing account with the same email is linked. If that account's email was never verified,
 *   its password is removed and its sessions revoked first: whoever created it may not own the inbox
 *   (prevents account pre-hijacking). The owner can set a new password via "Forgot password".
 * - Otherwise a new, email-verified account is created without a password.
 */
export async function signInWithGoogle(
  db: import("../db").Database,
  profile: { sub: string; email: string; email_verified: boolean; name: string },
) {
  if (!profile.email_verified) {
    throw new UserError("Your Google account's email address isn't verified, so it can't be used to sign in.");
  }
  return db.transaction(async (tx) => {
    const [linked] = await tx
      .select({ user: users })
      .from(oauthAccounts)
      .innerJoin(users, eq(users.id, oauthAccounts.userId))
      .where(and(eq(oauthAccounts.provider, "google"), eq(oauthAccounts.providerAccountId, profile.sub)))
      .limit(1);
    if (linked) return { user: linked.user, created: false };

    let user = await findUserByEmail(tx, profile.email);
    let created = false;
    if (user) {
      if (!user.emailVerifiedAt) {
        await tx.update(users).set({ passwordHash: null, emailVerifiedAt: new Date(), updatedAt: new Date() }).where(eq(users.id, user.id));
        await tx.delete(sessions).where(eq(sessions.userId, user.id));
      }
    } else {
      [user] = await tx
        .insert(users)
        .values({ email: profile.email, name: profile.name.trim() || profile.email, passwordHash: null, emailVerifiedAt: new Date() })
        .onConflictDoNothing()
        .returning();
      if (!user) user = (await findUserByEmail(tx, profile.email))!;
      created = true;
    }
    await tx
      .insert(oauthAccounts)
      .values({ provider: "google", providerAccountId: profile.sub, userId: user.id, email: profile.email })
      .onConflictDoNothing();
    return { user, created };
  });
}

export async function getSignInMethods(db: DbOrTx, userId: string) {
  const [u] = await db.select({ hasPassword: sql<boolean>`${users.passwordHash} is not null` }).from(users).where(eq(users.id, userId));
  const links = await db.select({ provider: oauthAccounts.provider, email: oauthAccounts.email }).from(oauthAccounts).where(eq(oauthAccounts.userId, userId));
  return { hasPassword: Boolean(u?.hasPassword), google: links.find((l) => l.provider === "google") ?? null };
}

/** Saves the automatic sign-out choice: one of IDLE_TIMEOUT_CHOICES (minutes), or null for the 30-day default. */
export async function setIdleTimeout(db: DbOrTx, userId: string, minutes: number | null, allowed: readonly number[]) {
  if (minutes !== null && !allowed.includes(minutes)) throw new UserError("Choose one of the options.");
  await db.update(users).set({ idleTimeoutMinutes: minutes, updatedAt: new Date() }).where(eq(users.id, userId));
}
