/**
 * End-to-end product flows against a running app with a migrated database.
 *   npm run dev   (in another terminal)
 *   npm run test:e2e
 * Creates its own users/events with unique emails, so it's safe to re-run on a dev database.
 */
import { expect, test, type Page } from "@playwright/test";

const stamp = () => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" && !/Failed to load resource.*(401|403|404)/.test(m.text())) errors.push(m.text());
  });
  return errors;
}

async function signup(page: Page, name: string, email: string, next?: string) {
  await page.goto(next ? `/signup?next=${encodeURIComponent(next)}` : "/signup");
  await page.getByLabel("Full name").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("grove-test-123");
  await page.getByRole("button", { name: "Create account" }).click();
}

function localInput(daysAhead: number, hour: number) {
  const d = new Date(Date.now() + daysAhead * 86_400_000);
  return `${d.toISOString().slice(0, 10)}T${String(hour).padStart(2, "0")}:00`;
}

test("organizer creates and publishes an event; attendee gets a ticket; organizer checks them in", async ({ page, browser }) => {
  const errors = collectErrors(page);
  const id = stamp();
  const title = `E2E Garden Party ${id}`;

  // --- Organizer onboarding -------------------------------------------------
  await signup(page, "Org E2E", `org-${id}@example.com`, "/organizer/onboarding");
  await expect(page).toHaveURL(/\/organizer\/onboarding/);
  await page.getByLabel("Organizer name").fill(`E2E Collective ${id}`);
  await page.getByRole("button", { name: "Turn on organizer tools" }).click();
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();

  // --- Create event (draft) ------------------------------------------------
  await page.goto("/organizer/events/new");
  await page.getByRole("button", { name: "Save draft & add tickets" }).click();
  await expect(page.getByText("Give your event a title")).toBeVisible(); // server-side validation

  await page.getByLabel("Event title").fill(title);
  await page.getByLabel("Category").selectOption("Community");
  await page.getByLabel("Starts").fill(localInput(5, 14));
  await page.getByLabel("Ends").fill(localInput(5, 18));
  await page.getByLabel("Venue name").fill("Freedom Park");
  await page.getByLabel("City").fill("Lagos");
  await page.getByRole("button", { name: "Save draft & add tickets" }).click();
  await expect(page).toHaveURL(/\/organizer\/events\/[0-9a-f-]+\/edit/);
  const eventId = page.url().match(/events\/([0-9a-f-]+)/)![1];

  // Draft is private.
  const anon = await browser.newContext();
  const anonPage = await anon.newPage();
  await anonPage.goto("/events");
  await expect(anonPage.getByText(title)).toHaveCount(0);

  // --- Ticket type ---------------------------------------------------------
  await page.getByLabel("Ticket name").fill("Free entry");
  await page.getByLabel(/^Price/).fill("0");
  await page.getByLabel("Quantity available").fill("2");
  await page.getByLabel("Limit per person").fill("1");
  await page.getByRole("button", { name: "Add ticket" }).click();
  await expect(page.getByText(/0 sold of 2/)).toBeVisible();

  // --- Publish -------------------------------------------------------------
  await page.goto(`/organizer/events/${eventId}`);
  await page.getByRole("button", { name: "Publish event" }).click();
  await expect(page.getByText("On sale").first()).toBeVisible();
  await anonPage.goto("/events?q=" + encodeURIComponent(id));
  await expect(anonPage.getByRole("link", { name: title })).toBeVisible();

  // --- Attendee gets a ticket ---------------------------------------------
  await anonPage.getByRole("link", { name: title }).click();
  await expect(anonPage.getByRole("heading", { name: title })).toBeVisible();
  await anonPage.getByRole("link", { name: "Sign in to get tickets" }).first().click();
  await anonPage.getByRole("link", { name: "Create an account" }).click();
  await anonPage.getByLabel("Full name").fill("Guest E2E");
  await anonPage.getByLabel("Email").fill(`guest-${id}@example.com`);
  await anonPage.getByLabel("Password", { exact: true }).fill("grove-test-123");
  await anonPage.getByRole("button", { name: "Create account" }).click();
  await expect(anonPage).toHaveURL(/\/events\//);
  await anonPage.getByRole("button", { name: "Get free tickets" }).click();
  await expect(anonPage.getByRole("heading", { name: "You're in." })).toBeVisible();
  await anonPage.getByRole("link", { name: /Show QR/ }).first().click();
  await expect(anonPage.getByRole("img", { name: /QR code for ticket/ })).toBeVisible();
  const code = (await anonPage.locator("dd .font-mono").first().textContent())!.trim();
  expect(code).toMatch(/^[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}$/);

  // Per-person limit is enforced on a second attempt.
  await anonPage.goto(page.url().replace(/\/organizer.*/, "") + "/events?q=" + encodeURIComponent(id));
  await anonPage.getByRole("link", { name: title }).click();
  await anonPage.getByRole("button", { name: "Get free tickets" }).click();
  await expect(anonPage.getByText(/limited to 1 per person/)).toBeVisible();

  // Attendee can't reach the organizer's management pages.
  const res = await anonPage.goto(`/organizer/events/${eventId}`);
  expect([200, 404]).toContain(res!.status());
  await expect(anonPage.getByText(/couldn.t find that page|Host events on Grove Ticket/)).toBeVisible();

  // --- Organizer checks the guest in ---------------------------------------
  await page.goto(`/organizer/events/${eventId}/attendees`);
  await expect(page.getByText("Guest E2E")).toBeVisible();
  await page.goto(`/organizer/events/${eventId}/scan`);
  // With no camera (CI) the scanner falls back to manual entry on its own; otherwise open it.
  const manual = page.getByRole("button", { name: "Enter code manually" });
  await manual.click({ timeout: 3000 }).catch(() => {});
  await expect(page.getByLabel("Ticket code")).toBeVisible();
  await page.getByLabel("Ticket code").fill(code.toLowerCase());
  await page.getByRole("button", { name: "Check" }).click();
  await expect(page.getByText("Admit", { exact: true })).toBeVisible();
  await expect(page.getByText("Guest E2E")).toBeVisible();
  await page.getByRole("button", { name: "Scan next" }).click();
  await page.getByLabel("Ticket code").fill(code);
  await page.getByRole("button", { name: "Check" }).click();
  await expect(page.getByText("Already used")).toBeVisible();
  await page.getByRole("button", { name: "Scan next" }).click();
  await page.getByLabel("Ticket code").fill("ZZZZ-ZZZZ-ZZZZ");
  await page.getByRole("button", { name: "Check" }).click();
  await expect(page.getByText("No ticket matches this code.")).toBeVisible();

  // Ticket now shows as used to the attendee.
  await anonPage.goto("/tickets");
  await expect(anonPage.getByText("Checked in").first()).toBeVisible();

  await anon.close();
  expect(errors, errors.join("\n")).toEqual([]);
});

test("auth guards, bad credentials and password reset request", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("/tickets");
  await expect(page).toHaveURL(/\/login\?next=%2Ftickets/);
  await page.getByLabel("Email").fill("nobody@example.com");
  await page.getByLabel("Password", { exact: true }).fill("wrong-pass-1");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("That email and password don't match an account.")).toBeVisible();

  await page.goto("/forgot-password");
  await page.getByLabel("Email").fill("nobody@example.com");
  await page.getByRole("button", { name: "Send reset link" }).click();
  // Dev prints the link to the console; production without an email provider says so honestly.
  await expect(page.getByText(/If an account exists|Password reset emails aren't available/)).toBeVisible();

  await page.goto("/reset-password?token=bogus");
  await expect(page.getByRole("heading", { name: "This link has expired" })).toBeVisible();
  expect(errors, errors.join("\n")).toEqual([]);
});
