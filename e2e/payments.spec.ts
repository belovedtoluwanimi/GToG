/**
 * Paid checkout with commission split, against the Paystack mock (e2e/mock-paystack.mjs).
 * Run with the app started with PAYSTACK_SECRET_KEY=sk_test_mock and PAYSTACK_BASE_URL pointing to the mock:
 *   E2E_MOCK_PAYSTACK=http://localhost:4010 E2E_BASE_URL=http://localhost:3100 npx playwright test payments
 */
import { expect, test, type Page } from "@playwright/test";

const MOCK = process.env.E2E_MOCK_PAYSTACK;
test.skip(!MOCK, "Set E2E_MOCK_PAYSTACK to run payment flows against the Paystack mock");

const stamp = () => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const local = (days: number, hour: number) => {
  const d = new Date(Date.now() + days * 86_400_000);
  return `${d.toISOString().slice(0, 10)}T${String(hour).padStart(2, "0")}:00`;
};

async function signup(page: Page, name: string, email: string, next: string) {
  await page.goto(`/signup?next=${encodeURIComponent(next)}`);
  await page.getByLabel("Full name").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("grove-test-123");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL((u) => u.pathname === next.split("?")[0]);
}

test("organizer payouts, paid checkout with 5% commission split, decline path, idempotent webhooks", async ({ page, browser }) => {
  const id = stamp();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  // Organizer: onboarding + verified payout account (Paystack subaccount).
  await signup(page, "Ada Org", `pay-org-${id}@example.com`, "/organizer/onboarding");
  await page.getByLabel("Organizer name").fill(`Paid Events ${id}`);
  await page.getByRole("button", { name: "Turn on organizer tools" }).click();
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await page.goto("/organizer/payouts");
  await page.getByLabel("Bank").selectOption("058");
  await page.getByLabel("Account number").fill("0123456789");
  await expect(page.getByText("ADA TEST ORGANIZER")).toBeVisible();
  await page.getByRole("button", { name: "Set up payouts" }).click();
  await expect(page.getByText(/Payouts are set up/).first()).toBeVisible();
  await expect(page.getByText("Verified payout account")).toBeVisible();

  // Paid event.
  const title = `Paid Night ${id}`;
  await page.goto("/organizer/events/new");
  await page.getByLabel("Event title").fill(title);
  await page.getByLabel("Category").selectOption("Music");
  await page.getByLabel("Starts").fill(local(7, 19));
  await page.getByLabel("Ends").fill(local(7, 23));
  await page.getByLabel("Venue name").fill("Hall One");
  await page.getByLabel("City").fill("Lagos");
  await page.getByRole("button", { name: "Save draft & add tickets" }).click();
  await page.waitForURL(/\/edit/);
  const eventId = page.url().match(/events\/([0-9a-f-]+)/)![1];
  await page.getByLabel("Ticket name").fill("Regular");
  await page.getByLabel(/^Price/).fill("2500");
  await page.getByLabel("Quantity available").fill("10");
  await page.getByRole("button", { name: "Add ticket" }).click();
  await expect(page.getByText(/0 sold of 10/)).toBeVisible();
  await page.goto(`/organizer/events/${eventId}`);
  await page.getByRole("button", { name: "Publish event" }).click();
  await expect(page.getByText("On sale").first()).toBeVisible();

  // Buyer pays for 2 × ₦2,500.
  const buyerCtx = await browser.newContext();
  const buyer = await buyerCtx.newPage();
  buyer.on("pageerror", (e) => errors.push(e.message));
  await signup(buyer, "Bola Buyer", `pay-buyer-${id}@example.com`, "/events");
  await buyer.goto(`/events?q=${encodeURIComponent(id)}`);
  await buyer.getByRole("link", { name: title }).click();
  await buyer.getByRole("button", { name: "Add one Regular" }).click(); // 1 preselected → 2
  await buyer.getByRole("button", { name: /Continue to payment · ₦5,000/ }).click();
  await buyer.waitForURL(/\/checkout\//);
  await expect(buyer.locator("#amount")).toHaveText("Amount: NGN 5000.00");
  await expect(buyer.locator("#split")).toContainText("platform charge 25000"); // 5% of 500,000 kobo
  await expect(buyer.locator("#split")).toContainText("bearer subaccount");
  await buyer.getByRole("button", { name: "Pay now" }).click();
  await expect(buyer.getByRole("heading", { name: "You're in." })).toBeVisible();
  await expect(buyer.getByRole("link", { name: /Show QR/ })).toHaveCount(2); // two webhooks + callback, still 2 tickets

  // Organizer sees gross, commission and net payout.
  await page.goto(`/organizer/events/${eventId}`);
  await expect(page.getByText("₦4,750")).toBeVisible();
  await expect(page.getByText(/₦5,000 gross · ₦250 commission · 1 order/)).toBeVisible();

  // Declined payment issues nothing and releases inventory.
  const declCtx = await browser.newContext();
  const decl = await declCtx.newPage();
  await signup(decl, "Dayo Declined", `pay-decl-${id}@example.com`, "/events");
  await decl.goto(`/events?q=${encodeURIComponent(id)}`);
  await decl.getByRole("link", { name: title }).click();
  await decl.getByRole("button", { name: /Continue to payment/ }).click();
  await decl.waitForURL(/\/checkout\//);
  await decl.getByRole("button", { name: "Decline" }).click();
  await expect(decl.getByRole("heading", { name: "No tickets were issued" })).toBeVisible();
  await expect(decl.getByText(/Declined by issuer/)).toBeVisible();
  await page.goto(`/organizer/events/${eventId}/edit`);
  await expect(page.getByText(/2 sold of 10/)).toBeVisible();
  await expect(page.getByText(/held in checkout/)).toHaveCount(0);

  await buyerCtx.close();
  await declCtx.close();
  expect(errors).toEqual([]);
});
