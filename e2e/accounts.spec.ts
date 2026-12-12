import { randomBytes } from "node:crypto";
import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { SIGNUP_FORM_MIN_FILL_MS } from "../src/lib/auth/signup-guard-fields";

// A local run may go through a self-signed https proxy (WebKit keeps the production
// server's Secure session cookie only over https).
test.use({ ignoreHTTPSErrors: true });

// The account flows in a real browser, under the server's real Content-Security-Policy.
// Each test signs up its own reader, from its own client address so the sign-up limit
// counts them apart. Passwords are generated here and written nowhere.

const newPassword = () => `Vf${randomBytes(12).toString("base64url")}a1!`;
const newEmail = () => `vf-e2e-${randomBytes(5).toString("hex")}@example.test`;
const clientAddress = () =>
  `198.51.100.${(randomBytes(1)[0]! % 250) + 1}, 203.0.113.${(randomBytes(1)[0]! % 250) + 1}`;

async function freshContext(browser: Browser, baseURL: string | undefined) {
  return browser.newContext({
    baseURL,
    extraHTTPHeaders: { "x-forwarded-for": clientAddress() },
    ignoreHTTPSErrors: true,
  });
}

/**
 * Posts to the site's API as its own pages do. A production server trusts only its own
 * public origin, by design, and a development server only the address it was opened on,
 * so a test's direct request offers the one, then the other.
 */
const REFUSED_LOCALLY =
  "a production server over plain http keeps its session cookie to https and its writes to its own address, by design";
async function postAsSite(context: BrowserContext, path: string, data: unknown) {
  const pageOrigin = new URL(context.pages()[0]!.url()).origin;
  let response;
  for (const origin of [pageOrigin, "https://etviafidei.com"]) {
    response = await context.request.post(path, { data, headers: { origin } });
    if (response.status() !== 403) return response;
  }
  return response!;
}

/**
 * The server turns away a sign-up form sent back within SIGNUP_FORM_MIN_FILL_MS of being
 * made, since only a script is that quick, and the page itself holds back a quicker press.
 * A test fills the form in faster than any person, so it waits as one would.
 */
async function waitAsAPersonWould(page: Page, openedAt: number) {
  await page.waitForTimeout(Math.max(0, SIGNUP_FORM_MIN_FILL_MS + 250 - (Date.now() - openedAt)));
}

