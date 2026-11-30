import "server-only";
import { cookies } from "next/headers";
import { generateToken, hashToken } from "./tokens";

/**
 * A long-lived, random per-browser cookie that identifies a device for online-event access. Unlike the
 * sign-in cookie it survives signing out, so a ticket stays locked to the device that first joined. It
 * proves nothing on its own: joining still requires the ticket owner's valid sign-in.
 */
export const DEVICE_COOKIE = "grove_device";
const DEVICE_MAX_AGE_S = 400 * 86_400; // the longest browsers allow

/** This device's key (SHA-256 of the cookie), or null if it has none yet. Safe to call while rendering. */
export async function getDeviceKey(): Promise<string | null> {
  const token = (await cookies()).get(DEVICE_COOKIE)?.value;
  return token ? hashToken(token) : null;
}

/** Returns this device's key, creating the cookie first if needed. Route handlers and Server Actions only. */
export async function ensureDeviceKey(): Promise<string> {
  const jar = await cookies();
  let token = jar.get(DEVICE_COOKIE)?.value;
  if (!token || token.length < 32) {
    token = generateToken();
    jar.set(DEVICE_COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: DEVICE_MAX_AGE_S,
    });
  }
  return hashToken(token);
}
