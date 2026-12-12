import { createHash, randomBytes } from "node:crypto";

import { expect, test, type Browser, type Page } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import argon2 from "argon2";

import { SIGNUP_FORM_MIN_FILL_MS } from "../src/lib/auth/signup-guard-fields";
import { SUPPORTED_LOCALES } from "../src/lib/i18n/locales";
import { AGREEMENT_EARLIER_VERSIONS, currentAgreement } from "../src/lib/legal/agreement";

// The Via Fidei Agreement in a real browser, as a screen reader meets it: its whole text,
// the Terms & Conditions and Privacy Policy pages it is read as, the one control that agrees
// to it on the sign-up form ("I Agree with Terms & Conditions": a press with the box empty
// stays, says why and moves to the box), the page an existing member meets once at sign-in
// (what changed, the same control, Continue, Log out), and the notice on Profile of a version
// that asks no one again. Members are made here; passwords are made here and written nowhere.

const CURRENT = currentAgreement("en");
/** A material version tells everyone what changed; before one, a new member is only asked. */
const TELLS_EVERYONE = CURRENT.material && CURRENT.changeSummary !== null;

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

/**
 * A member (E2E_DATABASE_URL): from before the Agreement, with no acceptance, or one who
 * agreed to `accepted`, an earlier version.
 */
async function makeMember(accepted?: string) {
  const url = process.env.E2E_DATABASE_URL;
  test.skip(!url, "E2E_DATABASE_URL is needed to make a member from before this version");
  const prisma = new PrismaClient({ datasources: { db: { url } } });
  const email = newEmail();
  const password = newPassword();
  try {
    const member = await prisma.user.create({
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
    if (accepted) {
      // A new database holds only the current version; the earlier one is put there once.
      const sha256 = createHash("sha256").update(`e2e ${accepted}`).digest("hex");
      await prisma.agreementVersion.createMany({
        data: [
          {
            version: accepted,
            locale: "en",
            title: "Via Fidei Agreement",
            body: `# Via Fidei Agreement\n\nAs it was on ${accepted}.\n`,
            sha256,
            englishSha256: sha256,
            effectiveAt: new Date(`${accepted}T00:00:00.000Z`),
            material: AGREEMENT_EARLIER_VERSIONS.some((v) => v.version === accepted && v.material),
          },
        ],
        skipDuplicates: true,
      });
      const stored = await prisma.agreementVersion.findUniqueOrThrow({
        where: { version_locale: { version: accepted, locale: "en" } },
      });
      await prisma.agreementAcceptance.create({
        data: {
          userId: member.id,
          version: accepted,
          sha256: stored.sha256,
          shownLocale: "en",
          shownSha256: stored.sha256,
          locale: "en",
          consents: { agreement: true, faith: true },
          method: "web-signin",
          platform: "web",
        },
      });
    }
  } finally {
    await prisma.$disconnect();
  }
  return { email, password };
}

async function signIn(page: Page, member: { email: string; password: string }, next = "/profile") {
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.fill("#email", member.email);
  await page.fill("#password", member.password);
  await Promise.all([
    page.waitForURL((url) => url.pathname !== "/login"),
    page.locator("form[action='/api/auth/login'] button[type=submit]").click(),
  ]);
}

/** The one control, the same on the sign-up form and the acceptance page. */
const agreeBox = (page: Page) =>
  page.getByRole("checkbox", { name: "I Agree with Terms & Conditions", exact: true });
const termsLink = (page: Page) =>
  page.getByRole("link", { name: "Terms & Conditions (opens in a new tab)", exact: true });
const emptyBoxMessage = (page: Page) => page.getByTestId("agreement-consent").getByRole("alert");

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
});

