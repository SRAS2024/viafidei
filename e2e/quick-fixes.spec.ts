import { expect, test, type Page } from "@playwright/test";

// The 2026-11-28 corrections, read the way VoiceOver reads them: the in-page links atop
// the Rosary and Divine Mercy Chaplet guides (each moves focus to what it names), the
// Divine Mercy Novena's days (the intention set apart from the prayers, a link to the
// day's authorized text beside each), the Confession guide's optional closing words, the
// sacraments' own preparation, Blessed Franciszka Siedliska and the privacy contact.
// A page with nothing published on it (a database without the curated content) is skipped.

async function open(page: Page, path: string, opts: { textScale?: number } = {}) {
  if (opts.textScale) {
    const scale = opts.textScale;
    await page.addInitScript((s) => {
      const set = () =>
        document.documentElement && (document.documentElement.style.fontSize = `${s}%`);
      set();
      document.addEventListener("DOMContentLoaded", set);
    }, scale);
  }
  const response = await page.goto(path);
  test.skip((response?.status() ?? 500) >= 400, "not published here");
  const title = await page.locator("h1").first().textContent();
  test.skip(/not found/i.test(title ?? ""), "not published here");
}

const focusedId = (page: Page) => page.evaluate(() => document.activeElement?.id ?? "");
const focusedName = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    return el?.getAttribute("aria-label") ?? el?.textContent?.trim() ?? "";
  });

