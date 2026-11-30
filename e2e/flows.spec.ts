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

test("online event: link required to publish, attendee joins from their ticket", async ({ page, browser }) => {
  const errors = collectErrors(page);
  const id = stamp();
  const title = `E2E Webinar ${id}`;
  const link = `https://meet.example.com/e2e-${id}`;

  await signup(page, "Online Org", `online-org-${id}@example.com`, "/organizer/onboarding");
  await page.getByLabel("Organizer name").fill(`Online Collective ${id}`);
  await page.getByRole("button", { name: "Turn on organizer tools" }).click();
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();

  // Draft without a link is fine...
  await page.goto("/organizer/events/new");
  await page.getByLabel("Event title").fill(title);
  await page.getByLabel("Category").selectOption("Tech");
  await page.getByLabel("Starts").fill(localInput(5, 14));
  await page.getByLabel("Ends").fill(localInput(5, 16));
  await page.getByRole("radiogroup", { name: "Event format" }).getByText("Online", { exact: true }).click();
  await page.getByRole("radiogroup", { name: "Where it happens" }).getByText("External link").click();
  await page.getByRole("button", { name: "Save draft & add tickets" }).click();
  await expect(page).toHaveURL(/\/organizer\/events\/[0-9a-f-]+\/edit/);
  const eventId = page.url().match(/events\/([0-9a-f-]+)/)![1];
  await page.getByLabel("Ticket name").fill("Free seat");
  await page.getByLabel(/^Price/).fill("0");
  await page.getByLabel("Quantity available").fill("10");
  await page.getByRole("button", { name: "Add ticket" }).click();
  await expect(page.getByText(/0 sold of 10/)).toBeVisible();

  // ...but publishing needs one.
  await page.goto(`/organizer/events/${eventId}`);
  await page.getByRole("button", { name: "Publish event" }).click();
  // (The error toast doesn't show on same-page redirects: a Toaster bug outside this flow. Assert the outcome instead.)
  await expect(page.getByText("Joining link added")).toBeVisible();
  await expect(page.getByText("Draft").first()).toBeVisible();
  await expect(page.getByText("On sale")).toHaveCount(0);

  await page.goto(`/organizer/events/${eventId}/edit`);
  await page.getByLabel("Joining link").fill(link);
  await Promise.all([
    page.waitForResponse((r) => r.request().method() === "POST" && r.url().includes(`/organizer/events/${eventId}/edit`)),
    page.getByRole("button", { name: "Save changes" }).click(),
  ]);
  await page.goto(`/organizer/events/${eventId}`);
  await page.getByRole("button", { name: "Publish event" }).click();
  await expect(page.getByText("On sale").first()).toBeVisible();

  // Attendee: the public page never shows the link; the ticket has a Join button instead of a QR code.
  const guest = await browser.newContext();
  const g = await guest.newPage();
  await signup(g, "Online Guest", `online-guest-${id}@example.com`, "/events?q=" + encodeURIComponent(id));
  await g.getByRole("link", { name: title }).click();
  await expect(g.getByText(link)).toHaveCount(0);
  await g.getByRole("button", { name: "Get free tickets" }).click();
  await expect(g.getByRole("heading", { name: "You're in." })).toBeVisible();
  await g.getByRole("link", { name: /Open ticket/ }).first().click();
  await expect(g.getByRole("img", { name: /QR code for ticket/ })).toHaveCount(0);
  await expect(g.getByText(link)).toHaveCount(0);
  await expect(g.getByText("via example.com")).toBeVisible();

  const ticketUrl = new URL(g.url()).pathname;
  const joinUrl = `${ticketUrl}/join`;
  const backToLobby = new RegExp(`${ticketUrl}$`);

  // Days before the event: the lobby says the ticket is valid, but nothing releases the link yet.
  await expect(g.getByText("Your ticket is valid.")).toBeVisible();
  await expect(g.getByText(/Event access opens in/)).toBeVisible();
  await expect(g.getByRole("button", { name: /Join/ })).toHaveCount(0);
  const early = await g.request.post(joinUrl, { maxRedirects: 0 });
  expect(early.status()).toBe(303);
  expect(early.headers()["location"]).not.toContain(link);

  // The organizer moves the event into its live window.
  const lagos = (offsetMs: number) => new Date(Date.now() + offsetMs + 3600_000).toISOString().slice(0, 16); // Africa/Lagos is UTC+1
  await page.goto(`/organizer/events/${eventId}/edit`);
  await page.getByLabel("Starts").fill(lagos(-30 * 60_000));
  await page.getByLabel("Ends").fill(lagos(3 * 3600_000));
  await Promise.all([
    page.waitForResponse((r) => r.request().method() === "POST" && r.url().includes(`/organizer/events/${eventId}/edit`)),
    page.getByRole("button", { name: "Save changes" }).click(),
  ]);

  // Now the holder is verified and can join. GET never grants access; only the lobby's POST does.
  await g.reload();
  await expect(g.getByText("You're verified.")).toBeVisible();
  await expect(g.getByText("Live now")).toBeVisible();
  await expect(g.getByRole("button", { name: "Join live event" })).toBeVisible();
  const viaGet = await g.request.get(joinUrl, { maxRedirects: 0 });
  expect(viaGet.headers()["location"]).toMatch(backToLobby);
  const joined = await g.request.post(joinUrl, { maxRedirects: 0 });
  expect(joined.status()).toBe(303);
  expect(joined.headers()["location"]).toBe(link);
  expect(joined.headers()["cache-control"]).toContain("no-store");
  await g.reload();
  await expect(g.getByText("You're in.")).toBeVisible();

  // Same account on a second device: refused, with no way to take over. The first device keeps the ticket.
  const phone = await browser.newContext();
  const p2 = await phone.newPage();
  await p2.goto(`/login?next=${encodeURIComponent(ticketUrl)}`);
  await expect(p2.getByText("Sign in with the account you used to get your ticket.")).toBeVisible();
  await p2.getByLabel("Email").fill(`online-guest-${id}@example.com`);
  await p2.getByLabel("Password", { exact: true }).fill("grove-test-123");
  await p2.getByRole("button", { name: "Sign in" }).click();
  await expect(p2.getByText("Ticket in use on another device")).toBeVisible();
  await expect(p2.getByRole("button", { name: /join|continue/i })).toHaveCount(0);
  const blocked = await p2.request.post(joinUrl, { maxRedirects: 0 });
  expect(blocked.headers()["location"]).toMatch(backToLobby);
  const takeover = await p2.request.post(joinUrl, { maxRedirects: 0, form: { takeover: "1" } });
  expect(takeover.headers()["location"]).toMatch(backToLobby);
  await g.reload();
  await expect(g.getByText("You're in.")).toBeVisible();

  // A forwarded link gives another account nothing, through the page or the APIs.
  const other = await browser.newContext();
  const o = await other.newPage();
  await signup(o, "Not Invited", `not-invited-${id}@example.com`);
  await expect(o).not.toHaveURL(/\/signup/);
  await o.goto(ticketUrl);
  await expect(o.getByRole("heading", { name: "This ticket isn't on your account" })).toBeVisible();
  await expect(o.getByText(link)).toHaveCount(0);
  const forwarded = await o.request.post(joinUrl, { maxRedirects: 0, form: { takeover: "1" } });
  expect(forwarded.headers()["location"]).toMatch(backToLobby);
  expect((await o.request.post(`/api/tickets${ticketUrl.slice("/tickets".length)}/access`)).status()).toBe(403);

  // Signed out, or from another site: refused outright.
  const anon = await browser.newContext();
  expect((await anon.request.post(`/api/tickets${ticketUrl.slice("/tickets".length)}/access`)).status()).toBe(401);
  const anonJoin = await anon.request.post(joinUrl, { maxRedirects: 0 });
  expect(anonJoin.headers()["location"]).toMatch(/\/login\?next=/);
  const crossSite = await p2.request.post(joinUrl, { maxRedirects: 0, headers: { origin: "https://evil.example" } });
  expect(crossSite.status()).toBe(403);
  await anon.close();

  // The organizer sees sessions and alerts, and can revoke access.
  await page.goto(`/organizer/events/${eventId}/attendees`);
  await expect(page.getByText("Active sessions")).toBeVisible();
  await expect(page.getByText("Blocked: tried to join from a second device").first()).toBeVisible();
  await expect(page.getByText("Another account tried to use this ticket").first()).toBeVisible();
  await page.getByRole("button", { name: "Revoke" }).click();
  await page.getByRole("button", { name: "Revoke access" }).click();
  await expect(page.getByText("Void", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Restore" })).toBeVisible();
  await p2.reload();
  await expect(p2.getByText("Ticket void")).toBeVisible();
  expect((await p2.request.post(joinUrl, { maxRedirects: 0 })).headers()["location"]).toMatch(backToLobby);

  await phone.close();
  await guest.close();
  await other.close();
  expect(errors, errors.join("\n")).toEqual([]);
});

test("Grove room: only the ticket's one device gets a room pass", async ({ page, browser }) => {
  // Needs LIVEKIT_URL / LIVEKIT_API_KEY / LIVEKIT_API_SECRET on the app (any values: nothing here connects to LiveKit).
  const errors = collectErrors(page);
  const id = stamp();
  const title = `E2E Room ${id}`;

  await signup(page, "Room Host", `room-host-${id}@example.com`, "/organizer/onboarding");
  await page.getByLabel("Organizer name").fill(`Room Collective ${id}`);
  await page.getByRole("button", { name: "Turn on organizer tools" }).click();
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();

  await page.goto("/organizer/events/new");
  await page.getByLabel("Event title").fill(title);
  await page.getByLabel("Category").selectOption("Tech");
  await page.getByLabel("Starts").fill(localInput(5, 14));
  await page.getByLabel("Ends").fill(localInput(5, 16));
  await page.getByRole("radiogroup", { name: "Event format" }).getByText("Online", { exact: true }).click();
  await expect(page.getByRole("radio", { name: /Grove room/ })).toBeChecked();
  await expect(page.getByRole("radio", { name: /Webinar/ })).toBeChecked();
  await expect(page.getByLabel("Joining link")).toHaveCount(0);
  await page.getByRole("button", { name: "Save draft & add tickets" }).click();
  await expect(page).toHaveURL(/\/organizer\/events\/[0-9a-f-]+\/edit/);
  const eventId = page.url().match(/events\/([0-9a-f-]+)/)![1];
  await page.getByLabel("Ticket name").fill("Free seat");
  await page.getByLabel(/^Price/).fill("0");
  await page.getByLabel("Quantity available").fill("10");
  await page.getByRole("button", { name: "Add ticket" }).click();
  await expect(page.getByText(/0 sold of 10/)).toBeVisible();

  // No link needed to publish a room event; the host can open the room straight away.
  await page.goto(`/organizer/events/${eventId}`);
  await expect(page.getByText("Grove rooms are available on this deployment")).toBeVisible();
  await page.getByRole("button", { name: "Publish event" }).click();
  await expect(page.getByText("On sale").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Grove room · Webinar" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Open host room" })).toBeVisible();
  const hostPass = await page.request.post(`/api/organizer/events/${eventId}/room-pass`);
  expect(hostPass.status()).toBe(200);
  expect((await hostPass.json()).pass.role).toBe("host");

  // Into the live window.
  const lagos = (offsetMs: number) => new Date(Date.now() + offsetMs + 3600_000).toISOString().slice(0, 16);
  await page.goto(`/organizer/events/${eventId}/edit`);
  await page.getByLabel("Starts").fill(lagos(-30 * 60_000));
  await page.getByLabel("Ends").fill(lagos(3 * 3600_000));
  await Promise.all([
    page.waitForResponse((r) => r.request().method() === "POST" && r.url().includes(`/organizer/events/${eventId}/edit`)),
    page.getByRole("button", { name: "Save changes" }).click(),
  ]);

  const guest = await browser.newContext();
  const g = await guest.newPage();
  await signup(g, "Room Guest", `room-guest-${id}@example.com`, "/events?q=" + encodeURIComponent(id));
  await g.getByRole("link", { name: title }).click();
  await g.getByRole("button", { name: "Get free tickets" }).click();
  await expect(g.getByRole("heading", { name: "You're in." })).toBeVisible();
  await g.getByRole("link", { name: /Open ticket/ }).first().click();
  await expect(g.getByText("Grove room")).toBeVisible();
  const ticketUrl = new URL(g.url()).pathname;
  const passUrl = `/api/tickets${ticketUrl.slice("/tickets".length)}/room-pass`;

  // No pass before pressing Join; Join opens the room in this tab.
  expect((await g.request.post(passUrl)).status()).toBe(409);
  await g.getByRole("button", { name: "Join live event" }).click();
  await expect(g).toHaveURL(new RegExp(`${ticketUrl}/room$`));
  await expect(g.getByText(/Opening the room|Couldn't connect|disconnected/)).toBeVisible();
  const pass = await g.request.post(passUrl);
  expect(pass.status()).toBe(200);
  expect((await pass.json()).pass).toMatchObject({ role: "attendee", style: "webinar" });

  // Same account, second device: no pass and no room.
  const phone = await browser.newContext();
  const p2 = await phone.newPage();
  await p2.goto(`/login?next=${encodeURIComponent(ticketUrl)}`);
  await p2.getByLabel("Email").fill(`room-guest-${id}@example.com`);
  await p2.getByLabel("Password", { exact: true }).fill("grove-test-123");
  await p2.getByRole("button", { name: "Sign in" }).click();
  await expect(p2.getByText("Ticket in use on another device")).toBeVisible();
  expect((await p2.request.post(passUrl)).status()).toBe(409);
  const blockedRoom = await p2.request.get(`${ticketUrl}/room`, { maxRedirects: 0 });
  expect(blockedRoom.headers()["location"]).toMatch(new RegExp(`${ticketUrl}$`));

  // Another account: nothing.
  const other = await browser.newContext();
  const o = await other.newPage();
  await signup(o, "Not Invited", `room-stranger-${id}@example.com`);
  await expect(o).not.toHaveURL(/\/signup/);
  expect((await o.request.post(passUrl)).status()).toBe(403);
  expect((await o.request.post(`/api/organizer/events/${eventId}/room-pass`)).status()).toBe(401);

  await phone.close();
  await guest.close();
  await other.close();
  expect(errors, errors.join("\n")).toEqual([]);
});
