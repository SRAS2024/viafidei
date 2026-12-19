import { randomBytes } from "node:crypto";
import {
  expect,
  test,
  type APIRequestContext,
  type Browser,
  type BrowserContext,
  type Page,
} from "@playwright/test";

import { SIGNUP_FORM_MIN_FILL_MS } from "../src/lib/auth/signup-guard-fields";
import { SUPPORTED_LOCALES } from "../src/lib/i18n/locales";
import { choicesNotShownWhole } from "./menus";

// Settings → Account in a real browser, as a screen reader meets it: change password
// (this browser stays signed in, the password really changes), log out of every device (a
// dialog that opens on Cancel, then the log-in page saying so, and every other browser and
// the app really are out) and delete account (a dialog that opens on Cancel, then the public
// account-deletion page saying it is done).
// Each test, or the log-out tests together, signs up its own reader from its own client
// address; passwords are made here and written nowhere.

const newPassword = () => `Vf${randomBytes(12).toString("base64url")}a1!`;
const newEmail = () => `vf-e2e-acct-${randomBytes(5).toString("hex")}@example.test`;
const clientAddress = () =>
  `198.51.100.${(randomBytes(1)[0]! % 250) + 1}, 203.0.113.${(randomBytes(1)[0]! % 250) + 1}`;

async function freshContext(browser: Browser, baseURL: string | undefined) {
  return browser.newContext({
    baseURL,
    extraHTTPHeaders: { "x-forwarded-for": clientAddress() },
    // A local run may go through a self-signed https proxy: WebKit keeps the production
    // server's Secure session cookie only over https.
    ignoreHTTPSErrors: true,
  });
}

test.use({ ignoreHTTPSErrors: true });

async function signUp(context: BrowserContext) {
  const email = newEmail();
  const password = newPassword();
  const page = await context.newPage();
  await page.goto("/register");
  const openedAt = Date.now();
  await page.fill("#firstName", "Emma");
  await page.fill("#lastName", "Dawson");
  await page.fill("#email", email);
  await page.fill("#password", password);
  await page.fill("#passwordConfirm", password);
  // An adult's month and year of birth (the age question, Agreement section 4).
  await page.selectOption("#birthMonth", "3");
  await page.fill("#birthYear", "1987");
  await page.check("#register-agreement-accept");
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
  return { email, password, page };
}

async function logIn(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.fill("#email", email);
  await page.fill("#password", password);
  await page.locator("form[action='/api/auth/login'] button[type=submit]").click();
}

test("change password: the form is labelled, says the outcome, and the new password works", async ({
  browser,
  baseURL,
}) => {
  const context = await freshContext(browser, baseURL);
  const { email, password, page } = await signUp(context);
  await page.goto("/profile/settings");

  const account = page.getByRole("region", { name: "Account" });
  await expect(account.getByRole("form", { name: "Change password" })).toMatchAriaSnapshot(`
    - form "Change password":
      - heading "Change password" [level=3]
      - text: Current password
      - textbox "Current password"
      - text: New password
      - textbox "New password"
      - paragraph: /Use at least 8 characters/
      - text: Re-type new password
      - textbox "Re-type new password"
      - button "Change password"
  `);

  // A wrong current password is said at once, and focus goes back to that field.
  const next = newPassword();
  await account.getByLabel("Current password").fill("Wrong-password-1!");
  await account.getByLabel("New password", { exact: true }).fill(next);
  await account.getByLabel("Re-type new password").fill(next);
  await account.getByRole("button", { name: "Change password" }).click();
  const changeForm = account.getByRole("form", { name: "Change password" });
  await expect(changeForm.getByRole("alert")).toHaveText(/current password is not right/);
  await expect(account.getByLabel("Current password")).toBeFocused();

  await account.getByLabel("Current password").fill(password);
  await account.getByRole("button", { name: "Change password" }).click();
  await expect(changeForm.getByRole("status")).toHaveText(/Your password was changed/);

  // Still signed in here.
  await page.goto("/profile/settings");
  await expect(page).toHaveURL(/\/profile\/settings/);

  // Elsewhere, the old password no longer works and the new one does.
  const other = await freshContext(browser, baseURL);
  const otherPage = await other.newPage();
  await logIn(otherPage, email, password);
  await expect(otherPage).toHaveURL(/\/login\?error=invalid/);
  await logIn(otherPage, email, next);
  await expect(otherPage).toHaveURL(/\/profile/);
  await other.close();
  await context.close();
});

