import { randomBytes } from "node:crypto";

import { expect, test, type Browser, type Page } from "@playwright/test";

import { SIGNUP_FORM_MIN_FILL_MS } from "../src/lib/auth/signup-guard-fields";

// The age question on the sign-up form (owner, 2026-12-04; Agreement section 4), in a real
// browser under the server's real Content-Security-Policy: the month and year of birth, the
// parent's or guardian's box that appears (and is said) for 13 to 17, and the plain refusal
// under 13, which sends nothing. And the apps' answer from GET /api/v1/agreement, which leaves
// out the key point about gifts. Passwords are made here and written nowhere.

test.use({ ignoreHTTPSErrors: true });

const newPassword = () => `Vf${randomBytes(12).toString("base64url")}a1!`;
const newEmail = () => `vf-e2e-age-${randomBytes(5).toString("hex")}@example.test`;
const clientAddress = () =>
  `198.51.100.${(randomBytes(1)[0]! % 250) + 1}, 203.0.113.${(randomBytes(1)[0]! % 250) + 1}`;

function freshContext(browser: Browser, baseURL: string | undefined) {
  return browser.newContext({
    baseURL,
    extraHTTPHeaders: { "x-forwarded-for": clientAddress() },
    ignoreHTTPSErrors: true,
  });
}

/** A month and year of birth that make someone exactly `years` old today, in UTC. */
function bornYearsAgo(years: number) {
  const now = new Date();
  const year = now.getUTCFullYear();
  return now.getUTCMonth() + 1 > 1
    ? { month: "1", year: String(year - years) }
    : { month: "12", year: String(year - years - 1) };
}

async function fillAccount(page: Page, born: { month: string; year: string }) {
  const password = newPassword();
  await page.fill("#firstName", "Emma");
  await page.fill("#lastName", "Dawson");
  await page.fill("#email", newEmail());
  await page.fill("#password", password);
  await page.fill("#passwordConfirm", password);
  await page.getByRole("combobox", { name: "Month" }).selectOption(born.month);
  await page.getByRole("textbox", { name: "Year" }).fill(born.year);
  await page.check("#register-agreement-accept");
  await page.check("#register-agreement-faith");
}

const submit = (page: Page) =>
  page.locator("form[action='/api/auth/register'] button[type=submit]");

test("the month and year are one named group with its note, and nothing hints at an age", async ({
  page,
}) => {
  await page.goto("/register");
  const group = page.getByRole("group", { name: "Month and year of birth" });
  await expect(group).toBeVisible();
  const month = group.getByRole("combobox", { name: "Month" });
  const year = group.getByRole("textbox", { name: "Year" });
  await expect(month).toHaveAccessibleDescription(
    "Used only to confirm your age. It is not saved.",
  );
  await expect(month).toHaveValue("");
  await expect(month.locator("option")).toHaveCount(13);
  await expect(year).toHaveAttribute("inputmode", "numeric");
  await expect(year).toHaveAttribute("autocomplete", "bday-year");
  expect(await group.textContent()).not.toMatch(/1[38]/);
  await expect(page.getByRole("checkbox", { name: /parent or guardian/ })).toHaveCount(0);
});

test("an adult answers and goes on, with no parent's box to tick", async ({ browser, baseURL }) => {
  const context = await freshContext(browser, baseURL);
  const page = await context.newPage();
  await page.goto("/register");
  const openedAt = Date.now();
  await fillAccount(page, bornYearsAgo(30));
  await expect(page.getByRole("checkbox", { name: /parent or guardian/ })).toHaveCount(0);
  await page.waitForTimeout(Math.max(0, SIGNUP_FORM_MIN_FILL_MS + 250 - (Date.now() - openedAt)));
  await Promise.all([page.waitForURL(/\/verify-email\?next=%2Fprofile$/), submit(page).click()]);
  await context.close();
});

