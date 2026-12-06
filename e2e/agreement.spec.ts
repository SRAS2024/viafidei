import { randomBytes } from "node:crypto";

import { expect, test, type Browser } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import argon2 from "argon2";

import { SIGNUP_FORM_MIN_FILL_MS } from "../src/lib/auth/signup-guard-fields";

// The Via Fidei Agreement in a real browser, as a screen reader meets it: the page with a
// heading for every part and section, the two boxes on the sign-up form (a press with a box
// unchecked stays, says why and moves to that box), and the screen an existing member meets
// once at sign-in (Agree and continue, Log out). Members are made here; passwords are made
// here and written nowhere.

const newPassword = () => `Vf${randomBytes(12).toString("base64url")}a1!`;
const newEmail = () => `vf-e2e-agree-${randomBytes(5).toString("hex")}@example.test`;
const clientAddress = () =>
  `198.51.100.${(randomBytes(1)[0]! % 250) + 1}, 203.0.113.${(randomBytes(1)[0]! % 250) + 1}`;

test.use({ ignoreHTTPSErrors: true });

function freshContext(browser: Browser, baseURL: string | undefined) {
  return browser.newContext({
    baseURL,
    extraHTTPHeaders: { "x-forwarded-for": clientAddress() },
    ignoreHTTPSErrors: true,
  });
}

/** A member from before the Agreement: an account with no acceptance (E2E_DATABASE_URL). */
async function memberWithoutAcceptance() {
  const url = process.env.E2E_DATABASE_URL;
  test.skip(!url, "E2E_DATABASE_URL is needed to make a member from before the Agreement");
  const prisma = new PrismaClient({ datasources: { db: { url } } });
  const email = newEmail();
  const password = newPassword();
  try {
    await prisma.user.create({
      data: {
        email,
        firstName: "Marcus",
        lastName: "Bryan",
        passwordHash: await argon2.hash(password, { type: argon2.argon2id }),
        language: "en",
        emailVerifiedAt: new Date(),
        profile: { create: { languageOverride: "en" } },
      },
    });
  } finally {
    await prisma.$disconnect();
  }
  return { email, password };
}