/** The app's login of that member, and whether the server still takes it. */
async function logInApp(request: APIRequestContext, member: { email: string; password: string }) {
  const answer = await request.post("/api/v1/auth/login", {
    headers: { "x-forwarded-for": clientAddress() },
    data: { ...member, device: { name: "Emma's iPhone", platform: "ios" } },
  });
  expect(answer.status()).toBe(200);
  const { tokens } = (await answer.json()) as { tokens: { accessToken: string } };
  const headers = { authorization: `Bearer ${tokens.accessToken}` };
  return async () => (await request.get("/api/v1/me", { headers })).status();
}

const logOutControl = (page: Page) =>
  page
    .getByRole("region", { name: "Account" })
    .getByRole("button", { name: "Log out of every device" });

const DONE =
  "You were logged out of every device. Log in again wherever you want to use your account.";

test.describe("log out of every device", () => {
  // One member for all three, made once: the site takes only so many new accounts a day
  // (registerSiteDaily), and a run of the browser tests already makes most of them.
  test.describe.configure({ mode: "serial" });
  let member: { email: string; password: string };
  test.beforeAll(async ({ browser, baseURL }) => {
    const context = await freshContext(browser, baseURL);
    const { email, password } = await signUp(context);
    member = { email, password };
    await context.close();
  });

  /** The member's Settings, in a browser they have just logged in on. */
  async function settingsOf(context: BrowserContext) {
    const page = await context.newPage();
    await logIn(page, member.email, member.password);
    await expect(page).toHaveURL(/\/profile/);
    await page.goto("/profile/settings");
    return page;
  }

  test("asks first, then every browser and the app are out", async ({
    browser,
    browserName,
    baseURL,
    request,
  }) => {
    const here = await freshContext(browser, baseURL);
    const page = await settingsOf(here);
    const library = await freshContext(browser, baseURL);
    const libraryPage = await settingsOf(library);
    const appAnswer = await logInApp(request, member);
    expect(await appAnswer()).toBe(200);

    await expect(page.getByRole("region", { name: "Account" })).toMatchAriaSnapshot(`
      - region "Account":
        - form "Change password"
        - separator
        - heading "Log out of every device" [level=3]
        - paragraph: /This ends every login to your account at once.*iPhone, iPad and Android/
        - alert
        - status
        - button "Log out of every device"
        - separator
        - form "Delete account"
    `);

    // By keyboard alone, as a screen-reader user presses it.
    const control = logOutControl(page);
    await control.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog", { name: "Log out of every device?" });
    await expect(dialog).toMatchAriaSnapshot(`
      - dialog "Log out of every device?":
        - heading "Log out of every device?" [level=2]
        - paragraph: You will be logged out in this browser too. To log in again, you will need your email address and password.
        - button "Cancel"
        - button "Log out of every device"
    `);
    await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
    // Escape leaves everything as it was, with the focus on the control again.
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(control).toBeFocused();
    expect(await appAnswer()).toBe(200);

    await page.keyboard.press("Enter");
    await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
    // Safari's Tab stops at buttons only with Option held.
    await page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");
    await expect(dialog.getByRole("button", { name: "Log out of every device" })).toBeFocused();
    await page.keyboard.press("Enter");
    await page.waitForURL("**/login?notice=logged_out_everywhere");
    // The notice takes the focus, so a screen reader says it; the form follows.
    await expect(page.getByText(DONE)).toBeFocused();
    await expect(page.getByLabel("Email")).toBeVisible();

    // This browser, the other browser and the app are out.
    for (const open of [page, libraryPage]) {
      await open.goto("/profile/settings");
      await expect(open).toHaveURL(/\/login/);
    }
    expect(await appAnswer()).toBe(401);

    // The account is as it was: the same password logs in again.
    await logIn(page, member.email, member.password);
    await expect(page).toHaveURL(/\/profile/);
    await library.close();
    await here.close();
  });

  test("no answer is said, and trying again finishes it", async ({
    browser,
    baseURL,
    playwright,
  }) => {
    const context = await freshContext(browser, baseURL);
    const page = await settingsOf(context);
    const ask = async () => {
      await logOutControl(page).click();
      await page
        .getByRole("dialog")
        .getByRole("button", { name: "Log out of every device" })
        .click();
    };
    const lost = () =>
      page.waitForEvent("requestfailed", (request) =>
        request.url().endsWith("/api/account/logout-all"),
      );
    const trouble = page.getByRole("region", { name: "Account" }).getByText(/No answer came back/);

    // The connection is down: nothing reached the server, and the member is still logged in.
    await page.route("**/api/account/logout-all", (route) => route.abort("internetdisconnected"));
    await Promise.all([lost(), ask()]);
    await expect(trouble).toHaveAttribute("role", "alert");
    await expect(trouble).toHaveText(
      "No answer came back, so your devices may still be logged in. Check your connection, then try again.",
    );
    await expect(page).toHaveURL(/\/profile\/settings/);

    // Then the request arrives and only its answer is lost: everyone is out, and this page
    // cannot know. Sent from outside the browser, so its cookie stays as it would then.
    await page.unroute("**/api/account/logout-all");
    await page.route("**/api/account/logout-all", async (route) => {
      const cookie = (await context.cookies()).map((c) => `${c.name}=${c.value}`).join("; ");
      const outside = await playwright.request.newContext({ baseURL, ignoreHTTPSErrors: true });
      const answer = await outside.post("/api/account/logout-all", {
        headers: {
          cookie,
          origin: new URL(page.url()).origin,
          "content-type": "application/json",
          "x-forwarded-for": clientAddress(),
        },
        data: route.request().postData() ?? "",
      });
      expect(answer.status()).toBe(200);
      await outside.dispose();
      await route.abort("connectionreset");
    });
    await Promise.all([lost(), ask()]);
    await expect(trouble).toHaveAttribute("role", "alert");

    // Trying again finds this browser logged out already, which means the last try worked.
    await page.unroute("**/api/account/logout-all");
    await ask();
    await page.waitForURL("**/login?notice=logged_out_everywhere");
    await expect(page.getByText(DONE)).toBeFocused();
    await context.close();
  });

  test("a page whose login had ended sends back to the log-in page", async ({
    browser,
    baseURL,
  }) => {
    const context = await freshContext(browser, baseURL);
    const page = await settingsOf(context);
    // Logged out in another tab meanwhile.
    await context.clearCookies({ name: "vf_session" });
    await logOutControl(page).click();
    await page.getByRole("dialog").getByRole("button", { name: "Log out of every device" }).click();
    await page.waitForURL("**/login?notice=login_ended&next=/profile/settings");
    await expect(page.getByText(/this did not log out your other devices/)).toBeFocused();
    // Logging in leads back to Settings, where the control is.
    await page.fill("#email", member.email);
    await page.fill("#password", member.password);
    await page.locator("form[action='/api/auth/login'] button[type=submit]").click();
    await expect(page).toHaveURL(/\/profile\/settings$/);
    await expect(logOutControl(page)).toBeVisible();
    await context.close();
  });
});