async function signUp(context: BrowserContext) {
  const email = newEmail();
  const password = newPassword();
  const page = await context.newPage();
  await page.goto("/register");
  const openedAt = Date.now();
  await page.fill("#firstName", "Testa");
  await page.fill("#lastName", "Verifier");
  await page.fill("#email", email);
  await page.fill("#password", password);
  await page.fill("#passwordConfirm", password);
  // An adult's month and year of birth (the age question, Agreement section 4).
  await page.selectOption("#birthMonth", "3");
  await page.fill("#birthYear", "1987");
  await page.check("#register-agreement-accept");
  await waitAsAPersonWould(page, openedAt);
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

test("the journal's PDF button opens the print dialog, and the entry is formatted", async ({
  browser,
  baseURL,
}) => {
  const context = await freshContext(browser, baseURL);
  const { page } = await signUp(context);
  await context.addInitScript(() => {
    const counted = window as unknown as { printed: number };
    counted.printed = 0;
    window.print = () => {
      counted.printed += 1;
    };
  });

  await page.goto("/profile/journal");
  await page.getByRole("button", { name: "New entry" }).click();
  await page.fill("#journalTitle", "Faith & Hope");
  await page.fill(
    "#journalBody",
    "## A heading\n\nA **bold** word.\n\n- first\n- second\n\n> A quote",
  );
  await page.locator("form[action='/api/journal'] button[type=submit]").click();
  await expect(page.getByRole("status").filter({ hasText: "Entry saved." })).toBeVisible();

  const pdfLink = page.getByRole("link", { name: /Faith & Hope.*PDF/ });
  await expect(pdfLink).toBeVisible();
  const violations: string[] = [];
  context.on("console", (message) => {
    if (message.type() === "error") violations.push(message.text());
  });
  const [pdf] = await Promise.all([context.waitForEvent("page"), pdfLink.click()]);
  await pdf.waitForLoadState("load");

  await expect
    .poll(() => pdf.evaluate(() => (window as unknown as { printed: number }).printed))
    .toBe(1);
  expect(violations).toEqual([]);
  await expect(pdf.locator("h1")).toHaveText("Faith & Hope");
  await expect(pdf.locator("h2")).toHaveText("A heading");
  await expect(pdf.locator("main strong")).toHaveText("bold");
  await expect(pdf.locator("ul li")).toHaveCount(2);
  await expect(pdf.locator("blockquote")).toHaveText("A quote");
  await pdf.getByRole("button", { name: "Print or save as PDF" }).click();
  expect(await pdf.evaluate(() => (window as unknown as { printed: number }).printed)).toBe(2);
  await context.close();
});

test("an over-long journal entry stays in the form, with the reason", async ({
  browser,
  baseURL,
}) => {
  const context = await freshContext(browser, baseURL);
  const { page } = await signUp(context);
  await page.goto("/profile/journal");
  await page.getByRole("button", { name: "New entry" }).click();
  const words = "word ".repeat(20_001);
  await page.fill("#journalTitle", "Too long");
  await page.fill("#journalBody", words);
  const save = page.locator("form[action='/api/journal'] button[type=submit]");
  await save.click();

  // Said once, and found again from the field it is about, which is where focus is.
  const body = page.locator("#journalBody");
  const reason = page.locator("form[action='/api/journal'] [role=alert]");
  await expect(reason).toHaveCount(1);
  await expect(reason).toContainText("100,000");
  await expect(body).toHaveValue(words);
  await expect(body).toBeFocused();
  await expect(body).toHaveAttribute("aria-invalid", "true");
  await expect(body).toHaveAccessibleDescription((await reason.textContent())!);

  // Short enough, the reason goes, and the entry is saved.
  await body.fill("Short enough");
  await expect(reason).toHaveCount(0);
  await expect(body).not.toHaveAttribute("aria-invalid", "true");
  await save.click();
  await expect(page.getByRole("status").filter({ hasText: "Entry saved." })).toBeVisible();
  await context.close();
});

test("a link while writing asks first, and the words come back with the page", async ({
  browser,
  baseURL,
}) => {
  const context = await freshContext(browser, baseURL);
  const { page } = await signUp(context);
  const questions: string[] = [];
  let answer: "accept" | "dismiss" = "dismiss";
  page.on("dialog", (dialog) => {
    questions.push(dialog.message());
    void dialog[answer]();
  });
  await page.goto("/profile/journal");
  await page.getByRole("button", { name: "New entry" }).click();
  await page.fill("#journalTitle", "Unsaved");
  await page.fill("#journalBody", "Words I have not saved");

  // The page's own Back link is a client navigation at every width.
  const away = page.locator('main a[href="/profile"]').first();
  await away.click();
  await expect.poll(() => questions.length).toBe(1);
  expect(questions[0]).toContain("not saved yet");
  await expect(page).toHaveURL(/\/profile\/journal$/);
  await expect(page.locator("#journalBody")).toHaveValue("Words I have not saved");

  answer = "accept";
  await away.click();
  await page.waitForURL(/\/profile$/);
  await page.goBack();
  await expect(page.locator("#journalBody")).toHaveValue("Words I have not saved");
  await expect(page.locator("#journalTitle")).toHaveValue("Unsaved");
  await expect(page.getByText("Your unsaved writing is back")).toBeFocused();

  // Saved, there is nothing left to ask about or bring back.
  await page.locator("form[action='/api/journal'] button[type=submit]").click();
  await expect(page.getByRole("status").filter({ hasText: "Entry saved." })).toBeVisible();
  const asked = questions.length;
  await away.click();
  await page.waitForURL(/\/profile$/);
  expect(questions.length).toBe(asked);
  await page.goBack();
  await expect(page.getByRole("button", { name: "New entry" })).toBeVisible();
  await context.close();
});

test("a failed save says what failed: the connection, or something on our side", async ({
  browser,
  baseURL,
}) => {
  const context = await freshContext(browser, baseURL);
  const { page } = await signUp(context);
  await page.goto("/profile/journal");
  await page.getByRole("button", { name: "New entry" }).click();
  await page.fill("#journalTitle", "A title");
  await page.fill("#journalBody", "Some words");
  const save = page.locator("form[action='/api/journal'] button[type=submit]");
  const alert = page.locator("form[action='/api/journal'] [role=alert]");

  await page.route("**/api/journal", (route) =>
    route.fulfill({ status: 500, contentType: "application/json", body: '{"ok":false}' }),
  );
  await save.click();
  await expect(alert).toContainText("a problem on our side");
  await expect(alert).not.toContainText("connection");
  await page.unroute("**/api/journal");

  await page.route("**/api/journal", (route) => route.abort());
  await save.click();
  await expect(alert).toContainText("Check your connection");
  await page.unroute("**/api/journal");

  await expect(page.locator("#journalBody")).toHaveValue("Some words");
  await context.close();
});

test("a goal's journal keeps text over the limit, with the reason", async ({
  browser,
  baseURL,
}) => {
  const context = await freshContext(browser, baseURL);
  const { page } = await signUp(context);
  const made = await postAsSite(context, "/api/goals", { title: "A goal", description: "x" });
  test.skip([401, 403].includes(made.status()), REFUSED_LOCALLY);
  await page.goto("/profile/goals");
  await page.getByRole("button", { name: "Open journal" }).first().click();
  const form = page
    .locator("form")
    .filter({ has: page.locator("textarea") })
    .last();
  await form.locator("input").first().fill("A note");
  const body = form.locator("textarea");
  await body.focus();
  await page.keyboard.insertText("q".repeat(100_010));
  await expect(body).toHaveValue("q".repeat(100_010));

  await form.locator("button[type=submit]").click();
  await expect(form.locator("[role=alert]")).toContainText("100,010");
  await expect(form.locator("[role=alert]")).toContainText("100,000");
  await expect(body).toBeFocused();
  await expect(body).toHaveAttribute("aria-invalid", "true");
  await expect(body).toHaveValue("q".repeat(100_010));
  await context.close();
});

test("the print page keeps the numbers a reader typed, and a long link wraps", async ({
  browser,
  baseURL,
}) => {
  const context = await freshContext(browser, baseURL);
  const { page } = await signUp(context);
  await context.addInitScript(() => {
    window.print = () => {};
  });
  const link = `https://www.vatican.va/content/francesco/en/${"a-very-long-path-".repeat(8)}.html`;
  const made = await postAsSite(context, "/api/journal", {
    title: "Numbers",
    body: [
      "23. The Lord is my shepherd",
      "51. Have mercy on me",
      "",
      "1917. The year of Fatima was on my mind.",
      "",
      "1. Made with",
      "1. the toolbar",
      "",
      link,
    ].join("\n"),
  });
  test.skip([401, 403].includes(made.status()), REFUSED_LOCALLY);
  const { entry } = (await made.json()) as { entry: { id: string } };
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto(`/api/journal/${entry.id}/download`);

  await expect(page.locator("main ol").first().locator("li").first()).toHaveAttribute(
    "value",
    "23",
  );
  await expect(page.locator("main ol").first().locator("li").nth(1)).toHaveAttribute("value", "51");
  await expect(page.locator("main p").filter({ hasText: "1917." })).toHaveText(
    "1917. The year of Fatima was on my mind.",
  );
  await expect(page.locator("main ol").nth(1).locator("li[value]")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
  await context.close();
});

// A reader on a slow connection can press before the page's script has run, and some never
// run it. These forms used to take the press, empty their fields and say nothing.
test.describe("with no script", () => {
  const noScript = async (browser: Browser, baseURL: string | undefined) =>
    browser.newContext({
      baseURL,
      javaScriptEnabled: false,
      ignoreHTTPSErrors: true,
      extraHTTPHeaders: { "x-forwarded-for": clientAddress() },
    });

  // Signing up is the one form that needs the page's script: the bots that signed strangers
  // up in 2026 never ran it. A reader without script is told so, before typing anything.
  test("creating an account says it needs JavaScript, and makes none without it", async ({
    browser,
    baseURL,
  }) => {
    const context = await noScript(browser, baseURL);
    const page = await context.newPage();
    await page.goto("/register");
    const openedAt = Date.now();
    // Playwright's text search passes over <noscript>, so the notice is found by its place.
    const notice = page.locator("noscript > p.vf-notice");
    await expect(notice).toBeVisible();
    await expect(notice).toContainText("Creating an account needs JavaScript");
    const password = newPassword();
    await page.fill("#firstName", "Nuntia");
    await page.fill("#lastName", "Sine");
    await page.fill("#email", newEmail());
    await page.fill("#password", password);
    await page.fill("#passwordConfirm", password);
    // An adult's month and year of birth (the age question, Agreement section 4).
    await page.selectOption("#birthMonth", "3");
    await page.fill("#birthYear", "1987");
    await page.check("#register-agreement-accept");
    await waitAsAPersonWould(page, openedAt);
    await Promise.all([
      page.waitForURL(/\/register\?error=retry/),
      page.locator("form button[type=submit]").click(),
    ]);
    await expect(notice).toBeVisible();
    await context.close();
  });

  test("forgot password answers, with the address kept out of the URL", async ({
    browser,
    baseURL,
  }) => {
    const context = await noScript(browser, baseURL);
    const page = await context.newPage();
    const email = newEmail();
    await page.goto("/forgot-password");
    await page.fill("#email", email);
    await Promise.all([
      page.waitForURL(/\/forgot-password\?sent=1$/),
      page.locator("form button[type=submit]").click(),
    ]);
    await expect(page.getByText(`If an account exists for ${email}`)).toHaveRole("status");
    await context.close();
  });

  test("reset password answers, keeps the link's token, and no password", async ({
    browser,
    baseURL,
  }) => {
    const context = await noScript(browser, baseURL);
    const page = await context.newPage();
    const token = "z".repeat(43);
    const password = newPassword();
    await page.goto(`/reset-password?token=${token}`);
    await page.fill("#password", password);
    await page.fill("#passwordConfirm", `${password}x`);
    await Promise.all([
      page.waitForURL(/error=mismatch/),
      page.locator("form button[type=submit]").click(),
    ]);
    await expect(page.getByRole("alert")).toContainText("do not match");
    expect(page.url()).toContain(`token=${token}`);
    expect(page.url()).not.toContain(encodeURIComponent(password));

    await page.fill("#password", password);
    await page.fill("#passwordConfirm", password);
    await Promise.all([
      page.waitForURL(/error=not_found/),
      page.locator("form button[type=submit]").click(),
    ]);
    await expect(page.getByRole("alert")).toContainText("invalid");
    await context.close();
  });
});

test("a failed log in keeps where the reader was going and what they typed", async ({
  browser,
  baseURL,
}) => {
  const signedUp = await freshContext(browser, baseURL);
  const { email, password } = await signUp(signedUp);
  await signedUp.close();

  const context = await freshContext(browser, baseURL);
  const page = await context.newPage();
  await page.goto("/login?next=/prayers");
  await page.fill("#email", email);
  await page.fill("#password", newPassword());
  await Promise.all([
    page.waitForURL(/error=invalid/),
    page.locator("form[action='/api/auth/login'] button[type=submit]").click(),
  ]);

  expect(page.url()).toContain("next=%2Fprayers");
  expect(page.url()).not.toContain("example.test");
  await expect(page.locator("#email")).toHaveValue(email);
  await expect(page.locator("#password")).toHaveValue("");
  await expect(page.locator("#email")).toBeFocused();

  await page.fill("#password", password);
  await Promise.all([
    page.waitForURL("**/prayers"),
    page.locator("form[action='/api/auth/login'] button[type=submit]").click(),
  ]);
  await context.close();
});

test("a taken address keeps the typed fields, and never the passwords", async ({
  browser,
  baseURL,
}) => {
  const signedUp = await freshContext(browser, baseURL);
  const { email, password } = await signUp(signedUp);
  await signedUp.close();

  const context = await freshContext(browser, baseURL);
  const page = await context.newPage();
  await page.goto("/register?next=/prayers");
  const openedAt = Date.now();
  await page.fill("#firstName", "María");
  await page.fill("#lastName", "Goretti");
  await page.fill("#email", email);
  await page.fill("#password", password);
  await page.fill("#passwordConfirm", password);
  // An adult's month and year of birth (the age question, Agreement section 4).
  await page.selectOption("#birthMonth", "3");
  await page.fill("#birthYear", "1987");
  await page.check("#register-agreement-accept");
  await waitAsAPersonWould(page, openedAt);
  await Promise.all([
    page.waitForURL(/error=exists/),
    page.locator("form[action='/api/auth/register'] button[type=submit]").click(),
  ]);

  expect(page.url()).toContain("next=%2Fprayers");
  expect(page.url()).not.toContain("example.test");
  expect(page.url()).not.toContain("Goretti");
  await expect(page.locator("#firstName")).toHaveValue("María");
  await expect(page.locator("#lastName")).toHaveValue("Goretti");
  await expect(page.locator("#email")).toHaveValue(email);
  await expect(page.locator("#email")).toBeFocused();
  await expect(page.locator("#password")).toHaveValue("");
  await expect(page.locator("#passwordConfirm")).toHaveValue("");
  await context.close();
});

// From September 2026 two bots signed strangers' addresses up through this form, so each
// stranger got a welcome email: each fetched /register and posted it back within a second,
// never loading the page's scripts. A post like theirs makes no account.
test("a form posted back the moment it is fetched makes no account", async ({
  browser,
  baseURL,
}) => {
  const context = await freshContext(browser, baseURL);
  const html = await (await context.request.get("/register")).text();
  const field = html.match(/<input[^>]*name="formToken"[^>]*>/)?.[0] ?? "";
  const formToken = /value="([^"]+)"/.exec(field)?.[1];
  expect(formToken, "the form carries its signed note").toBeTruthy();
  const password = newPassword();
  const response = await context.request.post("/api/auth/register", {
    form: {
      firstName: "Quick",
      lastName: "Script",
      email: newEmail(),
      password,
      passwordConfirm: password,
      formToken: formToken!,
      website: "",
    },
    // A script can send its own Origin, so the form's guards must stop it on their own
    // (with no Origin at all the server refuses it before the form is read, a 403).
    headers: { origin: new URL(baseURL!).origin },
    maxRedirects: 0,
  });
  expect(response.status()).toBe(303);
  const location = new URL(response.headers()["location"] ?? "", "http://site.invalid");
  expect(location.pathname).toBe("/register");
  expect(location.searchParams.get("error")).toBe("retry");
  await context.close();
});