test("the Agreement page: one heading per part and section, with anchors", async ({ page }) => {
  await page.goto("/agreement");
  await expect(page.locator("header.vf-detail-header")).toMatchAriaSnapshot(`
    - paragraph: Via Fidei
    - heading "Via Fidei Agreement" [level=1]
    - paragraph: /Version \\d{4}-\\d{2}-\\d{2}\\. Effective/
  `);
  const contents = page.getByRole("navigation", { name: "Contents" });
  await expect(contents).toMatchAriaSnapshot(`
    - navigation "Contents":
      - heading "Contents" [level=2]
      - list:
        - listitem:
          - link "Part 1. Terms of Use"
          - list:
            - listitem:
              - link "1. About this Agreement"
  `);
  for (const part of ["Part 1. Terms of Use", "Part 2. Privacy Policy", "Part 3. Giving"]) {
    await expect(page.getByRole("heading", { level: 2, name: part })).toBeVisible();
  }
  await expect(
    page.getByRole("heading", {
      level: 3,
      name: "21. Arbitration agreement and class action waiver",
    }),
  ).toHaveAttribute("id", "section-21");
  await contents
    .getByRole("link", { name: "21. Arbitration agreement and class action waiver" })
    .click();
  await expect(page).toHaveURL(/#section-21$/);
  // The footer's discreet link, and /privacy as Part 2 alone.
  await expect(
    page
      .getByRole("navigation", { name: "Site information" })
      .getByRole("link", { name: "Agreement" }),
  ).toHaveAttribute("href", "/agreement");
  await page.goto("/privacy");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Privacy Policy");
  await expect(
    page.getByRole("heading", { level: 2, name: "Part 2. Privacy Policy" }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Part 1. Terms of Use" })).toHaveCount(0);
});

test("the owner's link /privacy#38-deleting-your-account opens at section 38", async ({ page }) => {
  // Where the heading's top lands for each link. Below the sticky header (the page's own
  // scroll padding) and the Agreement headings' scroll margin: about 177 px on a phone and
  // 230 px on a desktop, whose header is taller. The alias must land where #section-38 does.
  const landed: number[] = [];
  for (const hash of ["#38-deleting-your-account", "#section-38"]) {
    await page.goto(`/privacy${hash}`);
    const heading = page.getByRole("heading", { level: 3, name: "38. Deleting your account" });
    await expect(heading).toBeInViewport();
    // It lands on the heading itself, just below the sticky header, in the top half.
    const box = (await heading.boundingBox())!;
    const belowHeader = await page.evaluate(() =>
      parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop),
    );
    expect(box.y).toBeGreaterThanOrEqual(belowHeader);
    expect(box.y).toBeLessThan(page.viewportSize()!.height / 2);
    landed.push(box.y);
    await expect(heading).toContainText("Deleting your account");
    await expect(
      page.getByText(/in the app \(Profile, then Account management, then Delete account\)/),
    ).toBeVisible();
  }
  expect(Math.abs(landed[0]! - landed[1]!)).toBeLessThanOrEqual(1);
});

test("the Agreement in Spanish: its own text, marked as Spanish, one link from the English", async ({
  page,
  context,
  baseURL,
}) => {
  await context.addCookies([
    { name: "vf_locale", value: "es", url: baseURL ?? "http://127.0.0.1" },
  ]);
  await page.goto("/agreement");
  const title = page.getByRole("heading", { level: 1 });
  await expect(title).toHaveText("Acuerdo de Via Fidei");
  await expect(page.locator("article .vf-agreement").locator("xpath=..")).toHaveAttribute(
    "lang",
    "es",
  );
  await expect(
    page.getByRole("heading", { level: 2, name: "Parte 1. Condiciones de uso" }),
  ).toHaveAttribute("id", "terms-of-use");
  await expect(
    page.getByRole("heading", { level: 3, name: /^21\. Acuerdo de arbitraje/ }),
  ).toHaveAttribute("id", "section-21");
  await expect(page.getByText(/Prevalece la versión en inglés de este Acuerdo/)).toBeVisible();
  // The governing English is one link away, and the way back is one link too.
  await page.getByRole("link", { name: "Leer el texto en inglés, que prevalece" }).click();
  await expect(page).toHaveURL(/\/agreement\?text=en$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Via Fidei Agreement");
  await expect(page.getByRole("heading", { level: 1 })).toHaveAttribute("lang", "en");
  await page.getByRole("link", { name: "Leer la traducción en tu idioma" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Acuerdo de Via Fidei");
  // /privacy is Part 2 of the same text.
  await page.goto("/privacy");
  await expect(
    page.getByRole("heading", { level: 2, name: "Parte 2. Política de privacidad" }),
  ).toHaveAttribute("id", "privacy-policy");
  // The app API serves the same Spanish text by locale.
  const api = await page.request.get("/api/v1/agreement?locale=es");
  expect(api.status()).toBe(200);
  const body = await api.json();
  expect(body).toMatchObject({ locale: "es", translated: true, title: "Acuerdo de Via Fidei" });
  expect(body.shownSha256).not.toBe(body.sha256);
  expect(body.body).toContain("Parte 1. Condiciones de uso");
});

test("sign-up: both boxes are asked for, by name, before the account is made", async ({
  browser,
  baseURL,
}) => {
  const context = await freshContext(browser, baseURL);
  const page = await context.newPage();
  await page.goto("/register");
  const openedAt = Date.now();
  const group = page.getByRole("group", { name: "Via Fidei Agreement" });
  await expect(group).toMatchAriaSnapshot(`
    - group "Via Fidei Agreement":
      - heading "The points that matter most" [level=2]
      - list:
        - listitem: /individual arbitration/
        - listitem: /not an official Church publication/
        - listitem: /Gifts go to Averentium LLC/
        - listitem: /not sold/
        - listitem: /Illegal use/
      - paragraph:
        - link "Read the Via Fidei Agreement (opens in a new tab)"
      - checkbox /I agree to the Via Fidei Agreement/
      - text: /I agree to the Via Fidei Agreement/
      - checkbox /I consent to Via Fidei keeping/
      - text: /I consent to Via Fidei keeping/
      - paragraph: The English text of the Agreement governs.
  `);
  const agree = page.getByRole("checkbox", { name: /I agree to the Via Fidei Agreement/ });
  const faith = page.getByRole("checkbox", { name: /I consent to Via Fidei keeping/ });
  await expect(agree).not.toBeChecked();
  await expect(faith).not.toBeChecked();

  const password = newPassword();
  await page.fill("#firstName", "Emma");
  await page.fill("#lastName", "Dawson");
  await page.fill("#email", newEmail());
  await page.fill("#password", password);
  await page.fill("#passwordConfirm", password);
  // An adult's month and year of birth (the age question, Agreement section 4).
  await page.selectOption("#birthMonth", "3");
  await page.fill("#birthYear", "1987");
  await page.waitForTimeout(Math.max(0, SIGNUP_FORM_MIN_FILL_MS + 250 - (Date.now() - openedAt)));
  const submit = page.locator("form[action='/api/auth/register'] button[type=submit]");

  // A press with the boxes unchecked stays here, says why, and moves to the first box.
  await submit.click();
  await expect(page).toHaveURL(/\/register$/);
  await expect(page.getByTestId("agreement-consent").getByRole("alert")).toHaveText(
    "Check the boxes to continue.",
  );
  await expect(agree).toBeFocused();
  await expect(agree).toHaveAttribute("aria-invalid", "true");

  await agree.check();
  await submit.click();
  await expect(faith).toBeFocused();

  await faith.check();
  // The new account lands on the verification step (owner, 2026-12-05).
  await Promise.all([page.waitForURL(/\/verify-email\?next=%2Fprofile$/), submit.click()]);
  // Accepted with the account: the acceptance screen has nothing to ask.
  await page.goto("/agreement/accept?next=/profile/settings");
  await expect(page).toHaveURL(/\/profile\/settings$/);
  await context.close();
});

test("an existing member meets the Agreement once at sign-in, then goes on", async ({
  browser,
  baseURL,
}) => {
  const { email, password } = await memberWithoutAcceptance();
  const context = await freshContext(browser, baseURL);
  const page = await context.newPage();
  await page.goto("/login?next=/profile/favorites");
  await page.fill("#email", email);
  await page.fill("#password", password);
  await Promise.all([
    page.waitForURL(/\/agreement\/accept\?next=%2Fprofile%2Ffavorites/),
    page.locator("form[action='/api/auth/login'] button[type=submit]").click(),
  ]);
  await expect(page.locator("main")).toMatchAriaSnapshot(`
    - heading "Via Fidei Agreement" [level=1]
    - paragraph: /one agreement for its website and apps/
    - group "Via Fidei Agreement":
      - heading "The points that matter most" [level=2]
      - list
      - paragraph:
        - link "Read the Via Fidei Agreement (opens in a new tab)"
      - checkbox /I agree to the Via Fidei Agreement/
      - text: /I agree/
      - checkbox /I consent to Via Fidei keeping/
      - text: /I consent/
      - paragraph: The English text of the Agreement governs.
    - status
    - button "Agree and continue"
    - button "Log out"
    - paragraph:
      - link "Delete my account instead"
  `);

  // The member's own pages wait for the answer; Settings (and deletion) never do.
  await page.goto("/profile/journal");
  await expect(page).toHaveURL(/\/agreement\/accept\?next=%2Fprofile%2Fjournal/);
  await page.goto("/profile/settings");
  await expect(page).toHaveURL(/\/profile\/settings$/);
  // Saving a favorite from a content page waits too: the button opens the screen, then
  // comes back to this page (sections 29 and 36: nothing is kept before the consent).
  const saint = await page.request.get("/saints");
  const saintPath = /href="(\/saints\/[a-z0-9-]+)"/.exec(await saint.text())?.[1];
  expect(saintPath, "a published saint in the test database").toBeTruthy();
  await page.goto(saintPath!);
  await Promise.all([
    page.waitForURL(
      (url) => url.pathname === "/agreement/accept" && url.searchParams.get("next") === saintPath,
    ),
    page.getByRole("button", { name: "Favorite" }).first().click(),
  ]);
  await expect(page.getByRole("heading", { level: 1, name: "Via Fidei Agreement" })).toBeVisible();
  await page.goto("/agreement/accept?next=/profile/favorites");

  const agree = page.getByRole("checkbox", { name: /I agree to the Via Fidei Agreement/ });
  await page.getByRole("button", { name: "Agree and continue" }).click();
  await expect(page.getByTestId("agreement-consent").getByRole("alert")).toHaveText(
    "Check the boxes to continue.",
  );
  await expect(agree).toBeFocused();

  await agree.check();
  await page.getByRole("checkbox", { name: /I consent to Via Fidei keeping/ }).check();
  await page.getByRole("button", { name: "Agree and continue" }).click();
  await expect(page.getByTestId("agreement-status")).toHaveText("Agreement accepted.");
  await page.waitForURL("**/profile/favorites");

  // Once: signing in again goes straight on.
  await page.goto("/profile/journal");
  await expect(page).toHaveURL(/\/profile\/journal$/);
  await context.close();
});

test("the screen's Log out signs the member out without accepting", async ({
  browser,
  baseURL,
}) => {
  const { email, password } = await memberWithoutAcceptance();
  const context = await freshContext(browser, baseURL);
  const page = await context.newPage();
  await page.goto("/login");
  await page.fill("#email", email);
  await page.fill("#password", password);
  await Promise.all([
    page.waitForURL(/\/agreement\/accept/),
    page.locator("form[action='/api/auth/login'] button[type=submit]").click(),
  ]);
  await Promise.all([
    page.waitForURL((url) => url.pathname === "/"),
    page.getByRole("button", { name: "Log out" }).click(),
  ]);
  await page.goto("/profile");
  await expect(page).toHaveURL(/\/login\?next=(%2F|\/)profile/);
  await context.close();
});
