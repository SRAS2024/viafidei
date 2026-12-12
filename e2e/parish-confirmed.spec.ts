import { expect, test } from "@playwright/test";

// Only details confirmed against official sources reach a reader (parish-confirmed.ts).
// Needs a database with the release-2 parish fixtures (lanes/release-2.md):
//   - Blessed Trinity, Jacksonville, confirmed by 0160 (address, postal code, location, ...);
//   - Holy Faith, Gainesville, an unconfirmed OpenStreetMap row with a guessed street,
//     phone and website.
// Skipped when the fixture rows are absent, so the suite still runs on another database.

const CONFIRMED = "/parishes/blessed-trinity-catholic-church-jacksonville";
const UNCONFIRMED = "/parishes/holy-faith-catholic-church-gainesville";
const OSM_CREDIT = "Map data © OpenStreetMap contributors";

async function openOrSkip(page: import("@playwright/test").Page, path: string) {
  const response = await page.goto(path);
  test.skip(response?.status() === 404, `fixture ${path} is not in this database`);
  expect(response?.status()).toBe(200);
}

test.describe("parish pages show only confirmed details", () => {
  test("an unconfirmed parish shows its name, kind and town, and a Maps search", async ({
    page,
  }, testInfo) => {
    await openOrSkip(page, UNCONFIRMED);
    const main = page.locator("main");
    await expect(main.getByRole("heading", { level: 1 })).toHaveText("Holy Faith Catholic Church");
    await expect(main).toContainText("Parish");
    await expect(main).toContainText("Gainesville");
    const lookUp = main.getByRole("button", {
      name: "Look it up in Maps: Holy Faith Catholic Church",
    });
    await expect(lookUp).toBeVisible();
    await expect(lookUp).toHaveText(/Look it up in Maps/);
    // The button opens Maps in a new window: catch the address it asks for.
    await page.evaluate(() => {
      (window as unknown as { __opened: string[] }).__opened = [];
      window.open = ((url?: string | URL) => {
        (window as unknown as { __opened: string[] }).__opened.push(String(url));
        return null;
      }) as typeof window.open;
    });
    await lookUp.click();
    const opened = await page.evaluate(
      () => (window as unknown as { __opened: string[] }).__opened,
    );
    expect(opened).toHaveLength(1);
    expect(opened[0]).toMatch(
      /^https:\/\/(maps\.apple\.com\/\?q=|www\.google\.com\/maps\/search\/)/,
    );
    expect(decodeURIComponent(opened[0]!)).toContain("Holy Faith Catholic Church, Gainesville");
    // The guessed street, postal code, phone and website never reach the page.
    const html = await page.content();
    for (const withheld of ["747 NW 43rd Street", "32607", "(352) 555-0100", "example.invalid"]) {
      expect(html).not.toContain(withheld);
    }
    await expect(main.getByRole("button", { name: /Get directions/ })).toHaveCount(0);
    await expect(main.getByRole("link", { name: OSM_CREDIT })).toHaveAttribute(
      "href",
      "https://www.openstreetmap.org/copyright",
    );
    await testInfo.attach("aria-unconfirmed.yml", {
      body: await main.ariaSnapshot(),
      contentType: "text/yaml",
    });
  });

  test("Blessed Trinity, confirmed, shows its address and directions", async ({
    page,
  }, testInfo) => {
    await openOrSkip(page, CONFIRMED);
    const main = page.locator("main");
    await expect(main.getByRole("heading", { level: 1 })).toHaveText(
      "Blessed Trinity Catholic Church",
    );
    await expect(main).toContainText("10472 Beach Boulevard");
    await expect(main).toContainText("32246");
    await expect(main).toContainText("Jacksonville");
    await expect(main).toContainText("Parish");
    await expect(main.getByRole("button", { name: /^Look up / })).toHaveCount(0);
    await expect(
      main.getByRole("button", { name: "Get directions to Blessed Trinity Catholic Church" }),
    ).toBeVisible();
    await testInfo.attach("aria-confirmed.yml", {
      body: await main.ariaSnapshot(),
      contentType: "text/yaml",
    });
  });

  test("the directory credits OpenStreetMap and withholds unconfirmed streets", async ({
    page,
  }, testInfo) => {
    await page.goto("/parishes?q=Holy%20Faith");
    const main = page.locator("main");
    const card = main.getByRole("button", { name: /^Look up Holy Faith Catholic Church/ });
    await card
      .first()
      .waitFor({ timeout: 10_000 })
      .catch(() => undefined);
    test.skip((await card.count()) === 0, "fixture Holy Faith is not in this database");
    await expect(card.first()).toBeVisible();
    await expect(main).not.toContainText("747 NW 43rd Street");
    await expect(main.getByRole("link", { name: OSM_CREDIT })).toHaveAttribute(
      "href",
      "https://www.openstreetmap.org/copyright",
    );
    await testInfo.attach("aria-directory.yml", {
      body: await main.ariaSnapshot(),
      contentType: "text/yaml",
    });
  });
});