// A script that waits as a person would, but never runs the page's own script, which every
// browser does, also makes no account.
test("a form posted back without the page's script having run makes no account", async ({
  browser,
  baseURL,
}) => {
  const context = await freshContext(browser, baseURL);
  const html = await (await context.request.get("/register")).text();
  const fetchedAt = Date.now();
  const field = html.match(/<input[^>]*name="formToken"[^>]*>/)?.[0] ?? "";
  const formToken = /value="([^"]+)"/.exec(field)?.[1];
  expect(html, "the page as sent carries nothing its script writes").not.toContain("formProof");
  await new Promise((done) =>
    setTimeout(done, Math.max(0, SIGNUP_FORM_MIN_FILL_MS + 250 - (Date.now() - fetchedAt))),
  );
  const password = newPassword();
  const response = await context.request.post("/api/auth/register", {
    form: {
      firstName: "Patient",
      lastName: "Script",
      email: newEmail(),
      password,
      passwordConfirm: password,
      formToken: formToken!,
      website: "",
    },
    // A script can send its own Origin, so the form's guards must stop it on their own
    // (with no Origin at all the server refuses it before the form is read, a 403).
    headers: { origin: new URL(baseURL!).origin },
    maxRedirects: 0,
  });
  expect(response.status()).toBe(303);
  const location = new URL(response.headers()["location"] ?? "", "http://site.invalid");
  expect(location.pathname).toBe("/register");
  expect(location.searchParams.get("error")).toBe("retry");
  await context.close();
});

