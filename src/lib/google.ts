import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { appUrl } from "./config";

export class GoogleAuthError extends Error {}

export function googleEnabled(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

/** Testing only: GOOGLE_OAUTH_MOCK_URL points the flow at a local OpenID mock (see e2e/mock-google.mjs). */
function endpoints() {
  const mock = process.env.GOOGLE_OAUTH_MOCK_URL?.replace(/\/$/, "");
  return mock
    ? { authorize: `${mock}/o/oauth2/v2/auth`, token: `${mock}/token`, userinfo: `${mock}/v1/userinfo`, issuers: [mock] }
    : {
        authorize: "https://accounts.google.com/o/oauth2/v2/auth",
        token: "https://oauth2.googleapis.com/token",
        userinfo: "https://openidconnect.googleapis.com/v1/userinfo",
        issuers: ["https://accounts.google.com", "accounts.google.com"],
      };
}

export function redirectUri() {
  return `${appUrl()}/api/auth/google/callback`;
}

export function createPkce() {
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  return { verifier, challenge, state: randomBytes(24).toString("base64url") };
}

export function authorizationUrl(state: string, codeChallenge: string): string {
  const u = new URL(endpoints().authorize);
  u.search = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    redirect_uri: redirectUri(),
    response_type: "code",
    scope: "openid email profile",
    state,
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
    prompt: "select_account",
  }).toString();
  return u.toString();
}

export type GoogleProfile = { sub: string; email: string; email_verified: boolean; name: string };

function decodeJwtPayload(jwt: string): Record<string, unknown> {
  const part = jwt.split(".")[1];
  if (!part) throw new GoogleAuthError("Malformed ID token");
  return JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
}

/**
 * Exchanges the authorization code (with the PKCE verifier) directly with Google over TLS, checks
 * the ID token's audience, issuer and expiry, and returns the user's profile from the userinfo endpoint.
 */
export async function exchangeCodeForProfile(code: string, verifier: string): Promise<GoogleProfile> {
  const ep = endpoints();
  const tokenRes = await fetch(ep.token, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      code_verifier: verifier,
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: redirectUri(),
      grant_type: "authorization_code",
    }),
    signal: AbortSignal.timeout(10_000),
    cache: "no-store",
  }).catch((e) => {
    throw new GoogleAuthError(`Token request failed: ${(e as Error).message}`);
  });
  const tokens = (await tokenRes.json().catch(() => null)) as { access_token?: string; id_token?: string; error?: string } | null;
  if (!tokenRes.ok || !tokens?.access_token || !tokens.id_token) {
    throw new GoogleAuthError(`Token exchange rejected: ${tokens?.error ?? tokenRes.status}`);
  }

  // ID token was received directly from the token endpoint over TLS (OIDC Core 3.1.3.7),
  // so we validate its claims rather than re-fetching signing keys.
  const claims = decodeJwtPayload(tokens.id_token);
  const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!aud.includes(process.env.GOOGLE_CLIENT_ID)) throw new GoogleAuthError("ID token audience mismatch");
  if (!ep.issuers.includes(String(claims.iss))) throw new GoogleAuthError("ID token issuer mismatch");
  if (typeof claims.exp !== "number" || claims.exp * 1000 < Date.now()) throw new GoogleAuthError("ID token expired");

  const infoRes = await fetch(ep.userinfo, {
    headers: { Authorization: `Bearer ${tokens.access_token}` },
    signal: AbortSignal.timeout(10_000),
    cache: "no-store",
  });
  const info = (await infoRes.json().catch(() => null)) as Partial<GoogleProfile> | null;
  if (!infoRes.ok || !info?.sub || !info.email) throw new GoogleAuthError("Could not read the Google profile");
  if (info.sub !== claims.sub) throw new GoogleAuthError("Profile does not match ID token");
  return {
    sub: info.sub,
    email: info.email.toLowerCase(),
    email_verified: info.email_verified === true || (info.email_verified as unknown) === "true",
    name: (info.name || info.email.split("@")[0]).slice(0, 80),
  };
}
