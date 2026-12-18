import { randomBytes } from "node:crypto";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { SIGNUP_FORM_MIN_FILL_MS } from "../src/lib/auth/signup-guard-fields";

// A local run may go through a self-signed https proxy (WebKit keeps the production
// server's Secure session cookie only over https).
test.use({ ignoreHTTPSErrors: true });

// The saved content's filter is in the address (?type=), so Back from a saved page comes back
// to it (owner's item 24). Next 15.5 restores the page Back leads to from its own cache,
// rendered for the address the page was first opened at, before a chip rewrote it: the
// page showed "All" under ?type=SAINT until the filter was read from the address itself.
// Run in Chromium and in Safari's engine (E2E_WEBKIT=1 … --project=webkit).
//
// It signs up its own reader, as e2e/accounts.spec.ts does, from its own client address
// so the sign-up limit counts it apart. The password is generated here and written nowhere.

const newPassword = () => `Vf${randomBytes(12).toString("base64url")}a1!`;
const newEmail = () => `vf-e2e-${randomBytes(5).toString("hex")}@example.test`;
const clientAddress = () =>
  `198.51.100.${(randomBytes(1)[0]! % 250) + 1}, 203.0.113.${(randomBytes(1)[0]! % 250) + 1}`;

async function signUp(browser: Browser, baseURL: string | undefined): Promise<Page> {
  const context = await browser.newContext({
    baseURL,
    extraHTTPHeaders: { "x-forwarded-for": clientAddress() },
    ignoreHTTPSErrors: true,
  });
  const page = await context.newPage();
  const password = newPassword();
  await page.goto("/register");
  const openedAt = Date.now();
  await page.fill("#firstName", "Testa");
  await page.fill("#lastName", "Verifier");
  await page.fill("#email", newEmail());
  await page.fill("#password", password);
  await page.fill("#passwordConfirm", password);
  // An adult's month and year of birth (the age question, Agreement section 4).
  await page.selectOption("#birthMonth", "3");
  await page.fill("#birthYear", "1987");
  await page.check("#register-agreement-accept");
  // The server turns away a form sent back quicker than a person could fill it in.
  await page.waitForTimeout(Math.max(0, SIGNUP_FORM_MIN_FILL_MS + 250 - (Date.now() - openedAt)));
  // A new account lands on the verification step ("We have sent a verification email …");
  // "Not now" goes on to the profile.
  await Promise.all([
    page.waitForURL(/\/verify-email\?next=%2Fprofile$/),
    page.locator("form[action='/api/auth/register'] button[type=submit]").click(),
  ]);
  await Promise.all([
    page.waitForURL("**/profile"),
    page.getByRole("link", { name: "Not now" }).click(),
  ]);
  return page;
}

/** The first item a list shows: the address of its page. */
async function firstOf(page: Page, list: string): Promise<string> {
  await page.goto(list);
  const link = page.locator(`main a.vf-entry-link[href^="${list}/"]`).first();
  return (await link.getAttribute("href"))!;
}

/** A favorite's card on the favorites page, by the page it opens. */
const card = (page: Page, path: string) => page.locator(`main a.vf-entry-link[href="${path}"]`);

async function favorite(page: Page, path: string) {
  await page.goto(path);
  const button = page.getByRole("button", { name: /^Saved?$/ }).first();
  await Promise.all([
    page.waitForResponse(
      (response) =>
        response.url().includes("/api/saved/") && response.request().method() === "POST",
    ),
    button.click(),
  ]);
  await expect(button).toHaveAttribute("aria-pressed", "true");
}

test("Back from a favorite comes back to the filter chosen on the page", async ({
  browser,
  baseURL,
}) => {
  // A sign-up, two favorites and seven page loads: a cold development server compiles each.
  test.setTimeout(90_000);
  const page = await signUp(browser, baseURL);
  const prayer = await firstOf(page, "/prayers");
  const saint = await firstOf(page, "/saints");
  await favorite(page, prayer);
  await favorite(page, saint);

  // Opened with a filter in the address.
  await page.goto("/profile/favorites?type=PRAYER");
  const chips = page.getByRole("group", { name: "Filter saved content by type" });
  await expect(chips.getByRole("button", { name: /^Prayers/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(card(page, prayer)).toBeVisible();
  await expect(card(page, saint)).toHaveCount(0);

  // Changed on the page: the address follows, in place.
  await chips.getByRole("button", { name: /^Saints/ }).click();
  await expect(page).toHaveURL(/\/profile\/favorites\?type=SAINT$/);
  await expect(card(page, prayer)).toHaveCount(0);

  // A favorite opened, then Back.
  await card(page, saint).click();
  await page.waitForURL((url) => url.pathname === saint);
  await page.goBack();

  await expect(page).toHaveURL(/\/profile\/favorites\?type=SAINT$/);
  await expect(chips.getByRole("button", { name: /^Saints/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(card(page, saint)).toBeVisible();
  await expect(card(page, prayer)).toHaveCount(0);

  // Forward and Back again, and a reload, keep it too.
  await page.goForward();
  await page.waitForURL((url) => url.pathname === saint);
  await page.goBack();
  await expect(chips.getByRole("button", { name: /^Saints/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.reload();
  await expect(chips.getByRole("button", { name: /^Saints/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(card(page, prayer)).toHaveCount(0);

  // Removed on its own page. Back brings the favorites, and Forward that page, as each was
  // last read, when it was still one: both say what was pressed since.
  await card(page, saint).click();
  await page.waitForURL((url) => url.pathname === saint);
  const button = page.getByRole("button", { name: /^Saved?$/ }).first();
  await button.click();
  await page.getByRole("dialog").getByRole("button", { name: "Remove" }).click();
  await expect(button).toHaveAttribute("aria-pressed", "false");
  await page.goBack();
  await expect(page).toHaveURL(/\/profile\/favorites\?type=SAINT$/);
  await expect(card(page, saint)).toHaveCount(0);
  await page.goForward();
  await page.waitForURL((url) => url.pathname === saint);
  await expect(button).toHaveAttribute("aria-pressed", "false");
  await page.context().close();
});
