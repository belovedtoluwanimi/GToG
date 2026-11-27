/**
 * Minimal Google-compatible OpenID Connect provider for end-to-end tests. NOT used at runtime;
 * the app talks to it only when GOOGLE_OAUTH_MOCK_URL points here.
 *   MOCK_GOOGLE_PORT=4020 MOCK_GOOGLE_CLIENT_ID=test-client MOCK_GOOGLE_CLIENT_SECRET=test-secret node e2e/mock-google.mjs
 * Enforces PKCE (S256), client secret, redirect URI and single-use codes like Google does.
 */
import http from "node:http";
import { createHash, randomBytes } from "node:crypto";

const PORT = Number(process.env.MOCK_GOOGLE_PORT ?? 4020);
const ISS = `http://localhost:${PORT}`;
const CLIENT_ID = process.env.MOCK_GOOGLE_CLIENT_ID ?? "test-client";
const SECRET = process.env.MOCK_GOOGLE_CLIENT_SECRET ?? "test-secret";
const codes = new Map();
const tokens = new Map();
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const read = (req) => new Promise((r) => { let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => r(b)); });
const json = (res, s, body) => { res.writeHead(s, { "Content-Type": "application/json" }); res.end(JSON.stringify(body)); };

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, ISS);
    if (url.pathname === "/o/oauth2/v2/auth" && req.method === "GET") {
      const q = Object.fromEntries(url.searchParams);
      if (q.client_id !== CLIENT_ID || q.code_challenge_method !== "S256" || !q.code_challenge) return json(res, 400, { error: "invalid_request" });
      const hidden = ["redirect_uri", "state", "code_challenge"].map((k) => `<input type="hidden" name="${k}" value="${esc(q[k])}">`).join("");
      res.writeHead(200, { "Content-Type": "text/html" });
      return res.end(`<!doctype html><title>Sign in - Google Accounts (mock)</title><body style="font-family:sans-serif;padding:40px">
        <h1>Choose an account</h1>
        <form method="post" action="/approve">${hidden}
          <label>Email <input name="email" value=""></label>
          <label>Name <input name="name" value="Grace Hopper"></label>
          <label><input type="checkbox" name="verified" checked> Verified</label>
          <button>Continue</button></form>
        <form method="post" action="/deny">${hidden}<button>Cancel</button></form></body>`);
    }
    if ((url.pathname === "/approve" || url.pathname === "/deny") && req.method === "POST") {
      const f = Object.fromEntries(new URLSearchParams(await read(req)));
      const back = new URL(f.redirect_uri);
      back.searchParams.set("state", f.state);
      if (url.pathname === "/deny") back.searchParams.set("error", "access_denied");
      else {
        const code = randomBytes(16).toString("hex");
        const email = f.email.toLowerCase();
        codes.set(code, { challenge: f.code_challenge, redirect_uri: f.redirect_uri, sub: `mock-${createHash("sha256").update(email).digest("hex").slice(0, 16)}`, email, name: f.name, verified: f.verified === "on" });
        back.searchParams.set("code", code);
      }
      res.writeHead(302, { Location: back.toString() });
      return res.end();
    }
    if (url.pathname === "/token" && req.method === "POST") {
      const f = Object.fromEntries(new URLSearchParams(await read(req)));
      const c = codes.get(f.code);
      codes.delete(f.code); // single use
      if (!c || f.client_id !== CLIENT_ID || f.client_secret !== SECRET || f.redirect_uri !== c.redirect_uri) return json(res, 400, { error: "invalid_grant" });
      if (createHash("sha256").update(f.code_verifier ?? "").digest("base64url") !== c.challenge) return json(res, 400, { error: "invalid_grant" });
      const access = randomBytes(16).toString("hex");
      tokens.set(access, c);
      const idToken = `${b64({ alg: "none" })}.${b64({ iss: ISS, aud: CLIENT_ID, sub: c.sub, email: c.email, exp: Math.floor(Date.now() / 1000) + 3600 })}.`;
      return json(res, 200, { access_token: access, id_token: idToken, token_type: "Bearer", expires_in: 3600 });
    }
    if (url.pathname === "/v1/userinfo") {
      const c = tokens.get((req.headers.authorization ?? "").replace("Bearer ", ""));
      if (!c) return json(res, 401, { error: "invalid_token" });
      return json(res, 200, { sub: c.sub, email: c.email, email_verified: c.verified, name: c.name });
    }
    json(res, 404, { error: "not_found" });
  })
  .listen(PORT, () => console.log(`[mock-google] listening on :${PORT}`));
