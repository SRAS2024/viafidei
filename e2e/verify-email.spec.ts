import { createHash, randomBytes } from "node:crypto";

import { PrismaClient } from "@prisma/client";
import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";

import { emailCodeHash } from "../src/lib/auth/email-code";
import { SIGNUP_FORM_MIN_FILL_MS } from "../src/lib/auth/signup-guard-fields";

// A local run may go through a self-signed https proxy (WebKit keeps the production
// server's Secure session cookie only over https).
test.use({ ignoreHTTPSErrors: true });

// Verifying the email address after sign-up (owner, 2026-12-05), in a real browser under the
// server's real Content-Security-Policy. The test server sends no email (no mail key), and
// the code exists only in the email, so with E2E_DATABASE_URL a test gives the member's
// newest verification row a code it knows, hashed as the server hashes it: SESSION_SECRET
// must be the server's (playwright.config.ts's default for its own server).
process.env.SESSION_SECRET ??= "e2e-only-session-secret-must-be-32-chars-minimum";

const LEAD = (email: string) =>
  `We have sent a verification email to ${email}. Open it and select Verify email, or enter the 6-digit code below.`;
const VERIFIED = "Your email is verified. Thank you!";

const newPassword = () => `Vf${randomBytes(12).toString("base64url")}a1!`;
const newEmail = () => `vf-e2e-verify-${randomBytes(5).toString("hex")}@example.test`;
const clientAddress = () =>
  `198.51.100.${(randomBytes(1)[0]! % 250) + 1}, 203.0.113.${(randomBytes(1)[0]! % 250) + 1}`;

async function freshContext(browser: Browser, baseURL: string | undefined) {
  return browser.newContext({
    baseURL,
    extraHTTPHeaders: { "x-forwarded-for": clientAddress() },
    ignoreHTTPSErrors: true,
  });
}

/** Signs a new reader up through the real form; they land on the verification step. */
async function signUp(context: BrowserContext): Promise<{ email: string; page: Page }> {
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
  await page.selectOption("#birthMonth", "3");
  await page.fill("#birthYear", "1987");
  await page.check("#register-agreement-accept");
  await page.check("#register-agreement-faith");
  await page.waitForTimeout(Math.max(0, SIGNUP_FORM_MIN_FILL_MS + 250 - (Date.now() - openedAt)));
  await Promise.all([
    page.waitForURL(/\/verify-email\?next=%2Fprofile$/),
    page.locator("form[action='/api/auth/register'] button[type=submit]").click(),
  ]);
  return { email, page };
}

function database(): PrismaClient {
  const url = process.env.E2E_DATABASE_URL;
  test.skip(!url, "E2E_DATABASE_URL is needed to know the code the email would carry");
  return new PrismaClient({ datasources: { db: { url } } });
}

/** Gives the member's newest verification row a code this test knows. */
async function knownCode(email: string, code = "246810"): Promise<string> {
  const db = database();
  try {
    const user = await db.user.findUniqueOrThrow({ where: { email } });
    const row = await db.emailVerificationToken.findFirstOrThrow({
      where: { userId: user.id, usedAt: null },
      orderBy: { createdAt: "desc" },
    });
    await db.emailVerificationToken.update({
      where: { id: row.id },
      data: { codeHash: emailCodeHash(row.tokenHash, code), codeAttempts: 0 },
    });
    return code;
  } finally {
    await db.$disconnect();
  }
}

/** A "Verify email" link whose token this test knows, as an email would carry it. */
async function knownLink(email: string): Promise<string> {
  const db = database();
  const token = randomBytes(32).toString("base64url");
  try {
    const user = await db.user.findUniqueOrThrow({ where: { email } });
    await db.emailVerificationToken.create({
      data: {
        userId: user.id,
        tokenHash: createHash("sha256").update(token).digest("hex"),
        expiresAt: new Date(Date.now() + 24 * 3600_000),
      },
    });
  } finally {
    await db.$disconnect();
  }
  return `/verify-email?token=${token}`;
}

/** The page's own card; the site's shell has live regions of its own (route announcer, …). */
const card = (page: Page) => page.locator(".vf-account-card");

async function isVerified(email: string): Promise<boolean> {
  const db = database();
  try {
    const user = await db.user.findUniqueOrThrow({ where: { email } });
    return user.emailVerifiedAt !== null;
  } finally {
    await db.$disconnect();
  }
}

