import { expect, test, type Page, type Route } from "@playwright/test";

// The pray-along player's behaviour around a prayer, in a real browser (owner's item 26):
// the audio follows the prayer language the reader chooses mid-prayer; a prayer that
// cannot go on says why, on screen and to VoiceOver, and its megaphone goes on from the
// line that failed; a prayer started in another tab pauses this one; and the state shown
// beside the buttons never pushes the page sideways at 320px. Playlists are answered here
// with the site's own silent clips, each with its own query so each line is its own
// request: the player and the page are exercised without the voice engine.

const LINE = "/audio/silence-300.m4a";

type Item =
  | { type: "clip"; url: string; ready: boolean; part?: number }
  | { type: "pause"; ms: number };

/** A playlist of `n` lines in one language ("en" or "la"), each line its own part. */
function lines(lang: string, n: number): Item[] {
  const items: Item[] = [];
  for (let i = 1; i <= n; i++) {
    if (i > 1) items.push({ type: "pause", ms: 300 });
    items.push({ type: "clip", url: `${LINE}?${lang}=${i}`, ready: true, part: i - 1 });
  }
  return items;
}

/** Answers /api/pray-along by the prayer language asked for; returns the asks' languages. */
async function stubPlaylists(page: Page, byLanguage: Record<string, Item[]>) {
  const asked: string[] = [];
  await page.route("**/api/pray-along?**", async (route: Route) => {
    const chosen = new URL(route.request().url()).searchParams.get("chosen") ?? "";
    asked.push(chosen);
    const items = byLanguage[chosen] ?? byLanguage[""]!;
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ title: "Hail Mary", lang: chosen || "en", voice: "female", items }),
    });
  });
  return asked;
}

/** The lines the page asked the server for, in order ("en=3", "la=1"…). */
function watchLines(page: Page): string[] {
  const fetched: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname === LINE && url.search) fetched.push(url.search.slice(1));
  });
  return fetched;
}

async function open(page: Page, path: string) {
  const response = await page.goto(path);
  test.skip((response?.status() ?? 500) >= 400, "not published here");
  const title = await page.locator("h1").first().textContent();
  test.skip(/not found/i.test(title ?? ""), "not published here");
}

const status = (page: Page) => page.locator(".vf-pray-along [role='status']").first();
const note = (page: Page) => page.locator(".vf-pray-along-note").first();

test.describe("pray along: the prayer as the page shows it", () => {
  test("changing to Latin mid-prayer goes on in Latin, at the line it was saying", async ({
    page,
  }) => {
    const asked = await stubPlaylists(page, { "": lines("en", 60), la: lines("la", 60) });
    const fetched = watchLines(page);
    await open(page, "/prayers/hail-mary");
    const latin = page.getByRole("button", { name: "Latin", exact: true });
    test.skip((await latin.count()) === 0, "this Hail Mary has no Latin here");
    await page.getByRole("button", { name: /^Pray along: / }).click();
    await expect(status(page)).toHaveText("Praying along.", { timeout: 15_000 });
    await expect.poll(() => fetched.filter((f) => f.startsWith("en=")).length).toBeGreaterThan(3);
    const before = fetched.filter((f) => f.startsWith("en=")).length;
    await latin.click();
    await expect.poll(() => asked).toContain("la");
    // It goes on in Latin at the line it was saying (the player fetches two lines ahead,
    // so the line being said is at most two behind the last one fetched), not the first.
    await expect.poll(() => fetched.filter((f) => f.startsWith("la=")).length).toBeGreaterThan(0);
    const firstLatin = Number(fetched.find((f) => f.startsWith("la="))!.slice(3));
    expect(firstLatin).toBeGreaterThan(1);
    expect(firstLatin).toBeGreaterThanOrEqual(before - 2);
    await expect(status(page)).toHaveText("Praying along.");
    // No English is asked for after the change.
    const atChange = fetched.findIndex((f) => f.startsWith("la="));
    expect(fetched.slice(atChange).every((f) => f.startsWith("la="))).toBe(true);
    await page.getByRole("button", { name: /^Stop praying along: / }).click();
  });

  test("a line that will not load stops the prayer with a message, and the megaphone goes on from it", async ({
    page,
  }) => {
    await stubPlaylists(page, { "": lines("en", 6) });
    const fetched = watchLines(page);
    // The fourth line will not load.
    await page.route(`**${LINE}?en=4`, (route) => route.fulfill({ status: 500, body: "" }));
    await open(page, "/prayers/hail-mary");
    const megaphone = page.getByRole("button", { name: /^Pray along: / });
    await megaphone.focus();
    await page.keyboard.press("Enter");
    await expect(status(page)).toHaveText(
      "The audio could not be played. Press “Resume praying along” to go on from where it stopped.",
      { timeout: 30_000 },
    );
    // Shown for the eye, hidden from VoiceOver (which heard it in the status region);
    // the eye sees the megaphone, not the name VoiceOver reads.
    await expect(note(page)).toHaveText(
      "The audio could not be played. Press the megaphone to go on from where it stopped.",
    );
    await expect(note(page)).toHaveAttribute("aria-hidden", "true");
    // Focus stays on the megaphone, now named for going on.
    const resume = page.getByRole("button", { name: /^Resume praying along: / });
    await expect(resume).toBeFocused();
    expect(fetched).toContain("en=3");
    // The line loads now; pressing goes on from it, not from the first line.
    await page.unroute(`**${LINE}?en=4`);
    const pressedAt = fetched.length;
    await page.keyboard.press("Enter");
    await expect(status(page)).toHaveText("Finished.", { timeout: 20_000 });
    // From the fourth line on (the player also fetches the two lines after the one it
    // plays, so those requests may come first), and none of the first three again.
    const after = fetched.slice(pressedAt);
    expect(after).toContain("en=4");
    for (const earlier of ["en=1", "en=2", "en=3"]) expect(after).not.toContain(earlier);
    await expect(page.getByRole("button", { name: /^Pray along: / })).toBeFocused();
  });

  test("a prayer started in another tab pauses this one, which can be resumed", async ({
    context,
  }) => {
    const first = await context.newPage();
    const second = await context.newPage();
    for (const page of [first, second]) await stubPlaylists(page, { "": lines("en", 60) });
    await open(first, "/prayers/hail-mary");
    await first.getByRole("button", { name: /^Pray along: / }).click();
    await expect(status(first)).toHaveText("Praying along.", { timeout: 15_000 });
    await open(second, "/prayers/hail-mary");
    await second.getByRole("button", { name: /^Pray along: / }).click();
    await expect(status(second)).toHaveText("Praying along.", { timeout: 15_000 });
    // Only one prayer is heard: the first tab's is paused, and offers to resume.
    await expect(status(first)).toHaveText("Paused.");
    await expect(first.getByRole("button", { name: /^Resume praying along: / })).toBeVisible();
    await second.getByRole("button", { name: /^Stop praying along: / }).click();
  });
});

