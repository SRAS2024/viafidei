import { expect, test, type Page } from "@playwright/test";

// The Give page on the real server, read the way VoiceOver reads it: through the
// accessibility tree. Stripe is stubbed twice over: Stripe.js is replaced by a small
// stand-in served for https://js.stripe.com/v3/, and the page's own /api/give/* calls are
// answered here, so no request reaches Stripe and no payment can be made. Run in Chromium
// and, by name, in WebKit (E2E_WEBKIT=1 ... --project=webkit).

const STRIPE_STUB = `
(() => {
  window.__stripe = {
    updates: [],
    created: [],
    wallets: window.__walletsAvailable ?? null,
    paymentMethodType: window.__paymentMethodType ?? "card",
  };
  window.Stripe = function Stripe(key, options) {
    window.__stripe.key = key;
    window.__stripe.locale = options && options.locale;
    return {
      elements(opts) {
        window.__stripe.amount = opts.amount;
        window.__stripe.elementsOptions = opts;
        return {
          update(next) { window.__stripe.updates.push(next.amount); window.__stripe.amount = next.amount; },
          async submit() { return {}; },
          create(type, createOptions) {
            if (type === "expressCheckout" && window.__expressCheckoutThrows) {
              throw new Error("IntegrationError: the wallet buttons cannot be drawn here");
            }
            window.__stripe.created.push({ type, options: createOptions });
            const handlers = {};
            return {
              on(name, handler) { handlers[name] = handler; },
              mount(target) {
                if (type === "payment") {
                  target.innerHTML = '<label for="stub-card">Card number</label><input id="stub-card" autocomplete="cc-number">';
                  setTimeout(() => handlers.ready && handlers.ready({}), 0);
                } else {
                  target.innerHTML = '<button type="button" id="stub-wallet">Support with Apple Pay</button>';
                  setTimeout(() => handlers.ready && handlers.ready({ availablePaymentMethods: window.__stripe.wallets }), 0);
                }
              },
              destroy() {},
            };
          },
        };
      },
      async createPaymentMethod() {
        return { paymentMethod: { id: "pm_e2eStubOnly0001", type: window.__stripe.paymentMethodType } };
      },
      async handleNextAction() { return {}; },
      async createRadarSession() { return { radarSession: { id: "rse_e2eStub" } }; },
    };
  };
})();
`;

async function stubStripe(page: Page, options: { delayMs?: number } = {}) {
  await page.route("https://js.stripe.com/**", async (route) => {
    if (options.delayMs) await new Promise((resolve) => setTimeout(resolve, options.delayMs));
    await route.fulfill({ status: 200, contentType: "application/javascript", body: STRIPE_STUB });
  });
}

async function openGive(page: Page, path = "/give") {
  await stubStripe(page);
  await page.goto(path);
  await expect(page.getByLabel("Card number")).toBeVisible({ timeout: 15_000 });
}

/** Console lines saying the page's security policy refused something. */
function watchPolicyRefusals(page: Page): string[] {
  const refusals: string[] = [];
  page.on("console", (message) => {
    if (/Content Security Policy|Refused to load/i.test(message.text())) {
      refusals.push(message.text());
    }
  });
  return refusals;
}

const SOMETHING_WENT_WRONG = "Something went wrong. Please reload the page and try again.";