test("after sign-up the page says where the email went, with one labelled code field", async ({
  browser,
  baseURL,
}) => {
  const context = await freshContext(browser, baseURL);
  const { email, page } = await signUp(context);
  await expect(page).toHaveTitle(/Verify email/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Verify email");
  await expect(page.locator(".vf-verify-lead")).toHaveText(LEAD(email));
  const card = page.locator(".vf-account-card");
  await expect(card).toMatchAriaSnapshot(`
    - paragraph
    - text: 6-digit code
    - textbox "6-digit code"
    - button "Verify"
    - button "Resend verification email"
    - status
    - link "Not now"
  `);
  const field = page.getByRole("textbox", { name: "6-digit code" });
  await expect(field).toHaveAttribute("inputmode", "numeric");
  await expect(field).toHaveAttribute("autocomplete", "one-time-code");
  // Nothing takes focus on arrival: a screen reader starts with the heading and the message.
  await expect(field).not.toBeFocused();
  await expect(page.getByRole("link", { name: "Not now" })).toHaveAttribute("href", "/profile");
  await context.close();
});

test("a wrong code is refused in the field; the right one verifies, and Profile stops asking", async ({
  browser,
  baseURL,
}) => {
  const context = await freshContext(browser, baseURL);
  const { email, page } = await signUp(context);
  const code = await knownCode(email);
  const field = page.getByRole("textbox", { name: "6-digit code" });
  const verify = page.getByRole("button", { name: "Verify", exact: true });

  // Not six digits: said at once, tied to the field, nothing sent.
  await field.fill("12");
  await verify.click();
  await expect(page.locator("#verify-code-error")).toHaveText(
    "Enter the 6 digits of the code in the email.",
  );
  await expect(page.locator("#verify-code-error")).toHaveAttribute("role", "alert");
  await expect(field).toHaveAttribute("aria-invalid", "true");
  await expect(field).toHaveAccessibleDescription("Enter the 6 digits of the code in the email.");
  await expect(field).toBeFocused();

  // Six digits, wrong.
  await field.fill("000000");
  await verify.click();
  await expect(field).toHaveAccessibleDescription(
    "That code is not right. Check the email and try again.",
  );
  await expect(field).toBeFocused();
  expect(await isVerified(email)).toBe(false);

  // Right, typed as the email shows it.
  await field.fill(`${code.slice(0, 3)} ${code.slice(3)}`);
  await verify.click();
  const done = card(page).getByRole("status").filter({ hasText: VERIFIED });
  await expect(done).toBeVisible();
  await expect(done).toBeFocused();
  expect(await isVerified(email)).toBe(true);
  await page.getByRole("link", { name: "Continue" }).click();
  await page.waitForURL(/\/profile$/);
  await expect(page.getByText("Your email is not yet verified")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Enter the 6-digit code" })).toHaveCount(0);
  await context.close();
});

test("five wrong tries stop the code, and the email's Verify email link still verifies", async ({
  browser,
  baseURL,
}) => {
  const context = await freshContext(browser, baseURL);
  const { email, page } = await signUp(context);
  await knownCode(email, "135790");
  const field = page.getByRole("textbox", { name: "6-digit code" });
  const verify = page.getByRole("button", { name: "Verify", exact: true });
  // The fourth and fifth wrong tries are warned of, in words tied to the field.
  const said = [
    "That code is not right. Check the email and try again.",
    "That code is not right. Check the email and try again.",
    "That code is not right. You have 2 tries left.",
    "That code is not right. You have 1 try left.",
  ];
  for (const words of said) {
    await field.fill("000000");
    await verify.click();
    await expect(field).toHaveAccessibleDescription(words);
  }
  await field.fill("000000");
  await verify.click();
  await expect(field).toHaveAccessibleDescription(
    "This code can no longer be used after too many tries. In the email, select Verify email, or select Resend verification email to get a new code.",
  );
  await field.fill("135790");
  await verify.click();
  await expect(page.locator("#verify-code-error")).toContainText("too many tries");
  expect(await isVerified(email)).toBe(false);

  // The link, opened in the browser (the app opens it instead when installed).
  const link = await knownLink(email);
  await page.goto(link);
  await expect(card(page).getByRole("status")).toHaveText(VERIFIED);
  expect(await isVerified(email)).toBe(true);
  await context.close();
});

test("back after every email has run out, the page leads with Resend, not 'We have sent'", async ({
  browser,
  baseURL,
}) => {
  const context = await freshContext(browser, baseURL);
  const { email, page } = await signUp(context);
  const db = database();
  try {
    const user = await db.user.findUniqueOrThrow({ where: { email } });
    await db.emailVerificationToken.updateMany({
      where: { userId: user.id },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });
  } finally {
    await db.$disconnect();
  }
  await page.goto("/verify-email?next=%2Fprofile");
  await expect(card(page).locator(".vf-notice").first()).toHaveText(
    "Your verification email has expired or could not be sent. Select Resend verification email to get a new link and code.",
  );
  await expect(page.getByText(/We have sent a verification email/)).toHaveCount(0);
  await expect(page.getByRole("textbox", { name: "6-digit code" })).toBeVisible();
  await context.close();
});

test("the notice on Profile leads to the code page, and Resend says honestly what happened", async ({
  browser,
  baseURL,
}) => {
  const context = await freshContext(browser, baseURL);
  const { page } = await signUp(context);
  await Promise.all([
    page.waitForURL(/\/profile$/),
    page.getByRole("link", { name: "Not now" }).click(),
  ]);
  await Promise.all([
    page.waitForURL(/\/verify-email\?next=%2Fprofile$/),
    page.getByRole("link", { name: "Enter the 6-digit code" }).click(),
  ]);
  await expect(page.getByRole("textbox", { name: "6-digit code" })).toBeVisible();
  // This test server has no email service: the page must not claim an email was sent.
  await page.getByRole("button", { name: "Resend verification email" }).click();
  await expect(card(page).getByRole("alert")).toHaveText(
    "Email delivery failed. The email service may not be configured. Please contact support.",
  );
  await expect(card(page).getByRole("status")).toHaveText("");
  await context.close();
});

test("without the page's script, the code form still verifies (a plain post)", async ({
  browser,
  baseURL,
}) => {
  const context = await freshContext(browser, baseURL);
  const { email } = await signUp(context);
  const code = await knownCode(email, "975310");
  const plain = await browser.newContext({
    baseURL,
    javaScriptEnabled: false,
    storageState: await context.storageState(),
    extraHTTPHeaders: { "x-forwarded-for": clientAddress() },
    ignoreHTTPSErrors: true,
  });
  const page = await plain.newPage();
  await page.goto("/verify-email?next=%2Fprofile");
  await page.getByRole("textbox", { name: "6-digit code" }).fill("111111");
  await Promise.all([
    page.waitForURL(/error=invalid_code/),
    page.getByRole("button", { name: "Verify", exact: true }).click(),
  ]);
  await expect(page.locator("#verify-code-error")).toHaveText(
    "That code is not right. Check the email and try again.",
  );
  await page.getByRole("textbox", { name: "6-digit code" }).fill(code);
  await Promise.all([
    page.waitForURL(/verified=1/),
    page.getByRole("button", { name: "Verify", exact: true }).click(),
  ]);
  await expect(card(page).getByRole("status")).toHaveText(VERIFIED);
  await expect(page.getByRole("link", { name: "Continue" })).toHaveAttribute("href", "/profile");
  expect(await isVerified(email)).toBe(true);
  await plain.close();
  await context.close();
});

test("signed out with no link, the page says to log in first", async ({ page }) => {
  await page.goto("/verify-email");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Verify email");
  await expect(
    page.getByText("Log in to enter the 6-digit code from your verification email."),
  ).toBeVisible();
  await expect(
    page.locator(".vf-account-card").getByRole("link", { name: "Log in" }),
  ).toHaveAttribute("href", "/login?next=%2Fverify-email");
});

test("a link that is not real is said to be invalid", async ({ page }) => {
  await page.goto(`/verify-email?token=${randomBytes(32).toString("base64url")}`);
  await expect(card(page).getByRole("alert")).toHaveText("This verification link is invalid.");
});

test("in Spanish, the whole step is in Spanish", async ({ browser, baseURL }) => {
  const context = await freshContext(browser, baseURL);
  await context.addCookies([
    { name: "vf_locale", value: "es", url: baseURL ?? "https://127.0.0.1:3522" },
  ]);
  const { email, page } = await signUp(context);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Verificar correo");
  await expect(page.locator(".vf-verify-lead")).toHaveText(
    `Te hemos enviado un correo de verificación a ${email}. Ábrelo y selecciona Verificar correo, o escribe abajo el código de 6 dígitos.`,
  );
  await expect(page.getByRole("textbox", { name: "Código de 6 dígitos" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Reenviar correo de verificación" })).toBeVisible();
  await context.close();
});
