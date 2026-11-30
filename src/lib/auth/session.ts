import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq, gt, lt } from "drizzle-orm";
import { getDb } from "../db";
import { sessions, users, type User } from "../db/schema";
import { generateToken, hashToken } from "./tokens";
import { createLoginChallenge, isTwoFactorEnabled } from "../services/two-factor";

export const SESSION_COOKIE = "grove_session";
const SESSION_DAYS = 30;
const RENEW_WHEN_DAYS_LEFT = 15;

export type SessionUser = Pick<User, "id" | "email" | "name" | "emailVerifiedAt" | "organizerName" | "avatarImageId" | "idleTimeoutMinutes">;

/** Choices offered for automatic sign-out, in minutes. Null (not listed) is the 30-day default. */
export const IDLE_TIMEOUT_CHOICES = [15, 60, 1440, 10080] as const;

/** How often "last seen" is written: often enough for a 15-minute limit, rarely enough to be cheap. */
function touchEveryMs(idleMinutes: number | null) {
  return idleMinutes ? 60_000 : 15 * 60_000;
}

/** Holds a sign-in that passed its first step and is waiting for the authenticator code. */
export const TWO_FACTOR_COOKIE = "grove_2fa";

export async function createSession(userId: string) {
  const token = generateToken();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await getDb().insert(sessions).values({ id: hashToken(token), userId, expiresAt });
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

/**
 * Call once someone has proved the first step (password, Google, or a reset link). Signs them in,
 * unless two-step sign-in is on, in which case it starts a challenge and they must go to
 * /login/verify to enter their code.
 */
export async function beginSignIn(userId: string): Promise<"signed_in" | "needs_code"> {
  const db = getDb();
  if (!(await isTwoFactorEnabled(db, userId))) {
    await createSession(userId);
    return "signed_in";
  }
  const { token, expiresAt } = await createLoginChallenge(db, userId);
  (await cookies()).set(TWO_FACTOR_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
  return "needs_code";
}

export function verifyPath(next: string) {
  return `/login/verify${next ? `?next=${encodeURIComponent(next)}` : ""}`;
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await getDb().delete(sessions).where(eq(sessions.id, hashToken(token)));
  jar.delete(SESSION_COOKIE);
}

export async function destroyAllSessions(userId: string) {
  await getDb().delete(sessions).where(eq(sessions.userId, userId));
}

/** Resolves the signed-in user for this request, or null. Deduplicated per request. */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const db = getDb();
  const id = hashToken(token);
  const [row] = await db
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      emailVerifiedAt: users.emailVerifiedAt,
      organizerName: users.organizerName,
      avatarImageId: users.avatarImageId,
      idleTimeoutMinutes: users.idleTimeoutMinutes,
      expiresAt: sessions.expiresAt,
      lastSeenAt: sessions.lastSeenAt,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.id, id), gt(sessions.expiresAt, new Date())))
    .limit(1);
  if (!row) return null;

  // Automatic sign-out after the user's chosen period of inactivity.
  const idleMs = Date.now() - row.lastSeenAt.getTime();
  if (row.idleTimeoutMinutes && idleMs > row.idleTimeoutMinutes * 60_000) {
    await db.delete(sessions).where(eq(sessions.id, id));
    return null; // requireUser sees the leftover cookie and says the session ended
  }
  if (idleMs > touchEveryMs(row.idleTimeoutMinutes)) {
    await db.update(sessions).set({ lastSeenAt: new Date() }).where(eq(sessions.id, id));
  }

  // Sliding expiry: extend long-lived sessions in the database. The cookie is
  // refreshed the next time a server action runs (cookies are read-only during render).
  if (row.expiresAt.getTime() - Date.now() < RENEW_WHEN_DAYS_LEFT * 86_400_000) {
    const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
    await db.update(sessions).set({ expiresAt }).where(eq(sessions.id, id));
    try {
      jar.set(SESSION_COOKIE, token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        expires: expiresAt,
      });
    } catch {
      // Rendering context: cookie can't be written here; DB expiry is still extended.
    }
  }
  if (Math.random() < 0.01) {
    await db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
  }
  const { expiresAt: _ignored, lastSeenAt: _seen, ...user } = row;
  void _ignored;
  void _seen;
  return user;
});

/**
 * The current sign-in session's database id (SHA-256 of the cookie), which identifies this
 * browser/device. Not proof of anything on its own: services re-check it against the sessions table.
 */
export async function getAuthSessionId(): Promise<string | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return token ? hashToken(token) : null;
}

async function currentPath() {
  const h = await headers();
  return h.get("x-grove-path") ?? "/";
}

/** For pages: redirect to sign-in when there is no valid session. */
export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) {
    const jar = await cookies();
    const hadCookie = jar.has(SESSION_COOKIE);
    const next = await currentPath();
    redirect(`/login?next=${encodeURIComponent(next)}${hadCookie ? "&reason=expired" : ""}`);
  }
  return user;
}

/** For organizer pages: requires organizer tools to be activated. */
export async function requireOrganizer(): Promise<SessionUser & { organizerName: string }> {
  const user = await requireUser();
  if (!user.organizerName) redirect("/organizer/onboarding");
  return user as SessionUser & { organizerName: string };
}

export async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}
