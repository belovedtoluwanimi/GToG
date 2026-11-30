import { beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { db, makeUser, setupCleanDatabase } from "./helpers";
import { TEST_DATABASE_URL } from "./global-setup";
import { sessions, users } from "@/lib/db/schema";
import { setIdleTimeout } from "@/lib/services/users";

// A fake cookie jar standing in for the browser.
const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
    has: (name: string) => jar.has(name),
    set: (name: string, value: string) => void jar.set(name, value),
    delete: (name: string) => void jar.delete(name),
  }),
  headers: async () => new Headers(),
}));

process.env.DATABASE_URL = TEST_DATABASE_URL;
const { createSession, getCurrentUser, IDLE_TIMEOUT_CHOICES } = await import("@/lib/auth/session");

setupCleanDatabase();
beforeEach(() => jar.clear());

async function backdate(userId: string, minutes: number) {
  await db.update(sessions).set({ lastSeenAt: new Date(Date.now() - minutes * 60_000) }).where(eq(sessions.userId, userId));
}

describe("automatic sign-out", () => {
  it("keeps the 30-day default when no limit is chosen", async () => {
    const user = await makeUser();
    await createSession(user.id);
    await backdate(user.id, 3 * 24 * 60);
    expect((await getCurrentUser())?.id).toBe(user.id);
  });

  it("signs out after the chosen time without use, and not before", async () => {
    const user = await makeUser();
    await setIdleTimeout(db, user.id, 15, IDLE_TIMEOUT_CHOICES);
    await createSession(user.id);

    await backdate(user.id, 10);
    expect((await getCurrentUser())?.id).toBe(user.id);
    // That visit counted as activity, so the clock restarted.
    const [s] = await db.select({ seen: sessions.lastSeenAt }).from(sessions).where(eq(sessions.userId, user.id));
    expect(Date.now() - s.seen.getTime()).toBeLessThan(5_000);

    await backdate(user.id, 16);
    expect(await getCurrentUser()).toBeNull();
    expect(await db.select().from(sessions).where(eq(sessions.userId, user.id))).toHaveLength(0);
  });

  it("only accepts the offered choices", async () => {
    const user = await makeUser();
    await expect(setIdleTimeout(db, user.id, 1, IDLE_TIMEOUT_CHOICES)).rejects.toThrow(/Choose one/);
    await setIdleTimeout(db, user.id, null, IDLE_TIMEOUT_CHOICES);
    const [u] = await db.select({ m: users.idleTimeoutMinutes }).from(users).where(eq(users.id, user.id));
    expect(u.m).toBeNull();
  });
});
