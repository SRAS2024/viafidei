import { devices, expect, test, type APIRequestContext } from "@playwright/test";

// The Support page, the download page and the footer's links on the real server, read
// the way VoiceOver reads them: through the accessibility tree. Run in Chromium and, by
// name, in WebKit (E2E_WEBKIT=1 ... --project=webkit).

const APP_STORE = "https://apps.apple.com/app/id6843226456";
const GOOGLE_PLAY = "https://play.google.com/store/apps/details?id=com.averentium.viafidei";
const ANDROID_PHONE = devices["Pixel 5"].userAgent;

test.describe("Support", () => {
  test("names every field and control in the accessibility tree", async ({ page }) => {
    await page.goto("/support");
    await expect(page).toHaveTitle("Support · Via Fidei");
    await expect(page.locator("main")).toMatchAriaSnapshot(`
      - heading "Support" [level=1]
      - paragraph: Ask a question or tell us about a problem. Our support team answers by email.
      - text: Your name
      - textbox "Your name"
      - text: Your email address
      - textbox "Your email address"
      - text: Subject
      - textbox "Subject"
      - text: Message
      - textbox "Message"
      - button "Send request"
      - status
      - paragraph: Prefer to write from your own email?
      - link "support@averentium.com"
      - paragraph:
        - text: /Requests are answered by Via Fidei Support/
        - link "privacy policy"
        - text: .
    `);
  });

  test("shows the request number under a focused heading", async ({ page }) => {
    await page.route("**/api/support", (route) =>
      route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({ ok: true, outcome: "filed", number: "42" }),
      }),
    );
    await page.goto("/support");
    await page.getByLabel("Your name").fill("Emma Dawson");
    await page.getByLabel("Your email address").fill("emma@example.com");
    await page.getByLabel("Subject").fill("Audio");
    await page.getByLabel("Message").fill("The pray-along button is silent on my phone.");
    await page.getByRole("button", { name: "Send request" }).click();
    const heading = page.getByRole("heading", { name: "Thank you" });
    await expect(heading).toBeFocused({ timeout: 15_000 });
    await expect(page.locator("main")).toMatchAriaSnapshot(`
      - heading "Thank you" [level=2]
      - paragraph: Your request number is 42.
      - paragraph: Your request has reached our support team. We will reply by email.
      - link "Send another request"
    `);
  });

  test("a field's problem is said above it and the field takes the focus", async ({ page }) => {
    await page.goto("/support");
    await page.getByLabel("Your name").fill("Emma Dawson");
    await page.getByLabel("Your email address").fill("not an address");
    await page.getByRole("button", { name: "Send request" }).click();
    await expect(page.locator("main").getByRole("alert")).toHaveText(
      "Please type a valid email address.",
    );
    await expect(page.getByLabel("Your email address")).toBeFocused();
    await expect(page.getByLabel("Your email address")).toHaveAttribute("aria-invalid", "true");
  });

  test("a real request opens a ticket at Via Fidei's own desk at once", async ({ page }, info) => {
    // One real request per run: the connection's allowance is five an hour.
    test.skip(info.project.name !== "chromium", "sent once per run");
    // The server runs as production, which trusts only etviafidei.com as an Origin, and a
    // browser on 127.0.0.1 cannot be made to send that, so the copy of the form this page
    // was handed (its note, and what its script wrote) is posted from here with the
    // Origin it has in production. The page's own handling of the answer is the test
    // above.
    await page.goto("/support");
    const proof = page.locator('input[name="formProof"]');
    await expect(proof).toHaveCount(1);
    const formToken = await page.locator('input[name="formToken"]').inputValue();
    const formProof = await proof.inputValue();
    await page.waitForTimeout(5_500);
    const response = await page.request.post("/api/support", {
      headers: { origin: "https://etviafidei.com", accept: "application/json" },
      multipart: {
        name: "Emma Dawson",
        email: "emma@example.com",
        subject: "End-to-end check",
        message: "Sent by the browser tests.",
        formToken,
        formProof,
        homepage: "",
      },
    });
    expect(response.status()).toBe(201);
    expect(await response.json()).toEqual({
      ok: true,
      outcome: "filed",
      number: expect.stringMatching(/^V\d+$/),
    });
  });
});

test.describe("Footer", () => {
  test("lists Give, Support, Sources, Terms and Privacy in a named landmark, and keeps the copyright", async ({
    page,
  }) => {
    await page.goto("/support");
    await expect(page.locator("footer")).toMatchAriaSnapshot(`
      - navigation "Site information":
        - list:
          - listitem:
            - link "Give"
          - listitem:
            - link "Support"
          - listitem:
            - link "Sources"
          - listitem:
            - link "Terms"
          - listitem:
            - link "Privacy"
      - paragraph: /© \\d{4} Via Fidei\\. All rights reserved\\./
    `);
    const box = await page.locator("footer").getByRole("link", { name: "Support" }).boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  });
});