test("delete account: a dialog that opens on Cancel, then the account is gone", async ({
  browser,
  baseURL,
}) => {
  const context = await freshContext(browser, baseURL);
  const { email, password, page } = await signUp(context);
  await page.goto("/profile/settings");

  const form = page.getByRole("form", { name: "Delete account" });
  await expect(form).toMatchAriaSnapshot(`
    - form "Delete account":
      - heading "Delete account" [level=3]
      - paragraph: /erases your journal, goals, milestones, prayer streak, saved content, saved readings, settings and support conversations/
      - text: Type your password to confirm
      - textbox "Type your password to confirm"
      - button "Delete my account"
  `);

  await form.getByLabel("Type your password to confirm").fill(password);
  await form.getByRole("button", { name: "Delete my account" }).click();
  const dialog = page.getByRole("alertdialog").or(page.getByRole("dialog"));
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("heading", { name: "Delete your account?" })).toBeVisible();
  // A destructive dialog opens on Cancel.
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();

  await dialog.getByRole("button", { name: "Delete account" }).click();
  await page.waitForURL("**/account-deletion?deleted=1");
  // Focus is on the sentence, so a screen reader says it, and nothing on the page reads as
  // if there were still something to do.
  await expect(page.getByText(/Your account has been deleted/)).toBeFocused();
  await expect(page).toHaveTitle(/^Account deleted/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Account deleted");
  await expect(page.getByRole("heading", { name: "How to delete it" })).toHaveCount(0);

  // Signed out, and the account cannot be signed in to again.
  await page.goto("/profile/settings");
  await expect(page).toHaveURL(/\/login/);
  await logIn(page, email, password);
  await expect(page).toHaveURL(/\/login\?error=invalid/);
  await context.close();
});