test.describe("Give", () => {
  test("names every control, and the fee line starts on", async ({ page }) => {
    await openGive(page);
    await expect(page).toHaveTitle("Give · Via Fidei");
    await expect(page.locator("main")).toMatchAriaSnapshot(`
      - heading "Support our mission" [level=1]
      - paragraph: We thank you for considering supporting our mission. Via Fidei is a free resource for people and thus only funded by donations.
      - group "Choose an amount in US dollars":
        - radio "$10.00"
        - radio "$25.00" [checked]
        - radio "$50.00"
        - radio "$100.00"
        - radio "Other amount"
        - paragraph: Any amount from $1.00 to $10,000.00.
      - paragraph:
        - text: Card processing fees are automatically added to your gift so Via Fidei receives the full amount.
        - button "Remove"
      - checkbox "Add $1.13 so Via Fidei receives your full $25.00" [checked]
      - paragraph: "Total: $26.13"
      - text: Email for your receipt (optional)
      - textbox "Email for your receipt (optional)"
      - paragraph: Stripe sends the receipt to this address. Via Fidei does not keep it.
      - region "Or pay by card":
        - heading "Or pay by card" [level=2]
        - 'img "Accepted cards: Visa, Mastercard, American Express, Discover, Diners Club, JCB and UnionPay"'
        - text: Card number
        - textbox "Card number"
      - button "Give $26.13"
      - status
    `);
    // The owner (2026-12-05): no "processed securely by Stripe" line, and no small print at
    // all under the form, so the form's live status is the last thing on the page.
    await expect(page.locator("main .vf-account-note")).toHaveCount(0);
    await expect(page.locator("main")).not.toContainText("processed securely");
    await expect(page.locator("main")).not.toContainText("never sees your card");
  });

  test("one tap removes the fee line; the total is announced and handed to the wallet sheet", async ({
    page,
  }) => {
    await openGive(page);
    const total = page.locator(".vf-give-total");
    await expect(total).toHaveAttribute("aria-live", "polite");
    await page.getByRole("checkbox", { name: /Add \$1\.13/ }).uncheck();
    await expect(total).toHaveText("Total: $25.00");
    await expect(page.getByRole("button", { name: "Give $25.00" })).toBeVisible();
    await page.getByRole("radio", { name: "$10.00" }).check();
    await expect(
      page.getByRole("checkbox", { name: "Add $0.68 so Via Fidei receives your full $10.00" }),
    ).not.toBeChecked();
    await page.getByRole("checkbox", { name: /Add \$0\.68/ }).check();
    await expect(total).toHaveText("Total: $10.68");
    const updates = await page.evaluate(
      () => (window as unknown as { __stripe: { updates: number[] } }).__stripe.updates,
    );
    expect(updates).toContain(2500);
    expect(updates[updates.length - 1]).toBe(1068);
  });

  test("the notice's Remove button takes the fee off and hands the focus to the fee line", async ({
    page,
  }) => {
    await openGive(page);
    const remove = page.getByRole("button", { name: "Remove" });
    await expect(remove).toHaveAccessibleDescription(
      "Card processing fees are automatically added to your gift so Via Fidei receives the full amount.",
    );
    await remove.click();
    const fee = page.getByRole("checkbox", {
      name: "Add $1.13 so Via Fidei receives your full $25.00",
    });
    await expect(fee).not.toBeChecked();
    await expect(fee).toBeFocused();
    await expect(page.locator(".vf-give-total")).toHaveText("Total: $25.00");
    await expect(page.getByRole("button", { name: "Remove" })).toHaveCount(0);
    await fee.check();
    await expect(page.getByRole("button", { name: "Remove" })).toBeVisible();
    await expect(page.locator(".vf-give-total")).toHaveText("Total: $26.13");
  });

  test("while a typed amount is unfinished the fee line names no amount", async ({ page }) => {
    await openGive(page);
    await page.getByRole("radio", { name: "Other amount" }).check();
    await expect(
      page.getByRole("checkbox", { name: "Add the card fee so Via Fidei receives your full gift" }),
    ).toBeChecked();
    await page.getByLabel("Other amount, in US dollars").fill("10");
    await expect(
      page.getByRole("checkbox", { name: "Add $0.68 so Via Fidei receives your full $10.00" }),
    ).toBeChecked();
    await page.getByLabel("Other amount, in US dollars").fill("10.");
    await expect(
      page.getByRole("checkbox", { name: "Add the card fee so Via Fidei receives your full gift" }),
    ).toBeVisible();
  });

  test("an amount out of range is said above the form and its field takes the focus", async ({
    page,
  }) => {
    let called = false;
    await page.route("**/api/give/intent", (route) => {
      called = true;
      return route.abort();
    });
    await openGive(page);
    await page.getByRole("radio", { name: "Other amount" }).check();
    const other = page.getByLabel("Other amount, in US dollars");
    await expect(other).toBeFocused();
    await other.fill("0.50");
    await page.getByRole("button", { name: /^Give/ }).click();
    await expect(page.locator("main").getByRole("alert")).toHaveText(
      "Please choose an amount from $1.00 to $10,000.00.",
    );
    await expect(other).toBeFocused();
    await expect(other).toHaveAttribute("aria-invalid", "true");
    expect(called).toBe(false);
  });

  test("a decline is one generic sentence", async ({ page }) => {
    let sent: Record<string, unknown> = {};
    await page.route("**/api/give/intent", async (route) => {
      sent = route.request().postDataJSON() as Record<string, unknown>;
      await route.fulfill({
        status: 402,
        contentType: "application/json",
        body: JSON.stringify({ ok: false, outcome: "declined", formToken: "v1.x" }),
      });
    });
    await openGive(page);
    await page.getByLabel("Email for your receipt (optional)").fill("emma@example.com");
    await page.getByRole("button", { name: "Give $26.13" }).click();
    await expect(page.locator("main").getByRole("alert")).toHaveText(
      "Your payment did not go through. Please check your details or use another card.",
      { timeout: 15_000 },
    );
    expect(sent).toMatchObject({
      giftCents: 2500,
      coverFee: true,
      email: "emma@example.com",
      paymentMethod: "pm_e2eStubOnly0001",
      radarSession: "rse_e2eStub",
      website: "",
    });
    expect(typeof sent.formToken).toBe("string");
    expect(typeof sent.formProof).toBe("string");
  });

  test("a gift that went through lands on the thank-you page, its heading focused", async ({
    page,
  }) => {
    await page.route("**/api/give/intent", (route) =>
      route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          outcome: "succeeded",
          donationId: "00000000-0000-4000-8000-000000000000",
        }),
      }),
    );
    await openGive(page);
    await page.getByRole("button", { name: "Give $26.13" }).click();
    await page.waitForURL(/\/give\/thank-you\?gift=00000000-0000-4000-8000-000000000000/, {
      timeout: 15_000,
    });
    // The server asks Stripe itself; a gift it has no record of is never called a success.
    const heading = page.getByRole("heading", { level: 1 });
    await expect(heading).toBeFocused();
    await expect(page.locator("main")).toMatchAriaSnapshot(`
      - heading "Give" [level=1]
      - paragraph: /This gift could not be confirmed/
      - link "Back to the Give page"
      - link "Go to the home page"
    `);
  });

  test("shows the wallet buttons as a named group when the device has a wallet", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      (window as unknown as { __walletsAvailable: unknown }).__walletsAvailable = {
        applePay: true,
      };
    });
    await openGive(page);
    await expect(page.getByRole("group", { name: "Apple Pay or Google Pay" })).toBeVisible();
  });

  test("Stripe.js is asked for cards only: no Link, Bank, Klarna or other tab", async ({
    page,
  }) => {
    await openGive(page);
    const seen = await page.evaluate(() => {
      const stub = (
        window as unknown as {
          __stripe: {
            elementsOptions: Record<string, unknown>;
            created: { type: string; options: Record<string, unknown> }[];
          };
        }
      ).__stripe;
      return { elements: stub.elementsOptions, created: stub.created };
    });
    expect(seen.elements).toMatchObject({
      mode: "payment",
      amount: 2613,
      currency: "usd",
      paymentMethodCreation: "manual",
      paymentMethodTypes: ["card"],
    });
    expect(seen.created.map((entry) => entry.type)).toEqual(["expressCheckout", "payment"]);
    expect(seen.created[0].options).toMatchObject({
      buttonType: { applePay: "support", googlePay: "plain" },
      paymentMethods: {
        applePay: "auto",
        googlePay: "auto",
        link: "never",
        paypal: "never",
        amazonPay: "never",
        klarna: "never",
      },
    });
    expect(seen.created[1].options).toEqual({
      layout: "tabs",
      paymentMethodOrder: ["card"],
      wallets: { applePay: "never", googlePay: "never", link: "never" },
    });
  });

  test("a PaymentMethod that is not a card is never sent to the server", async ({ page }) => {
    let called = false;
    await page.route("**/api/give/intent", (route) => {
      called = true;
      return route.abort();
    });
    await page.addInitScript(() => {
      (window as unknown as { __paymentMethodType: string }).__paymentMethodType = "link";
    });
    await openGive(page);
    await page.getByRole("button", { name: "Give $26.13" }).click();
    await expect(page.locator("main").getByRole("alert")).toHaveText(
      "Your payment did not go through. Please check your details or use another card.",
      { timeout: 15_000 },
    );
    expect(called).toBe(false);
  });

  test("Link alone does not show the wallet group", async ({ page }) => {
    await page.addInitScript(() => {
      (window as unknown as { __walletsAvailable: unknown }).__walletsAvailable = { link: true };
    });
    await openGive(page);
    await expect(page.getByRole("group", { name: "Apple Pay or Google Pay" })).toBeHidden();
  });

  test("Stripe may load on /give only", async ({ request }) => {
    const give = await request.get("/give");
    expect(give.headers()["content-security-policy"]).toContain("https://js.stripe.com");
    expect(give.headers()["permissions-policy"]).toContain(
      'payment=(self "https://js.stripe.com")',
    );
    const home = await request.get("/");
    expect(home.headers()["content-security-policy"]).not.toContain("stripe");
    expect(home.headers()["permissions-policy"]).toContain("payment=()");
  });
});

