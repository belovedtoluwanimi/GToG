import { createHash, randomBytes } from "node:crypto";

export function generateToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

// Crockford base32 without ambiguous characters (no I, L, O, U).
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

/** 12-character ticket code (60 bits of entropy), e.g. "7KQ2M9XRT4HB". */
export function generateTicketCode(): string {
  const bytes = randomBytes(12);
  let out = "";
  for (let i = 0; i < 12; i++) out += ALPHABET[bytes[i] & 31];
  return out;
}

/** Normalises human-entered codes: strips spaces/dashes/prefix, uppercases, maps look-alikes. */
export function normalizeTicketCode(input: string): string {
  let s = input.trim().toUpperCase();
  if (s.startsWith("GROVE:")) s = s.slice(6);
  return s.replace(/[\s-]/g, "").replace(/[IL]/g, "1").replace(/O/g, "0").replace(/U/g, "V");
}

export function formatTicketCode(code: string): string {
  return code.match(/.{1,4}/g)?.join("-") ?? code;
}

export function generateOrderReference(): string {
  return `GT-${Date.now().toString(36).toUpperCase()}-${randomBytes(5).toString("hex").toUpperCase()}`;
}
