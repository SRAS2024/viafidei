import { randomBytes } from "node:crypto";
import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";

import { SIGNUP_FORM_MIN_FILL_MS } from "../src/lib/auth/signup-guard-fields";

// Settings → Account in a real browser, as a screen reader meets it: change password
// (this browser stays signed in, the password really changes) and delete account (a
// dialog that opens on Cancel, then the public account-deletion page saying it is done).
// Each test signs up its own reader from its own client address; passwords are made here
// and written nowhere.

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
  await page.check("#register-agreement-faith");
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
      - paragraph: /Use at least 12 characters/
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
      - paragraph: /erases your journal, goals, milestones, favorites, settings and support conversations/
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
  await expect(page.getByRole("main").getByRole("status")).toHaveText(
    /Your account has been deleted/,
  );
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Delete your Via Fidei account");

  // Signed out, and the account cannot be signed in to again.
  await page.goto("/profile/settings");
  await expect(page).toHaveURL(/\/login/);
  await logIn(page, email, password);
  await expect(page).toHaveURL(/\/login\?error=invalid/);
  await context.close();
});

test("the public account-deletion page explains how, what and when", async ({ page }) => {
  await page.goto("/account-deletion");
  // A template literal drops a lone backslash ("\(" becomes "("), so a regex escape inside this
  // snapshot is written doubled ("\\("); otherwise the brackets become a group and never match.
  await expect(page.getByRole("main")).toMatchAriaSnapshot(`
    - main:
      - article:
        - paragraph: Via Fidei
        - heading "Delete your Via Fidei account" [level=1]
        - paragraph: /You can delete your Via Fidei account/
        - heading "How to delete it" [level=2]
        - paragraph: /open Profile, go to Account management \\(called Account in version 1\\.0\\), choose Delete account, confirm, and type your password/
        - paragraph: /On this website/
        - paragraph: /If you cannot log in/
        - link "Log in to delete your account":
          - /url: /login?next=/profile/settings
        - link "Forgot password?":
          - /url: /forgot-password
        - heading "What is deleted" [level=2]
        - paragraph: /journal entries, goals and milestones/
        - paragraph: /What remains is only what the Via Fidei Agreement/
        - paragraph: /at once/
  `);
});
