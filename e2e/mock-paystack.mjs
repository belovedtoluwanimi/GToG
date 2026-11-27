/**
 * Minimal Paystack-compatible API for end-to-end tests. NOT used by the application at runtime;
 * the app talks to it only when PAYSTACK_BASE_URL points here.
 *
 *   MOCK_PAYSTACK_PORT=4010 MOCK_PAYSTACK_SECRET=sk_test_mock \
 *   MOCK_WEBHOOK_URL=http://localhost:3100/api/webhooks/paystack node e2e/mock-paystack.mjs
 *
 * Paying sends a signed charge.success webhook (twice, to exercise idempotency) and then
 * redirects the browser to the callback URL, like Paystack's hosted checkout.
 */
import http from "node:http";
import { createHmac, randomBytes } from "node:crypto";

const PORT = Number(process.env.MOCK_PAYSTACK_PORT ?? 4010);
const SECRET = process.env.MOCK_PAYSTACK_SECRET ?? "sk_test_mock";
const WEBHOOK = process.env.MOCK_WEBHOOK_URL;
const txns = new Map();
const subaccounts = new Map();
const BANKS = [
  { name: "Access Bank", code: "044", currency: "NGN", active: true },
  { name: "Guaranty Trust Bank", code: "058", currency: "NGN", active: true },
  { name: "Zenith Bank", code: "057", currency: "NGN", active: true },
];

const json = (res, status, body) => {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
};
const ok = (res, data, message = "OK") => json(res, 200, { status: true, message, data });
const fail = (res, status, message) => json(res, status, { status: false, message });
const readBody = (req) =>
  new Promise((resolve) => {
    let b = "";
    req.on("data", (c) => (b += c));
    req.on("end", () => resolve(b));
  });

async function sendWebhook(event, t) {
  if (!WEBHOOK) return;
  const body = JSON.stringify({ event, data: { reference: t.reference, amount: t.amount, currency: t.currency, status: t.status } });
  const signature = createHmac("sha512", SECRET).update(body).digest("hex");
  await fetch(WEBHOOK, { method: "POST", headers: { "Content-Type": "application/json", "x-paystack-signature": signature }, body }).catch(() => {});
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const p = url.pathname;

  // ---- Hosted checkout (browser) -------------------------------------------
  let m = p.match(/^\/checkout\/([^/]+)(\/(pay|decline))?$/);
  if (m) {
    const t = txns.get(decodeURIComponent(m[1]));
    if (!t) return fail(res, 404, "Unknown transaction");
    if (req.method === "POST" && m[3]) {
      t.status = m[3] === "pay" ? "success" : "failed";
      t.gateway_response = m[3] === "pay" ? "Approved" : "Declined by issuer";
      if (t.status === "success") {
        await Promise.all([sendWebhook("charge.success", t), sendWebhook("charge.success", t)]);
      }
      res.writeHead(302, { Location: `${t.callback_url}?reference=${encodeURIComponent(t.reference)}&trxref=${encodeURIComponent(t.reference)}` });
      return res.end();
    }
    res.writeHead(200, { "Content-Type": "text/html" });
    return res.end(`<!doctype html><title>Mock Paystack checkout</title><body style="font-family:sans-serif;padding:40px">
      <h1>Mock Paystack checkout</h1>
      <p id="amount">Amount: ${t.currency} ${(t.amount / 100).toFixed(2)}</p>
      <p id="split">Split: subaccount ${t.subaccount ?? "none"} · platform charge ${t.transaction_charge ?? 0} · bearer ${t.bearer ?? "-"}</p>
      <form method="post" action="/checkout/${encodeURIComponent(t.reference)}/pay"><button>Pay now</button></form>
      <form method="post" action="/checkout/${encodeURIComponent(t.reference)}/decline"><button>Decline</button></form></body>`);
  }
  m = p.match(/^\/__inspect\/(.+)$/);
  if (m) return ok(res, txns.get(decodeURIComponent(m[1])) ?? null);

  // ---- API ------------------------------------------------------------------
  if (req.headers.authorization !== `Bearer ${SECRET}`) return fail(res, 401, "Invalid key");
  if (req.method === "GET" && p === "/bank") return ok(res, BANKS);
  if (req.method === "GET" && p === "/bank/resolve") {
    const n = url.searchParams.get("account_number");
    if (!/^\d{10}$/.test(n ?? "") || n === "0000000000") return fail(res, 422, "Could not resolve account name");
    return ok(res, { account_number: n, account_name: "ADA TEST ORGANIZER" });
  }
  if (p === "/subaccount" && req.method === "POST") {
    const body = JSON.parse(await readBody(req));
    const code = `ACCT_${randomBytes(5).toString("hex")}`;
    subaccounts.set(code, body);
    return ok(res, { subaccount_code: code, ...body }, "Subaccount created");
  }
  m = p.match(/^\/subaccount\/(.+)$/);
  if (m && req.method === "PUT") {
    if (!subaccounts.has(m[1])) return fail(res, 404, "Subaccount not found");
    subaccounts.set(m[1], JSON.parse(await readBody(req)));
    return ok(res, { subaccount_code: m[1] });
  }
  if (p === "/transaction/initialize" && req.method === "POST") {
    const body = JSON.parse(await readBody(req));
    if (!body.email || !Number.isInteger(body.amount) || body.amount <= 0) return fail(res, 400, "Invalid amount or email");
    if (txns.has(body.reference)) return fail(res, 400, "Duplicate Transaction Reference");
    if (body.subaccount && !subaccounts.has(body.subaccount)) return fail(res, 400, "Invalid subaccount");
    txns.set(body.reference, { ...body, status: "abandoned" });
    return ok(res, { authorization_url: `http://localhost:${PORT}/checkout/${encodeURIComponent(body.reference)}`, reference: body.reference, access_code: "mock" });
  }
  m = p.match(/^\/transaction\/verify\/(.+)$/);
  if (m) {
    const t = txns.get(decodeURIComponent(m[1]));
    if (!t) return fail(res, 404, "Transaction reference not found");
    return ok(res, { status: t.status, reference: t.reference, amount: t.amount, currency: t.currency, gateway_response: t.gateway_response });
  }
  if (p === "/refund" && req.method === "POST") {
    const body = JSON.parse(await readBody(req));
    const t = txns.get(body.transaction);
    if (!t) return fail(res, 404, "Transaction not found");
    t.refunded = true;
    return ok(res, { status: "pending" });
  }
  return fail(res, 404, `No mock for ${req.method} ${p}`);
});

server.listen(PORT, () => console.log(`[mock-paystack] listening on :${PORT}`));