test("Terms & Conditions and Privacy Policy: two pages, each one link from the other", async ({
  page,
}) => {
  await page.goto("/terms");
  await expect(page).toHaveTitle(/^Terms & Conditions/);
  await expect(page.locator("header.vf-detail-header")).toMatchAriaSnapshot(`
    - paragraph: Via Fidei
    - heading "Terms & Conditions" [level=1]
    - paragraph: /Version \\d{4}-\\d{2}-\\d{2}\\. Effective/
    - paragraph:
      - text: Agreeing to the Terms & Conditions is also agreeing to the
      - link "Privacy Policy"
  `);
  // The opening, Part 1 and Part 3; the contents lead to Part 2 on its own page.
  await expect(page.getByText(/These are the points that matter most/)).toBeVisible();
  for (const part of ["Part 1. Terms of Use", "Part 3. Giving"]) {
    await expect(page.getByRole("heading", { level: 2, name: part })).toBeVisible();
  }
  await expect(page.getByRole("heading", { name: "Part 2. Privacy Policy" })).toHaveCount(0);
  await expect(
    page
      .getByRole("navigation", { name: "Contents" })
      .getByRole("link", { name: "Part 2. Privacy Policy" }),
  ).toHaveAttribute("href", "/privacy");

  await page
    .locator("header.vf-detail-header")
    .getByRole("link", { name: "Privacy Policy" })
    .click();
  await expect(page).toHaveURL(/\/privacy$/);
  await expect(page).toHaveTitle(/^Privacy Policy/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Privacy Policy");
  await expect(
    page.getByRole("heading", { level: 2, name: "Part 2. Privacy Policy" }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Part 1. Terms of Use" })).toHaveCount(0);
  await page
    .locator("header.vf-detail-header")
    .getByRole("link", { name: "Terms & Conditions" })
    .click();
  await expect(page).toHaveURL(/\/terms$/);

  // Both are in the footer of every page.
  const footer = page.getByRole("navigation", { name: "Site information" });
  await expect(footer.getByRole("link", { name: "Terms", exact: true })).toHaveAttribute(
    "href",
    "/terms",
  );
  await expect(footer.getByRole("link", { name: "Privacy", exact: true })).toHaveAttribute(
    "href",
    "/privacy",
  );
});

test("older links into the text still open at the same words", async ({ page }) => {
  for (const [address, heading] of [
    ["/agreement#giving", "Part 3. Giving"],
    ["/agreement#section-21", "21. Arbitration agreement and class action waiver"],
    ["/agreement#privacy-policy", "Part 2. Privacy Policy"],
    ["/terms#giving", "Part 3. Giving"],
    ["/terms#section-21", "21. Arbitration agreement and class action waiver"],
    ["/privacy#privacy-policy", "Part 2. Privacy Policy"],
  ] as const) {
    await page.goto(address);
    await expect(page.getByRole("heading", { name: heading }), address).toBeInViewport();
  }
  // A version that is no longer the current one keeps its own page.
  const earlier = await page.request.get("/agreement/2026-12-04");
  expect([200, 404]).toContain(earlier.status());
  expect((await page.request.get("/agreement/1999-01-01")).status()).toBe(404);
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

test("sign-up: one control agrees, and pressing without it says why, at the box", async ({
  browser,
  baseURL,
  browserName,
}) => {
  const context = await freshContext(browser, baseURL);
  const page = await context.newPage();
  await page.goto("/register");
  const openedAt = Date.now();
  // One box, named exactly by its words, and the link to them: nothing else asks or explains.
  await expect(page.getByTestId("agreement-consent")).toMatchAriaSnapshot(`
    - checkbox "I Agree with Terms & Conditions"
    - link "Terms & Conditions (opens in a new tab)":
      - /url: /terms
  `);
  await expect(page.getByRole("checkbox")).toHaveCount(1);
  await expect(agreeBox(page)).not.toBeChecked();

  // By keyboard the link is the stop after the box; opening it checks nothing.
  await agreeBox(page).focus();
  await page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");
  await expect(termsLink(page)).toBeFocused();
  const [terms] = await Promise.all([context.waitForEvent("page"), page.keyboard.press("Enter")]);
  await expect(terms.getByRole("heading", { level: 1 })).toHaveText("Terms & Conditions");
  await terms.close();
  await expect(agreeBox(page)).not.toBeChecked();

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

  // A press with the box empty stays here, says why under it, and moves to it: each time.
  for (let press = 1; press <= 2; press++) {
    await submit.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/register$/);
    await expect(emptyBoxMessage(page)).toHaveText("Check this box to continue.");
    await expect(agreeBox(page)).toBeFocused();
    await expect(agreeBox(page)).toHaveAttribute("aria-invalid", "true");
    await expect(agreeBox(page)).toHaveAccessibleDescription("Check this box to continue.");
  }

  // Space checks it and the message goes.
  await page.keyboard.press("Space");
  await expect(agreeBox(page)).toBeChecked();
  await expect(emptyBoxMessage(page)).toHaveCount(0);
  // The new account lands on the verification step (owner, 2026-12-05).
  await Promise.all([page.waitForURL(/\/verify-email\?next=%2Fprofile$/), submit.click()]);
  // Accepted with the account: the acceptance page has nothing to ask.
  await page.goto("/agreement/accept?next=/profile/settings");
  await expect(page).toHaveURL(/\/profile\/settings$/);
  await context.close();
});

test("a member who has not agreed to this version is asked once at sign-in, then goes on", async ({
  browser,
  baseURL,
}) => {
  const member = await makeMember();
  const context = await freshContext(browser, baseURL);
  const page = await context.newPage();
  await signIn(page, member, "/profile/favorites");
  await expect(page).toHaveURL(/\/agreement\/accept\?next=%2Fprofile%2Ffavorites/);
  const title = TELLS_EVERYONE ? "The Terms & Conditions were updated" : "Terms & Conditions";
  if (TELLS_EVERYONE) {
    // What changed comes first, then the same one control as at sign-up.
    await expect(page.locator("main")).toMatchAriaSnapshot(`
      - heading "The Terms & Conditions were updated" [level=1]
      - region "What changed":
        - heading "What changed" [level=2]
        - paragraph
    `);
    await expect(page.getByRole("region", { name: "What changed" })).toContainText(
      CURRENT.changeSummary!,
    );
  } else {
    await expect(page.locator("main")).toMatchAriaSnapshot(`
      - heading "Terms & Conditions" [level=1]
      - paragraph: To keep using your account, please agree to the Terms & Conditions.
    `);
  }
  await expect(page.locator("main")).toMatchAriaSnapshot(`
    - checkbox "I Agree with Terms & Conditions"
    - link "Terms & Conditions (opens in a new tab)":
      - /url: /terms
    - status
    - button "Continue"
    - button "Log out"
    - paragraph:
      - link "Delete my account instead"
  `);
  await expect(page.getByRole("checkbox")).toHaveCount(1);

  // The member's own pages wait for the answer; Settings (and deletion) never do.
  await page.goto("/profile/journal");
  await expect(page).toHaveURL(/\/agreement\/accept\?next=%2Fprofile%2Fjournal/);
  await page.goto("/profile/settings");
  await expect(page).toHaveURL(/\/profile\/settings$/);
  // Saving a favorite from a content page waits too: the button opens the page, then
  // comes back to this one (sections 29 and 36: nothing is kept before the consent).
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
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  await page.goto("/agreement/accept?next=/profile/favorites");

  await page.getByRole("button", { name: "Continue" }).click();
  await expect(emptyBoxMessage(page)).toHaveText("Check this box to continue.");
  await expect(agreeBox(page)).toBeFocused();

  await agreeBox(page).check();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByTestId("agreement-status")).toHaveText(
    "You agreed to the Terms & Conditions.",
  );
  await page.waitForURL("**/profile/favorites");

  // Once: signing in again goes straight on.
  await page.goto("/profile/journal");
  await expect(page).toHaveURL(/\/profile\/journal$/);
  await context.close();
});

test("a member who agreed to an earlier version is told what changed since", async ({
  browser,
  baseURL,
}) => {
  const newestMaterial = [CURRENT, ...AGREEMENT_EARLIER_VERSIONS].find((v) => v.material)!.version;
  const earlier = AGREEMENT_EARLIER_VERSIONS.map((v) => v.version);
  // Asked again only when a version since was material; told on Profile when none was.
  const asked = earlier.find((version) => version < newestMaterial);
  const told = earlier.find((version) => version >= newestMaterial);
  test.skip(!CURRENT.changeSummary, "this version says nothing of what changed");

  const member = await makeMember(asked ?? told);
  const context = await freshContext(browser, baseURL);
  const page = await context.newPage();
  await signIn(page, member);

  if (asked) {
    await expect(page).toHaveURL(/\/agreement\/accept\?next=%2Fprofile$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "The Terms & Conditions were updated",
    );
    await expect(page.getByRole("region", { name: "What changed" })).toContainText(
      CURRENT.changeSummary!,
    );
    await agreeBox(page).check();
    await page.getByRole("button", { name: "Continue" }).click();
    await page.waitForURL("**/profile");
    // Agreed: Profile has nothing more to tell.
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator(".vf-terms-notice")).toHaveCount(0);
  } else {
    // Not asked: a notice at the top of Profile, in a status region that says it.
    await expect(page).toHaveURL(/\/profile$/);
    const notice = page.locator(".vf-terms-notice");
    await expect(notice).toHaveRole("status");
    await expect(notice).toMatchAriaSnapshot(`
      - region "The Terms & Conditions were updated":
        - heading "The Terms & Conditions were updated" [level=2]
        - link "Read the Terms & Conditions":
          - /url: /terms
        - button "OK"
    `);
    await expect(notice).toContainText(CURRENT.changeSummary!);
    // Once: OK closes it, leaves focus on the page's heading, and it does not come back.
    await notice.getByRole("button", { name: "OK" }).click();
    await expect(notice).toBeEmpty();
    await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
    await page.reload();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.waitForTimeout(1000);
    await expect(notice).toBeEmpty();
  }
  await context.close();
});

test("the text's tables fit a narrow page in every language: nothing scrolls sideways", async ({
  browser,
  baseURL,
}) => {
  // 320 px is what 400% zoom leaves of a 1280 px window (WCAG 1.4.10).
  const context = await browser.newContext({
    baseURL: baseURL ?? "http://127.0.0.1",
    ignoreHTTPSErrors: true,
    viewport: { width: 320, height: 640 },
  });
  const page = await context.newPage();
  for (const locale of SUPPORTED_LOCALES) {
    await context.addCookies([{ name: "vf_locale", value: locale, url: baseURL! }]);
    await page.goto("/privacy");
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    const tables = page.locator(".vf-agreement-table");
    expect(await tables.count(), locale).toBeGreaterThan(0);
    const beyond = await tables.evaluateAll((all) =>
      all.filter((one) => one.scrollWidth > one.clientWidth).map((one) => one.textContent),
    );
    expect(beyond, locale).toEqual([]);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
      locale,
    ).toBe(0);
  }
  await context.close();
});