test("13 to 17: the parent's box appears, is said, and must be ticked", async ({
  browser,
  baseURL,
}) => {
  const context = await freshContext(browser, baseURL);
  const page = await context.newPage();
  await page.goto("/register");
  const openedAt = Date.now();
  await fillAccount(page, bornYearsAgo(15));
  // The words are put into a status region that was on the page from the start, so a
  // screen reader says them as the box appears.
  await expect(page.getByRole("status").filter({ hasText: "parent or guardian" })).toHaveText(
    "Because you are under 18, a parent or guardian must agree too. Check the box below.",
  );
  const box = page.getByRole("checkbox", {
    name: "My parent or guardian has reviewed the Via Fidei Agreement and agrees to it with me.",
  });
  await expect(box).toBeVisible();
  await expect(box).not.toBeChecked();
  await page.waitForTimeout(Math.max(0, SIGNUP_FORM_MIN_FILL_MS + 250 - (Date.now() - openedAt)));

  // A press without it stays here, says why, and goes to the box.
  await submit(page).click();
  await expect(page).toHaveURL(/\/register$/);
  await expect(page.locator("#parentConsent-error")).toHaveText(
    "Check the box to confirm that your parent or guardian agrees.",
  );
  await expect(page.locator("#parentConsent-error")).toHaveAttribute("role", "alert");
  await expect(box).toBeFocused();
  await expect(box).toHaveAttribute("aria-invalid", "true");

  await box.check();
  await Promise.all([page.waitForURL(/\/verify-email\?next=%2Fprofile$/), submit(page).click()]);
  await context.close();
});

test("under 13 is turned away in plain words, and nothing is sent", async ({
  browser,
  baseURL,
}) => {
  const context = await freshContext(browser, baseURL);
  const page = await context.newPage();
  const posted: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST") posted.push(request.url());
  });
  await page.goto("/register");
  const openedAt = Date.now();
  await fillAccount(page, bornYearsAgo(11));
  await expect(page.getByRole("checkbox", { name: /parent or guardian/ })).toHaveCount(0);
  await page.waitForTimeout(Math.max(0, SIGNUP_FORM_MIN_FILL_MS + 250 - (Date.now() - openedAt)));
  await submit(page).click();
  await expect(page.locator("#birthDate-error")).toHaveText(
    "Via Fidei accounts are for people 13 and older. You can still use Via Fidei without an account.",
  );
  await expect(page.getByRole("combobox", { name: "Month" })).toBeFocused();
  await expect(page).toHaveURL(/\/register$/);
  // Give a stray post every chance to show itself: there is none.
  await page.waitForTimeout(500);
  expect(posted.filter((url) => url.includes("/api/auth/register"))).toEqual([]);
  await context.close();
});

test("the apps' Agreement screen leaves out the gifts point; the website's keeps it", async ({
  request,
}) => {
  const web = await request.get("/api/v1/agreement?body=none");
  const app = await request.get("/api/v1/agreement?body=none", {
    headers: { "x-client": "viafidei-android/1" },
  });
  expect(web.status()).toBe(200);
  expect(app.status()).toBe(200);
  for (const response of [web, app]) {
    expect(response.headers()["vary"]).toContain("X-Client");
  }
  const webBody = await web.json();
  const appBody = await app.json();
  expect(webBody.screen.keyPoints).toHaveLength(5);
  expect(appBody.screen.keyPoints).toHaveLength(4);
  expect(JSON.stringify(appBody.screen.keyPoints)).not.toMatch(/gift/i);
  expect(webBody.sections[2]).not.toHaveProperty("websiteOnly");
  expect(appBody.sections.map((part: { websiteOnly: boolean }) => part.websiteOnly)).toEqual([
    false,
    false,
    true,
  ]);
  expect(appBody.sections[2].websiteOnlyNote).toBe("Applies only to gifts made on the website");
  expect(appBody.sha256).toBe(webBody.sha256);
});
