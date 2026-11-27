import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { db, makeUser, setupCleanDatabase } from "./helpers";
import { authenticate, getSignInMethods, markEmailVerified, registerUser, signInWithGoogle } from "@/lib/services/users";
import { oauthAccounts, sessions, users } from "@/lib/db/schema";

setupCleanDatabase();

const profile = (over: Partial<{ sub: string; email: string; email_verified: boolean; name: string }> = {}) => ({
  sub: `g-${Math.random().toString(36).slice(2)}`,
  email: `g-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@gmail.com`,
  email_verified: true,
  name: "Grace Hopper",
  ...over,
});

describe("Google sign-in", () => {
  it("creates a verified, password-less account and returns the same user next time", async () => {
    const p = profile();
    const first = await signInWithGoogle(db, p);
    expect(first.created).toBe(true);
    expect(first.user.emailVerifiedAt).not.toBeNull();
    expect(first.user.passwordHash).toBeNull();
    const again = await signInWithGoogle(db, { ...p, email: "changed@gmail.com" }); // matched by Google sub, not email
    expect(again).toMatchObject({ created: false, user: { id: first.user.id } });
    expect(await getSignInMethods(db, first.user.id)).toMatchObject({ hasPassword: false, google: { email: p.email } });
    // A Google-only account can't be entered with a guessed password.
    expect(await authenticate(db, p.email, "")).toBeNull();
  });

  it("links to an existing verified account and keeps its password", async () => {
    const u = await makeUser("Linker");
    await markEmailVerified(db, u.id);
    const res = await signInWithGoogle(db, profile({ email: u.email }));
    expect(res).toMatchObject({ created: false, user: { id: u.id } });
    expect(await authenticate(db, u.email, "password123")).not.toBeNull();
  });

  it("defends against account pre-hijacking on unverified accounts", async () => {
    // Attacker registers the victim's email first (never verified) and stays signed in.
    const squatted = await registerUser(db, { name: "Attacker", email: "victim@gmail.com", password: "attacker123" });
    await db.insert(sessions).values({ id: "attacker-session", userId: squatted.id, expiresAt: new Date(Date.now() + 86_400_000) });

    const res = await signInWithGoogle(db, profile({ email: "victim@gmail.com", name: "Victim" }));
    expect(res.user.id).toBe(squatted.id);
    expect(await authenticate(db, "victim@gmail.com", "attacker123")).toBeNull(); // attacker's password removed
    expect(await db.select().from(sessions).where(eq(sessions.userId, squatted.id))).toHaveLength(0); // sessions revoked
    const [row] = await db.select().from(users).where(eq(users.id, squatted.id));
    expect(row.emailVerifiedAt).not.toBeNull();
  });

  it("rejects Google accounts whose email isn't verified", async () => {
    await expect(signInWithGoogle(db, profile({ email_verified: false }))).rejects.toThrow(/isn't verified/);
    expect(await db.select().from(oauthAccounts)).toHaveLength(0);
  });
});
