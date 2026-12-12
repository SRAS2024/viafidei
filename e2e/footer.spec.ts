import { expect, test, type Page } from "@playwright/test";

// The footer's links on a phone, measured in a browser. The owner (2026-12-05): on an
// iPhone, Give, Support, Sources, Terms and Privacy share one line (a longer word had
// dropped to a second line). Each stays a 44px target with its whole focus ring in view,
// and nothing runs past the screen's edge at any width: enlarged text or a language with
// longer words wraps the row between links instead. Run in Chromium and, by name, in
// WebKit (E2E_WEBKIT=1 ... --project=webkit).

const ENGLISH = ["Give", "Support", "Sources", "Terms", "Privacy"];

type FooterLayout = {
  /** The links' words, one array per line. */
  rows: string[][];
  links: Array<{
    label: string;
    top: number;
    height: number;
    left: number;
    right: number;
    /** How many lines the link's own words take. */
    textLines: number;
  }>;
  /** How far the page scrolls sideways (0: not at all). */
  overflow: number;
  edge: number;
};

async function footerLayout(page: Page): Promise<FooterLayout> {
  await page.evaluate(() => document.fonts.ready);
  return page.evaluate(() => {
    const anchors = [...document.querySelectorAll<HTMLAnchorElement>("footer nav a")];
    const range = document.createRange();
    const links = anchors.map((a) => {
      const box = a.getBoundingClientRect();
      range.selectNodeContents(a);
      const textTops = new Set([...range.getClientRects()].map((rect) => Math.round(rect.top)));
      return {
        label: (a.textContent ?? "").trim(),
        top: Math.round(box.top),
        height: box.height,
        left: box.left,
        right: box.right,
        textLines: textTops.size,
      };
    });
    const tops = [...new Set(links.map((link) => link.top))].sort((a, b) => a - b);
    return {
      rows: tops.map((top) => links.filter((link) => link.top === top).map((link) => link.label)),
      links,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      edge: document.documentElement.clientWidth,
    };
  });
}

function expectOnScreen(layout: FooterLayout) {
  expect(layout.overflow).toBe(0);
  for (const link of layout.links) {
    expect(link.left, link.label).toBeGreaterThanOrEqual(0);
    expect(link.right, link.label).toBeLessThanOrEqual(layout.edge);
  }
}

// 320: the smallest iPhone, and any iPhone with Display Zoom. 375-430: iPhones. 768: a tablet.
for (const width of [320, 375, 390, 414, 430, 768]) {
  test.describe(`${width}px wide`, () => {
    test.use({ viewport: { width, height: 800 } });

    test("the five links share one line, each a 44px target on the screen", async ({ page }) => {
      await page.goto("/support");
      const layout = await footerLayout(page);
      expect(layout.rows).toEqual([ENGLISH]);
      for (const link of layout.links) {
        expect(link.height, link.label).toBeGreaterThanOrEqual(44);
        expect(link.textLines, link.label).toBe(1);
      }
      expectOnScreen(layout);
    });
  });
}

test.describe("320px wide", () => {
  test.use({ viewport: { width: 320, height: 800 } });

  test("each link's focus ring shows whole, inside the screen", async ({ page }) => {
    await page.goto("/support");
    const footer = page.getByRole("navigation", { name: "Site information" });
    for (const name of ENGLISH) {
      const link = footer.getByRole("link", { name, exact: true });
      await link.focus();
      const ring = await link.evaluate((a) => {
        const style = getComputedStyle(a);
        const box = a.getBoundingClientRect();
        const reach = parseFloat(style.outlineOffset) + parseFloat(style.outlineWidth);
        return {
          focusVisible: a.matches(":focus-visible"),
          style: style.outlineStyle,
          width: style.outlineWidth,
          left: box.left - reach,
          right: box.right + reach,
          edge: document.documentElement.clientWidth,
        };
      });
      expect(ring.focusVisible, name).toBe(true);
      expect(ring.style, name).toBe("solid");
      expect(ring.width, name).toBe("2px");
      expect(ring.left, name).toBeGreaterThanOrEqual(0);
      expect(ring.right, name).toBeLessThanOrEqual(ring.edge);
    }
  });

  test("at 200% text the row wraps between links and stays on the screen", async ({ page }) => {
    await page.addInitScript(() => {
      const enlarge = () =>
        document.documentElement && (document.documentElement.style.fontSize = "200%");
      enlarge();
      document.addEventListener("DOMContentLoaded", enlarge);
    });
    await page.goto("/support");
    const layout = await footerLayout(page);
    expect(layout.rows.flat()).toEqual(ENGLISH);
    for (const link of layout.links) {
      expect(link.height, link.label).toBeGreaterThanOrEqual(88);
      expect(link.textLines, link.label).toBe(1);
    }
    expectOnScreen(layout);
  });
});

// The longest words that still share one line on an iPhone.
for (const width of [375, 390, 414]) {
  test.describe(`${width}px wide in Polish and German`, () => {
    test.use({ viewport: { width, height: 800 } });

    test("the five links share one line", async ({ context, page, baseURL }) => {
      for (const [locale, words] of [
        ["pl", ["Wesprzyj", "Pomoc", "Źródła", "Regulamin", "Prywatność"]],
        ["de", ["Spenden", "Hilfe", "Quellen", "AGB", "Datenschutz"]],
      ] as const) {
        await context.addCookies([{ name: "vf_locale", value: locale, url: baseURL! }]);
        await page.goto("/support");
        const layout = await footerLayout(page);
        expect(layout.rows).toEqual([words]);
        expectOnScreen(layout);
      }
    });
  });
}

test.describe("390px wide in French", () => {
  test.use({ viewport: { width: 390, height: 800 } });

  test("longer words wrap the row between links, never off the screen", async ({
    context,
    page,
    baseURL,
  }) => {
    await context.addCookies([{ name: "vf_locale", value: "fr", url: baseURL! }]);
    await page.goto("/support");
    const layout = await footerLayout(page);
    expect(layout.rows.length).toBe(2);
    expect(layout.rows.flat()).toEqual([
      "Faire un don",
      "Assistance",
      "Sources",
      "Conditions",
      "Confidentialité",
    ]);
    for (const link of layout.links) {
      expect(link.height, link.label).toBeGreaterThanOrEqual(44);
      expect(link.textLines, link.label).toBe(1);
    }
    expectOnScreen(layout);
  });
});