// "Römisch (lateinisch)" needed 305 px of a 152 px menu at 200% text on a small phone, and
// nothing told the reader that the rest was cut off.
test("the menus of Settings show each choice whole, in larger text and in every language", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(120_000); // twelve languages, at five sizes
  const context = await freshContext(browser, baseURL);
  const { page } = await signUp(context);
  for (const locale of SUPPORTED_LOCALES) {
    await context.addCookies([{ name: "vf_locale", value: locale, url: baseURL! }]);
    await page.goto("/profile/settings");
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    for (const [width, text] of [
      [390, 100],
      [320, 100],
      [320, 150],
      [390, 200],
      [320, 200],
    ] as const) {
      await page.setViewportSize({ width, height: 800 });
      const beyond = await page.evaluate((size) => {
        document.documentElement.style.fontSize = `${size}%`;
        return document.documentElement.scrollWidth - document.documentElement.clientWidth;
      }, text);
      const where = `${locale}, ${width} px, ${text}% text`;
      expect(beyond, where).toBe(0);
      for (const menu of ["#rite", "#locale"]) {
        expect(await choicesNotShownWhole(page.locator(menu)), `${menu}, ${where}`).toEqual([]);
      }
    }
  }
  await context.close();
});

// In Safari's engine the page scrolled to the section and the keyboard stayed at the top:
// the next Tab went to "← Back".
test("a link to the Account section takes the keyboard there", async ({ browser, baseURL }) => {
  const context = await freshContext(browser, baseURL);
  const { page } = await signUp(context);
  await page.goto("/account-deletion");
  const link = page.getByRole("link", { name: "Go to Settings" });
  await link.focus();
  await page.keyboard.press("Enter");
  await page.waitForURL("**/profile/settings#account-heading");
  await expect(page.locator("#account-heading")).toBeFocused();
  await context.close();
});

test("the public account-deletion page explains how, what and when", async ({ page }) => {
  await page.goto("/account-deletion");
  await expect(page.getByRole("main")).toMatchAriaSnapshot(`
    - main:
      - article:
        - paragraph: Via Fidei
        - heading "Delete your Via Fidei account" [level=1]
        - paragraph: /You can delete your Via Fidei account/
        - heading "How to delete it" [level=2]
        - paragraph: /open “Profile”, go to “Account management”, choose “Delete account”, confirm, and type your password/
        - paragraph: /On this website/
        - paragraph: /If you cannot log in/
        - link "Log in to delete your account":
          - /url: /login?next=/profile/settings
        - link "Forgot password?":
          - /url: /forgot-password
        - heading "What is deleted" [level=2]
        - paragraph: /journal entries, goals and milestones, prayer streak, saved content, saved readings/
        - paragraph: /What remains is only what the Privacy Policy/
        - paragraph: /at once/
  `);
});
