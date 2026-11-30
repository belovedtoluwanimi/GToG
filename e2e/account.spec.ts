/**
 * Account settings: two-step sign-in with an authenticator app, and a profile picture.
 *   npm run dev   (in another terminal)
 *   npx playwright test account
 */
import { expect, test, type Page } from "@playwright/test";
import { currentStep, totpAt } from "../src/lib/auth/totp";

const stamp = () => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const PASSWORD = "grove-test-123";

async function signup(page: Page, name: string, email: string) {
  await page.goto("/signup?next=/account");
  await page.getByLabel("Full name").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/account/);
}

async function signIn(page: Page, email: string) {
  await page.goto("/login?next=/account");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
}

test("two-step sign-in: set up, sign in with an app code, then a backup code, then turn off", async ({ page, browser }) => {
  const email = `twostep-${stamp()}@example.com`;
  await signup(page, "Two Step", email);

  // A second device signed in before two-step is turned on gets signed out by it.
  const other = await (await browser.newContext()).newPage();
  await signIn(other, email);
  await expect(other).toHaveURL(/\/account/);

  await page.getByRole("button", { name: "Set up two-step sign-in" }).click();
  await expect(page.getByAltText(/QR code/)).toBeVisible();
  const secret = (await page.locator("code").first().innerText()).replace(/\s/g, "");
  expect(secret).toMatch(/^[A-Z2-7]{32}$/);

  await page.getByLabel(/Enter the 6-digit code/).fill("000000");
  await page.getByRole("button", { name: "Turn on" }).click();
  await expect(page.getByText(/didn't match/).first()).toBeVisible();

  await page.getByLabel(/Enter the 6-digit code/).fill(totpAt(secret, currentStep()));
  await page.getByRole("button", { name: "Turn on" }).click();
  await expect(page.getByText("Save these backup codes now.")).toBeVisible();
  const codes = await page.locator("ul.font-mono li").allInnerTexts();
  expect(codes).toHaveLength(10);
  await page.getByRole("button", { name: "I've saved them" }).click();
  await expect(page.getByText(/On since/)).toBeVisible();
  await expect(page.getByText("10 backup codes left.")).toBeVisible();

  await other.goto("/account");
  await expect(other).toHaveURL(/\/login/);

  // Sign in again: the password alone isn't enough.
  await page.context().clearCookies();
  await signIn(page, email);
  await expect(page).toHaveURL(/\/login\/verify/);
  await page.goto("/account");
  await expect(page).toHaveURL(/\/login\?/); // not signed in yet
  await page.goBack();
  await page.getByLabel("Sign-in code").fill("123456");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText(/That code isn't right/).first()).toBeVisible();
  // The step used during setup is spent; wait for a fresh one if needed.
  const step = currentStep();
  await page.getByLabel("Sign-in code").fill(totpAt(secret, step + 1));
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page).toHaveURL(/\/account/);

  // Lost phone: a backup code works once.
  await page.context().clearCookies();
  await signIn(page, email);
  await page.getByLabel("Sign-in code").fill(codes[0]);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page).toHaveURL(/\/account/);
  await expect(page.getByText("9 backup codes left.")).toBeVisible();

  await page.context().clearCookies();
  await signIn(page, email);
  await page.getByLabel("Sign-in code").fill(codes[0]);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText(/That code isn't right/).first()).toBeVisible();
  await page.getByLabel("Sign-in code").fill(codes[1]);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page).toHaveURL(/\/account/);

  await page.getByRole("button", { name: "Turn off" }).click();
  await page.getByLabel(/to turn this off/).fill(codes[2]);
  await page.getByRole("button", { name: "Turn off two-step sign-in" }).click();
  await expect(page.getByRole("button", { name: "Set up two-step sign-in" })).toBeVisible();

  await page.context().clearCookies();
  await signIn(page, email);
  await expect(page).toHaveURL(/\/account/);
});

test("profile picture: upload, shown in the header, remove", async ({ page }) => {
  await signup(page, "Picture Person", `avatar-${stamp()}@example.com`);
  // A 2x1 PNG made in the browser, so the crop path runs too.
  const png = await page.evaluate(async () => {
    const c = Object.assign(document.createElement("canvas"), { width: 800, height: 400 });
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#2f7d5b";
    ctx.fillRect(0, 0, 800, 400);
    const blob: Blob = await new Promise((r) => c.toBlob((b) => r(b!), "image/png"));
    return Array.from(new Uint8Array(await blob.arrayBuffer()));
  });
  await page.locator('input[type="file"]').setInputFiles({ name: "me.png", mimeType: "image/png", buffer: Buffer.from(png) });
  await expect(page.getByText("Profile picture updated.")).toBeVisible();
  const avatar = page.locator('main img[src^="/api/images/"]');
  await expect(avatar).toBeVisible();
  const src = await avatar.getAttribute("src");
  const res = await page.request.get(src!);
  expect(res.headers()["content-type"]).toBe("image/jpeg");

  await page.reload();
  await expect(page.locator(`header img[src="${src}"]`).first()).toBeAttached();

  await page.getByRole("button", { name: "Remove" }).click();
  await expect(page.locator('main img[src^="/api/images/"]')).toHaveCount(0);
  await expect(page.locator('header img[src^="/api/images/"]')).toHaveCount(0);
});

test("automatic sign-out: a page left open signs itself out after the chosen time", async ({ page }) => {
  await page.clock.install();
  await signup(page, "Idle Person", `idle-${stamp()}@example.com`);
  await page.getByLabel("Sign me out after I've been inactive for").selectOption("15");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Automatic sign-out saved.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Sign me out after I've been inactive for")).toHaveValue("15");

  // 10 idle minutes: still signed in.
  await page.clock.fastForward("10:00");
  await expect(page).toHaveURL(/\/account/);
  // Activity restarts the clock.
  await page.mouse.click(5, 300);
  await page.clock.fastForward("10:00");
  await expect(page).toHaveURL(/\/account/);
  // 16 minutes without touching it: signed out.
  await page.clock.fastForward("16:00");
  await expect(page).toHaveURL(/\/login\?reason=idle/);
  await expect(page.getByText("You were signed out after being inactive.")).toBeVisible();
  await page.goto("/account");
  await expect(page).toHaveURL(/\/login/);
});