// The sign-up form's box for machines is out of every person's reach. The pages run React 19,
// which drops an `inert` written as an empty string, so a real browser has to show it.
test("the sign-up form's box for machines is out of every person's reach", async ({ page }) => {
  await page.goto("/register");
  const box = page.locator(".vf-form-trap");
  await expect(box).toHaveAttribute("inert", "");
  await expect(box).toHaveAttribute("aria-hidden", "true");
  expect(await box.evaluate((el) => el.getBoundingClientRect().right)).toBeLessThanOrEqual(0);
  const field = box.locator("input[name=website]");
  await expect(field).toHaveValue("");
  await field.evaluate((el: HTMLInputElement) => el.focus());
  await expect(field).not.toBeFocused();
  await page.focus("#lastName");
  await page.keyboard.press("Tab");
  await expect(page.locator("#email")).toBeFocused();
});

test("an account held after many wrong passwords says so, and offers the way back in", async ({
  page,
}) => {
  await page.goto("/login?error=account_locked");
  const alert = page.locator("#login-error");
  await expect(alert).toHaveAttribute("role", "alert");
  await expect(alert).toHaveText(
    "After many wrong passwords, this account is held for up to 15 minutes. Try again later, or reset your password to log in now.",
  );
  // VoiceOver reads the field with the reason, and the reset link is one step away.
  await expect(page.locator("#email")).toBeFocused();
  await expect(page.locator("#email")).toHaveAttribute("aria-describedby", "login-error");
  await expect(page.getByRole("link", { name: /forgot/i })).toHaveAttribute(
    "href",
    "/forgot-password",
  );
  await expect(page.locator("main")).toMatchAriaSnapshot(`
    - alert: After many wrong passwords, this account is held for up to 15 minutes. Try again later, or reset your password to log in now.
  `);
});

for (const code of ["constructor", "__proto__", "toString"]) {
  test(`/register?error=${code} shows the form, not an error page`, async ({ page }) => {
    const response = await page.goto(`/register?error=${code}`);
    expect(response?.status()).toBe(200);
    await expect(page.locator("#firstName")).toBeVisible();
    await expect(page.locator("#register-error")).toBeVisible();
  });
}

for (const hostile of ["/%09/evil.example", "/%0A/evil.example", "//evil.example"]) {
  test(`/login?next=${hostile} carries nothing off-site into the form`, async ({ page }) => {
    await page.goto(`/login?next=${hostile}`);
    await expect(page.locator("#email")).toBeVisible();
    await expect(page.locator("input[name=next]")).toHaveCount(0);
  });
}
