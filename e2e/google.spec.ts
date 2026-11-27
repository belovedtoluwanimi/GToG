/**
 * "Continue with Google" against the OpenID mock (e2e/mock-google.mjs). Run with the app started with
 * GOOGLE_CLIENT_ID=test-client GOOGLE_CLIENT_SECRET=test-secret GOOGLE_OAUTH_MOCK_URL=http://localhost:4020
 *   E2E_MOCK_GOOGLE=1 E2E_BASE_URL=http://localhost:3100 npx playwright test google
 */
import { expect, test, type Page } from "@playwright/test";

test.skip(!process.env.E2E_MOCK_GOOGLE, "Set E2E_MOCK_GOOGLE to run Google sign-in flows against the mock");

async function googleChoose(page: Page, email: string, opts: { verified?: boolean } = {}) {
  await expect(page).toHaveTitle(/Google Accounts \(mock\)/);
  await page.getByLabel("Email").fill(email);
  if (opts.verified === false) await page.getByLabel("Verified").uncheck();
  await page.getByRole("button", { name: "Continue" }).click();
}

test("Google sign-up, return sign-in, linking, cancellation and unverified emails", async ({ page, browser }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const email = `grace-${Date.now()}@gmail.com`;

  // New account via Google, returning to where the user started.
  await page.goto("/signup?next=/events");
  await page.getByRole("link", { name: "Sign up with Google" }).click();
  await googleChoose(page, email);
  await page.waitForURL((u) => u.pathname === "/events");
  await expect(page.getByText(/Welcome to Grove Ticket, Grace/)).toBeVisible();
  await page.goto("/account");
  await expect(page.getByText(`Connected · ${email}`)).toBeVisible();
  await expect(page.getByRole("link", { name: "Create a password" })).toBeVisible();

  // Sign out, then back in with Google: same account.
  await page.getByRole("button", { name: "Sign out" }).last().click();
  await page.waitForURL((u) => u.pathname === "/");
  await page.goto("/tickets");
  await page.getByRole("link", { name: "Continue with Google" }).click();
  await googleChoose(page, email);
  await page.waitForURL((u) => u.pathname === "/tickets");
  await expect(page.getByRole("heading", { name: "My tickets" })).toBeVisible();

  // An existing password account gets linked when its owner uses Google with the same email.
  const other = await browser.newContext();
  const p2 = await other.newPage();
  const pwEmail = `linked-${Date.now()}@gmail.com`;
  await p2.goto("/signup");
  await p2.getByLabel("Full name").fill("Linus Link");
  await p2.getByLabel("Email").fill(pwEmail);
  await p2.getByLabel("Password", { exact: true }).fill("grove-test-123");
  await p2.getByRole("button", { name: "Create account" }).click();
  await p2.waitForURL(/\/events/);
  await other.close();
  const p3 = await (await browser.newContext()).newPage();
  await p3.goto("/login");
  await p3.getByRole("link", { name: "Continue with Google" }).click();
  await googleChoose(p3, pwEmail);
  await p3.waitForURL(/\/tickets/);
  await p3.goto("/account");
  await expect(p3.getByText(`Connected · ${pwEmail}`)).toBeVisible();

  // Cancel at Google, and unverified Google emails, both come back with a clear message.
  const p4 = await (await browser.newContext()).newPage();
  await p4.goto("/login");
  await p4.getByRole("link", { name: "Continue with Google" }).click();
  await p4.getByRole("button", { name: "Cancel" }).click();
  await expect(p4.getByText("Google sign-in was cancelled.")).toBeVisible();
  await p4.getByRole("link", { name: "Continue with Google" }).click();
  await googleChoose(p4, `unverified-${Date.now()}@gmail.com`, { verified: false });
  await expect(p4.getByText(/email isn't verified/)).toBeVisible();

  // A forged callback (wrong state) is rejected.
  await p4.goto("/api/auth/google/callback?code=abc&state=forged");
  await expect(p4.getByText("We couldn't sign you in with Google. Please try again.")).toBeVisible();

  expect(errors).toEqual([]);
});
