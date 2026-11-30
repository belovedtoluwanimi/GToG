import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { db, makeUser, setupCleanDatabase } from "./helpers";
import { base32Decode, base32Encode, currentStep, matchTotp, otpauthUri, totpAt } from "@/lib/auth/totp";
import {
  beginTwoFactorSetup,
  confirmTwoFactorSetup,
  consumeLoginChallenge,
  createLoginChallenge,
  disableTwoFactor,
  getLoginChallenge,
  getTwoFactorState,
  isTwoFactorEnabled,
  regenerateRecoveryCodes,
  verifySecondFactor,
} from "@/lib/services/two-factor";
import { removeAvatar, setAvatar } from "@/lib/services/avatar";
import { images, loginChallenges, users } from "@/lib/db/schema";

setupCleanDatabase();

// RFC 6238 appendix B, SHA-1 seed "12345678901234567890" (last 6 of the 8-digit values).
const RFC_SECRET = base32Encode(Buffer.from("12345678901234567890"));

describe("TOTP", () => {
  it("matches the RFC 6238 test vectors", () => {
    expect(RFC_SECRET).toBe("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
    expect(base32Decode(RFC_SECRET).toString()).toBe("12345678901234567890");
    expect(totpAt(RFC_SECRET, Math.floor(59 / 30))).toBe("287082");
    expect(totpAt(RFC_SECRET, Math.floor(1111111109 / 30))).toBe("081804");
    expect(totpAt(RFC_SECRET, Math.floor(1234567890 / 30))).toBe("005924");
    expect(totpAt(RFC_SECRET, Math.floor(2000000000 / 30))).toBe("279037");
  });

  it("allows one step of drift, refuses older steps and junk", () => {
    const now = 1_700_000_000_000;
    const step = currentStep(now);
    expect(matchTotp(RFC_SECRET, totpAt(RFC_SECRET, step), { now })).toBe(step);
    expect(matchTotp(RFC_SECRET, totpAt(RFC_SECRET, step - 1), { now })).toBe(step - 1);
    expect(matchTotp(RFC_SECRET, totpAt(RFC_SECRET, step + 1), { now })).toBe(step + 1);
    expect(matchTotp(RFC_SECRET, totpAt(RFC_SECRET, step - 2), { now })).toBeNull();
    expect(matchTotp(RFC_SECRET, totpAt(RFC_SECRET, step), { now, lastStep: step })).toBeNull();
    expect(matchTotp(RFC_SECRET, "abcdef", { now })).toBeNull();
  });

  it("builds a setup link authenticator apps understand", () => {
    const uri = otpauthUri("ABC", "ada@example.com");
    expect(uri).toBe("otpauth://totp/Grove%20Ticket:ada%40example.com?secret=ABC&issuer=Grove+Ticket&algorithm=SHA1&digits=6&period=30");
  });
});

async function enable(userId: string) {
  const secret = await beginTwoFactorSetup(db, userId);
  const codes = await confirmTwoFactorSetup(db, userId, totpAt(secret, currentStep() - 1));
  return { secret, codes };
}

describe("two-step sign-in", () => {
  it("only turns on after a correct code from the new secret", async () => {
    const user = await makeUser();
    const secret = await beginTwoFactorSetup(db, user.id);
    expect((await getTwoFactorState(db, user.id)).pendingSecret).toBe(secret);
    await expect(confirmTwoFactorSetup(db, user.id, "000000")).rejects.toThrow(/didn't match/);
    expect(await isTwoFactorEnabled(db, user.id)).toBe(false);

    const codes = await confirmTwoFactorSetup(db, user.id, totpAt(secret, currentStep()));
    expect(codes).toHaveLength(10);
    expect(new Set(codes).size).toBe(10);
    const state = await getTwoFactorState(db, user.id);
    expect(state.enabledAt).toBeInstanceOf(Date);
    expect(state.pendingSecret).toBeNull();
    expect(state.recoveryCodesLeft).toBe(10);
  });

  it("accepts each app code once", async () => {
    const user = await makeUser();
    const { secret } = await enable(user.id);
    const code = totpAt(secret, currentStep());
    const [a, b] = await Promise.all([verifySecondFactor(db, user.id, code), verifySecondFactor(db, user.id, code)]);
    expect([a, b].filter(Boolean)).toEqual(["app"]);
    // The setup code's step was recorded, so it can't be reused either.
    expect(await verifySecondFactor(db, user.id, totpAt(secret, currentStep() - 1))).toBeNull();
  });

  it("spends backup codes once, in any case and with or without the dash", async () => {
    const user = await makeUser();
    const { codes } = await enable(user.id);
    expect(await verifySecondFactor(db, user.id, codes[0].toLowerCase().replace("-", " "))).toBe("recovery");
    expect(await verifySecondFactor(db, user.id, codes[0])).toBeNull();
    expect((await getTwoFactorState(db, user.id)).recoveryCodesLeft).toBe(9);
    const other = await makeUser("Other Person");
    expect(await verifySecondFactor(db, other.id, codes[1])).toBeNull();
  });

  it("replaces backup codes and turns off only with a valid code", async () => {
    const user = await makeUser();
    const { secret, codes } = await enable(user.id);
    await expect(regenerateRecoveryCodes(db, user.id, "123456")).rejects.toThrow(/isn't right/);
    const fresh = await regenerateRecoveryCodes(db, user.id, codes[0]);
    expect(await verifySecondFactor(db, user.id, codes[1])).toBeNull(); // old set gone
    await expect(disableTwoFactor(db, user.id, "nope")).rejects.toThrow(/isn't right/);
    await disableTwoFactor(db, user.id, fresh[0]);
    expect(await isTwoFactorEnabled(db, user.id)).toBe(false);
    expect(await verifySecondFactor(db, user.id, totpAt(secret, currentStep() + 1))).toBeNull();
  });

  it("login challenges expire and can be used once", async () => {
    const user = await makeUser();
    const { token } = await createLoginChallenge(db, user.id);
    expect((await getLoginChallenge(db, token))?.userId).toBe(user.id);
    expect(await getLoginChallenge(db, "wrong")).toBeNull();
    expect(await consumeLoginChallenge(db, token)).toBe(true);
    expect(await consumeLoginChallenge(db, token)).toBe(false);
    expect(await getLoginChallenge(db, token)).toBeNull();

    const { token: old } = await createLoginChallenge(db, user.id);
    await db.update(loginChallenges).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(loginChallenges.userId, user.id));
    expect(await getLoginChallenge(db, old)).toBeNull();
  });
});

describe("profile pictures", () => {
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(100)]);

  it("stores a picture, replaces the old one and removes it", async () => {
    const user = await makeUser();
    const first = await setAvatar(db, user.id, jpeg);
    const second = await setAvatar(db, user.id, jpeg);
    expect((await db.select().from(images).where(eq(images.id, first))).length).toBe(0);
    const [u] = await db.select({ a: users.avatarImageId }).from(users).where(eq(users.id, user.id));
    expect(u.a).toBe(second);
    await removeAvatar(db, user.id);
    const [after] = await db.select({ a: users.avatarImageId }).from(users).where(eq(users.id, user.id));
    expect(after.a).toBeNull();
    expect((await db.select().from(images).where(eq(images.id, second))).length).toBe(0);
  });

  it("refuses files that aren't images or are too big", async () => {
    const user = await makeUser();
    await expect(setAvatar(db, user.id, Buffer.from("<svg onload=alert(1)>"))).rejects.toThrow(/JPEG, PNG or WebP/);
    await expect(setAvatar(db, user.id, Buffer.concat([jpeg, Buffer.alloc(700 * 1024)]))).rejects.toThrow(/too large/);
  });
});