// The owner, 2026-12-05: "Something went wrong. Please reload the page and try again." on
// /give with nothing wrong. Reached from another page by the footer's Give link (a Next.js
// <Link>), the page kept that page's security policy, which refuses Stripe.js. The page
// says that sentence only when no gift can be made.
test.describe("Give: no false alarm", () => {
  test("reached from another page by the footer's Give link, the form loads and nothing is refused", async ({
    page,
  }) => {
    const refusals = watchPolicyRefusals(page);
    await stubStripe(page);
    await page.goto("/support");
    const footer = page.getByRole("navigation", { name: "Site information" });
    await footer.getByRole("link", { name: "Give" }).click();
    await page.waitForURL(/\/give$/);
    await expect(page.getByLabel("Card number")).toBeVisible({ timeout: 15_000 });
    await expect(page.locator("main").getByRole("alert")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Give $26.13" })).not.toHaveAttribute(
      "aria-disabled",
    );
    expect(refusals).toEqual([]);
  });

  test("reached by a move inside the site all the same, the page loads itself afresh", async ({
    page,
  }) => {
    const refusals = watchPolicyRefusals(page);
    await stubStripe(page);
    await page.goto("/support");
    await page.waitForFunction(() => Boolean((window as unknown as WithRouter).next?.router));
    // What any <Link href="/give"> or router.push would do: a move that keeps the document.
    await page.evaluate(() => (window as unknown as WithRouter).next!.router!.push("/give"));
    await page.waitForURL(/\/give$/);
    await expect(page.getByLabel("Card number")).toBeVisible({ timeout: 15_000 });
    await expect(page.locator("main").getByRole("alert")).toHaveCount(0);
    // The document is now /give's own, with the policy that lets Stripe.js in.
    const loadedAt = await page.evaluate(
      () => (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming).name,
    );
    expect(new URL(loadedAt).pathname).toBe("/give");
    expect(refusals).toEqual([]);
  });

  test("a slow Stripe.js: the page waits, saying nothing but that the form is loading", async ({
    page,
  }) => {
    await stubStripe(page, { delayMs: 4_000 });
    await page.goto("/give");
    await expect(page.getByText("Loading the secure payment form…")).toBeVisible();
    await page.waitForTimeout(2_000);
    await expect(page.locator("main").getByRole("alert")).toHaveCount(0);
    await expect(page.getByLabel("Card number")).toBeVisible({ timeout: 15_000 });
    await expect(page.locator("main").getByRole("alert")).toHaveCount(0);
  });

  test("the wallet buttons cannot be drawn: their group stays hidden, the card form takes the gift", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      (window as unknown as { __expressCheckoutThrows: boolean }).__expressCheckoutThrows = true;
    });
    let sent = false;
    await page.route("**/api/give/intent", async (route) => {
      sent = true;
      await route.fulfill({
        status: 402,
        contentType: "application/json",
        body: JSON.stringify({ ok: false, outcome: "declined", formToken: "v1.x" }),
      });
    });
    await openGive(page);
    await expect(page.locator("main").getByRole("alert")).toHaveCount(0);
    await expect(page.getByRole("group", { name: "Apple Pay or Google Pay" })).toBeHidden();
    await page.getByRole("button", { name: "Give $26.13" }).click();
    await expect(page.locator("main").getByRole("alert")).toHaveText(
      "Your payment did not go through. Please check your details or use another card.",
      { timeout: 15_000 },
    );
    expect(sent).toBe(true);
  });

  test("Stripe.js cannot be reached: then, and only then, the page says so", async ({ page }) => {
    await page.route("https://js.stripe.com/**", (route) => route.abort());
    await page.goto("/give");
    await expect(page.locator("main").getByRole("alert")).toHaveText(SOMETHING_WENT_WRONG, {
      timeout: 15_000,
    });
    await expect(page.getByText("Loading the secure payment form…")).toHaveCount(0);
  });
});

type WithRouter = { next?: { router?: { push: (href: string) => void } } };

test.describe("the Give link", () => {
  test("is in the footer, and left out on a page the apps open", async ({ page, browserName }) => {
    await page.goto("/support");
    const footer = page.getByRole("navigation", { name: "Site information" });
    await expect(footer.getByRole("link", { name: "Give" })).toHaveAttribute("href", "/give");
    await page.goto("/support?app=1");
    await expect(footer.getByRole("link", { name: "Support" })).toBeVisible();
    await expect(footer.getByRole("link", { name: "Give" })).toHaveCount(0);
    // The marker stays for the rest of that browser session. (The production server marks
    // it Secure, which WebKit keeps only over https: checked in Chromium here.)
    if (browserName !== "webkit") {
      await page.goto("/privacy");
      await expect(footer.getByRole("link", { name: "Give" })).toHaveCount(0);
    }
  });
});