test.describe("pray along: the state on screen", () => {
  test("says 'Preparing the audio…' on screen while a playlist is slow, never at once", async ({
    page,
  }) => {
    await page.route("**/api/pray-along?**", async (route: Route) => {
      await new Promise((resolve) => setTimeout(resolve, 2_500));
      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify({ title: "Hail Mary", items: lines("en", 2) }),
      });
    });
    await open(page, "/prayers/hail-mary");
    await page.getByRole("button", { name: /^Pray along: / }).click();
    await expect(status(page)).toHaveText("Preparing the audio…");
    await expect(note(page)).toHaveText("Preparing the audio…", { timeout: 5_000 });
    await expect(status(page)).toHaveText("Finished.", { timeout: 20_000 });
  });

  // While a prayer is under way its head holds the megaphone, Stop and the speed. At 320px
  // with 200% text they are wider than the column: a novena day's ran 36px past it, and the
  // speed was cut off, as it prayed (only a shown message let the row wrap).
  for (const [path, head, unfold] of [
    ["/novenas/divine-mercy-novena", ".vf-disclosure-head", ".vf-disclosure-trigger"],
    ["/guides/how-to-pray-the-rosary", ".vf-mysteries-head", null],
  ] as const) {
    test(`keeps ${path} within 320px at 200% text while it prays`, async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 720 });
      await page.addInitScript(() => {
        document.addEventListener("DOMContentLoaded", () => {
          document.documentElement.style.fontSize = "200%";
        });
      });
      // The playlist takes a moment, so the head is measured while it is being prepared
      // too (before any message shows), then while it prays, then paused.
      await page.route("**/api/pray-along?**", async (route: Route) => {
        await new Promise((resolve) => setTimeout(resolve, 1_500));
        await route.fulfill({
          contentType: "application/json",
          body: JSON.stringify({ title: "Day 1", items: lines("en", 60) }),
        });
      });
      await open(page, path);
      if (unfold) await page.locator(unfold).first().click();
      const row = page.locator(head).first();
      const within = async (state: string) => {
        const sideways = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(sideways, `${state}: page scrolls sideways`).toBeLessThanOrEqual(0);
        for (const button of await row.locator(".vf-pray-along button").all()) {
          const box = (await button.boundingBox())!;
          expect(
            box.x,
            `${state}: ${await button.getAttribute("aria-label")}`,
          ).toBeGreaterThanOrEqual(0);
          expect(
            box.x + box.width,
            `${state}: ${await button.getAttribute("aria-label")}`,
          ).toBeLessThanOrEqual(320);
        }
      };
      await row
        .getByRole("button", { name: /^Pray along: / })
        .first()
        .click();
      const said = row.locator("[role='status']").first();
      await expect(said).toHaveText("Preparing the audio…");
      await within("preparing");
      await expect(said).toHaveText("Praying along.", { timeout: 15_000 });
      await expect(row.getByRole("button", { name: /^Speed / })).toBeVisible();
      await within("praying");
      await row.getByRole("button", { name: /^Pause praying along: / }).click();
      await expect(said).toHaveText("Paused.");
      await within("paused");
      await row.getByRole("button", { name: /^Stop praying along: / }).click();
    });
  }

  for (const path of ["/prayers/hail-mary", "/novenas/divine-mercy-novena"]) {
    test(`keeps ${path} within 320px while a long message is shown`, async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 720 });
      await page.route("**/api/pray-along?**", (route: Route) =>
        route.fulfill({
          contentType: "application/json",
          body: JSON.stringify({
            title: "Hail Mary",
            items: [
              { type: "clip", url: `${LINE}?x=1`, ready: true, part: 0 },
              {
                type: "clip",
                url: "/api/pray-along/clip/" + "0".repeat(40),
                ready: false,
                missing: true,
                part: 1,
              },
            ],
          }),
        }),
      );
      await open(page, path);
      if (path.startsWith("/novenas/")) {
        await page.locator(".vf-disclosure-trigger").first().click();
      }
      const megaphone = page.getByRole("button", { name: /^Pray along: / }).first();
      await megaphone.click();
      await expect(note(page)).toHaveText(
        "This prayer cannot be prayed aloud, because part of its audio could not be made.",
      );
      const sideways = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(sideways).toBeLessThanOrEqual(0);
      // The message stays inside the viewport, under or beside the megaphone.
      const box = await note(page).boundingBox();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(320);
    });
  }
});