test.describe("in-page links atop the long prayer guides", () => {
  test("the Rosary guide links to its instructions, prayers, mysteries and pray-along", async ({
    page,
  }) => {
    await open(page, "/guides/how-to-pray-the-rosary");
    const nav = page.getByRole("navigation", { name: "On this page" });
    await expect(nav).toMatchAriaSnapshot(`
      - navigation "On this page":
        - list:
          - listitem:
            - link "Instructions"
          - listitem:
            - link "Prayer texts"
          - listitem:
            - link "Mysteries"
          - listitem:
            - link "Pray along"
    `);
    for (const link of await nav.getByRole("link").all()) {
      const box = await link.boundingBox();
      expect(box!.height).toBeGreaterThanOrEqual(44);
      expect(box!.width).toBeGreaterThanOrEqual(44);
    }
    await nav.getByRole("link", { name: "Instructions" }).click();
    expect(await focusedId(page)).toBe("guide-steps");
    await expect(page).toHaveURL(/#guide-steps$/);
    await nav.getByRole("link", { name: "Prayer texts" }).click();
    expect(await focusedId(page)).toBe("guide-prayers");
    await nav.getByRole("link", { name: "Mysteries" }).click();
    expect(await focusedId(page)).toBe("rosary-mysteries");
    await expect(page.locator("#rosary-mysteries")).toBeInViewport();
    // The mysteries' own pray-along button, ready to be pressed.
    await expect(page.locator("#rosary-pray-along button").first()).toBeVisible();
    await nav.getByRole("link", { name: "Pray along" }).click();
    expect(await focusedName(page)).toMatch(/^Pray along: The Holy Rosary/);
    // Every section and accordion is still there.
    await expect(page.getByRole("heading", { level: 2, name: "Steps" })).toBeVisible();
    await expect(
      page.getByRole("heading", { level: 2, name: "The Mysteries of the Rosary" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { level: 2, name: "Prayers of this guide" }),
    ).toBeVisible();
    expect(await page.locator(".vf-prayer-list .vf-disclosure").count()).toBeGreaterThan(0);
  });

  test("the Divine Mercy Chaplet guide links to its parts and its pray-along button", async ({
    page,
  }) => {
    await open(page, "/guides/how-to-pray-the-divine-mercy-chaplet");
    const nav = page.getByRole("navigation", { name: "On this page" });
    await expect(nav).toMatchAriaSnapshot(`
      - navigation "On this page":
        - list:
          - listitem:
            - link "Instructions"
          - listitem:
            - link "Prayer texts"
          - listitem:
            - link "Pray along"
    `);
    await nav.getByRole("link", { name: "Prayer texts" }).click();
    expect(await focusedId(page)).toBe("guide-prayers");
    await nav.getByRole("link", { name: "Pray along" }).click();
    expect(await focusedName(page)).toBe("Pray along: How to Pray the Divine Mercy Chaplet");
  });

  test("other guides have no such links", async ({ page }) => {
    await open(page, "/guides/how-to-go-to-confession");
    await expect(page.getByRole("navigation", { name: "On this page" })).toHaveCount(0);
  });

  test("at 200% text on a phone the links wrap and nothing scrolls sideways", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await open(page, "/guides/how-to-pray-the-rosary", { textScale: 200 });
    const nav = page.getByRole("navigation", { name: "On this page" });
    await expect(nav.getByRole("link")).toHaveCount(4);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test("the links are in the reader's language", async ({ page, context }) => {
    await context.addCookies([{ name: "vf_locale", value: "es", url: "http://127.0.0.1:3100" }]);
    await open(page, "/guides/how-to-pray-the-rosary");
    const nav = page.getByRole("navigation", { name: "En esta página" });
    await expect(nav.getByRole("link", { name: "Instrucciones" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Misterios" })).toBeVisible();
  });
});

test.describe("Divine Mercy Novena", () => {
  test("each day links to its authorized text and sets its intention apart", async ({ page }) => {
    await open(page, "/novenas/divine-mercy-novena");
    const days = page.locator(".vf-disclosure-list").first();
    const link = days.getByRole("link", {
      name: "Authorized text, Day 1, on the Marian Fathers' website (opens in a new tab)",
    });
    // Beside the day while it is still closed.
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute(
      "href",
      "https://thedivinemercy.org/message/devotions/novena/firstday",
    );
    await expect(link).toHaveAttribute("target", "_blank");
    expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await expect(days.getByRole("link", { name: /^Authorized text, Day 9,/ })).toHaveAttribute(
      "href",
      "https://thedivinemercy.org/message/devotions/novena/ninthday",
    );
    const day1 = days.getByRole("button", { name: /Day 1\s*All mankind/ });
    await day1.click();
    await expect(day1).toHaveAttribute("aria-expanded", "true");
    const panel = page.locator(`#${await day1.getAttribute("aria-controls")}`);
    await expect(panel).toMatchAriaSnapshot(`
      - region "Intention":
        - heading "Intention" [level=3]
        - paragraph: All mankind, especially sinners
      - region "Prayers of the day":
        - heading "Prayers of the day" [level=3]
    `);
    await expect(panel).toContainText("Eternal Father");
    // The headings of the page are unchanged.
    expect(await page.locator("main h2").allTextContents()).toEqual([
      "Days",
      "Prayers of this novena",
      "Background",
    ]);
  });
});

test.describe("corrected texts", () => {
  test("the Confession guide offers the closing words", async ({ page }) => {
    await open(page, "/guides/how-to-go-to-confession");
    await expect(page.locator("main")).toContainText(
      "For these sins and all the sins of my life, I am truly sorry.",
    );
    await expect(page.locator("main")).toContainText("you may close with");
    await expect(page.locator("main")).not.toContainText("past life");
  });

  test("each sacrament says whom to ask", async ({ page }) => {
    await open(page, "/sacraments/anointing-of-the-sick");
    await expect(page.locator("main")).toContainText("Ask a parish priest");
    await expect(page.locator("main")).toContainText("call any Catholic priest at once");
    await open(page, "/sacraments/holy-orders");
    await expect(page.locator("main")).toContainText("diocesan vocation director");
    await open(page, "/sacraments/matrimony");
    await expect(page.locator("main")).toContainText("marriage preparation staff");
    await expect(page.locator("main")).toContainText(
      "though for a marriage with a non-Catholic the bishop can dispense from this",
    );
    await expect(page.locator("main")).not.toContainText("RCIA / OCIA office");
  });

  test("a sacrament's preparation is in the reader's language", async ({ page, context }) => {
    await context.addCookies([{ name: "vf_locale", value: "es", url: "http://127.0.0.1:3100" }]);
    await open(page, "/sacraments/anointing-of-the-sick");
    await expect(page.locator("main")).toContainText(
      "En peligro de muerte, llame enseguida a cualquier sacerdote católico",
    );
  });

  test("Blessed Franciszka Siedliska, in the editors' words", async ({ page }) => {
    await open(page, "/saints/saint-franciszka-siedliska");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Blessed Franciszka Siedliska",
    );
    await expect(page.locator("main")).toContainText("beatified her in Rome on 23 April 1989");
    await expect(page.locator("main")).toContainText(
      "she and a group of her sisters went to Chicago",
    );
    await expect(page.locator("main")).not.toContainText("Wikipedia");
  });

  test("the privacy page names the support address", async ({ page }) => {
    await open(page, "/privacy");
    await expect(page.locator("main")).toContainText("support@averentium.com");
    await expect(page.locator("main")).not.toContainText("notifications@viafidei.com");
  });
});