test.describe("Download", () => {
  // As a desktop, in every project: the mobile one is an Android phone, which is sent on.
  test.use({ userAgent: devices["Desktop Chrome"].userAgent });

  test("unfurls as the app icon and 'Download Via Fidei'", async ({ page }) => {
    await page.goto("/download");
    await expect(page).toHaveTitle("Download Via Fidei");
    const meta = (selector: string) => page.locator(selector).first().getAttribute("content");
    expect(await meta('meta[property="og:title"]')).toBe("Via Fidei");
    expect(await meta('meta[property="og:description"]')).toBe("The Way of Faith");
    expect(await meta('meta[name="twitter:title"]')).toBe("Via Fidei");
    expect(await meta('meta[name="twitter:card"]')).toBe("summary_large_image");
    expect(await meta('meta[property="og:image"]')).toMatch(
      /\/download\/via-fidei-share-card\.png\?v=\d+$/,
    );
    expect(await meta('meta[property="og:image:width"]')).toBe("1200");
    // Safari's banner is on the other pages, not on the one that is about the app.
    await expect(page.locator('meta[name="apple-itunes-app"]')).toHaveCount(0);
    await page.goto("/support");
    expect(await meta('meta[name="apple-itunes-app"]')).toBe("app-id=6843226456");
  });

  test("offers both stores, the App Store first", async ({ page }) => {
    await page.goto("/download");
    await expect(page.locator("main")).toMatchAriaSnapshot(`
      - heading "Download Via Fidei" [level=1]
      - paragraph: The Via Fidei app for iPhone, iPad and Android.
      - link "Download Via Fidei on the App Store":
        - /url: ${APP_STORE}
      - link "Get Via Fidei on Google Play":
        - /url: ${GOOGLE_PLAY}
      - link "Go to Via Fidei":
        - /url: /
    `);
  });
});

test.describe("The app badges", () => {
  test("are the last thing on the Home page, two links named in whole", async ({ page }) => {
    await page.goto("/");
    const badges = page.locator("main .vf-app-badge");
    await expect(badges).toHaveCount(2);
    await expect(badges.nth(0)).toHaveAccessibleName("Download on the App Store");
    await expect(badges.nth(1)).toHaveAccessibleName("Get it on Google Play");
    await expect(page.locator("main a").last()).toHaveAccessibleName("Get it on Google Play");
    for (const badge of await badges.all()) {
      const box = (await badge.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(44);
    }
  });

  test("lead a desktop to the store they name, and a preview to the card", async ({ request }) => {
    for (const [path, store] of [
      ["/download/ios", APP_STORE],
      ["/download/android", GOOGLE_PLAY],
    ] as const) {
      const desktop = await request.get(path, {
        headers: { "user-agent": devices["Desktop Safari"].userAgent },
        maxRedirects: 0,
      });
      expect(desktop.status()).toBe(302);
      expect(desktop.headers()["location"]).toBe(store);
      const preview = await request.get(path, {
        headers: { "user-agent": "facebookexternalhit/1.1 Facebot Twitterbot/1.0" },
      });
      expect(preview.status()).toBe(200);
      const html = await preview.text();
      expect(html).toContain('property="og:title" content="Via Fidei"');
      expect(html).toContain("/download/via-fidei-share-card.png");
    }
    expect((await request.get("/download/windows")).status()).toBe(404);
  });
});

test.describe("Download on a phone", () => {
  // Asked for without following the answer, so no test leaves for the store itself.
  const ask = (request: APIRequestContext, userAgent: string) =>
    request.get("/download", { headers: { "user-agent": userAgent }, maxRedirects: 0 });

  test("an Android phone goes straight to Google Play", async ({ request }) => {
    const answer = await ask(request, ANDROID_PHONE);
    expect(answer.status()).toBe(302);
    expect(answer.headers()["location"]).toBe(GOOGLE_PLAY);
    expect(answer.headers()["cache-control"]).toBe("private, no-store");
    expect(answer.headers()["vary"]).toBe("User-Agent");
  });

  test("a link preview gets the page, even one that calls itself an Android phone", async ({
    request,
  }) => {
    for (const agent of [`${ANDROID_PHONE} (compatible; Googlebot/2.1)`, "WhatsApp/2.24 A"]) {
      const answer = await ask(request, agent);
      expect(answer.status()).toBe(200);
      expect(await answer.text()).toContain('property="og:title" content="Via Fidei"');
    }
  });

  test("an iPhone goes straight to the App Store", async ({ request }) => {
    const answer = await ask(request, devices["iPhone 13"].userAgent);
    expect(answer.status()).toBe(302);
    expect(answer.headers()["location"]).toBe(APP_STORE);
  });
});
