import { expect, test, type Page, type Route } from "@playwright/test";

// On a slow line a page is opened and then given up before it has come: with Back, or for
// another address. What the reader chose last has to stand, and a page given up has to come
// when they return to it. scripts/webpack/router-lets-a-page-go-loader.js says what Next 15.5
// made of it. Safari's engine matters most here, because Safari refuses a page's requests for
// as long as it is on its way to another address:
// E2E_WEBKIT=1 npx playwright test e2e/slow-line.spec.ts --project=webkit

const LIST = "/saints";
const FIRST = "main a.vf-entry-link[href^='/saints/']";
const NEXT_PAGE = `${LIST}?page=2`;
const ELSEWHERE = "/prayers";

test.describe.configure({ timeout: 90_000 });

/** A page's address as the reader sees it, without what the router adds to its requests. */
const address = (url: URL) => {
  const query = new URLSearchParams(url.search);
  query.delete("_rsc");
  return url.pathname + (query.size > 0 ? `?${query}` : "");
};

/** The requests for one page, held at the door until told what becomes of them. */
async function slowLine(page: Page, path: string) {
  const held: Route[] = [];
  let broken = false;
  await page.route(
    (url) => address(url) === path,
    (route) => {
      const headers = route.request().headers();
      if (!headers["rsc"] || headers["next-router-prefetch"]) return route.fallback();
      if (broken) return route.abort("connectionfailed");
      held.push(route);
    },
  );
  const request = async (number: number) => {
    await expect
      .poll(() => held.length, { timeout: 15_000, message: `request ${number} for ${path}` })
      .toBeGreaterThanOrEqual(number);
    return held[number - 1]!;
  };
  return {
    asked: async (number: number) => void (await request(number)),
    fail: async (number: number) => (await request(number)).abort("connectionfailed"),
    failFromNowOn: async (number: number) => {
      broken = true;
      await (await request(number)).abort("connectionfailed");
    },
    answer: async (number: number) => {
      const route = await request(number);
      await route.fulfill({ response: await route.fetch() });
    },
  };
}

/** Until the router is at work: its first act is to ask for what the links on the page lead to. */
const routerAtWork = (page: Page) =>
  page.waitForFunction(() =>
    performance.getEntriesByType("resource").some((entry) => entry.name.includes("_rsc=")),
  );

/** The document the browser is on: a full page load makes another one. */
const documentOf = (page: Page) => page.evaluate(() => performance.timeOrigin);

/** Long enough for an answer to take effect, and for the router to ask once or twice more. */
const aWhile = (page: Page) => page.waitForTimeout(2_500);
/** Longer than the router goes on asking before it sends the browser there. */
const untilItGivesUp = (page: Page) => page.waitForTimeout(11_000);

/** The list, with the first saint's link made ready by Next: its press moves the address at once. */
async function openTheList(page: Page) {
  await page.goto(LIST);
  const link = page.locator(FIRST).first();
  const path = (await link.getAttribute("href"))!;
  await link.scrollIntoViewIfNeeded();
  await page.waitForFunction(
    (wanted) =>
      performance
        .getEntriesByType("resource")
        .some((entry) => new URL(entry.name).pathname === wanted),
    path,
  );
  return { link, path, list: await documentOf(page) };
}

/** The first saint opened: the address is the saint's, the placeholder is up, the page on its way. */
async function openTheFirst(page: Page) {
  const { link, path, list } = await openTheList(page);
  const name = (await link.textContent())!.trim();
  const line = await slowLine(page, path);
  await link.click();
  await expect(page).toHaveURL(path);
  await line.asked(1);
  return { line, path, name, list };
}

/** The list's second page asked for: there is no placeholder, so the address waits with the page. */
async function askForTheSecondPage(page: Page) {
  const { list } = await openTheList(page);
  const line = await slowLine(page, NEXT_PAGE);
  await page.locator(`main a[href="${NEXT_PAGE}"]`).first().click();
  await line.asked(1);
  await expect(page).toHaveURL(LIST);
  return { line, list };
}

async function backToTheList(page: Page) {
  await page.goBack();
  await expect(page).toHaveURL(LIST);
  await expect(page.locator(FIRST).first()).toBeVisible();
}

test.describe("a page left with Back before it has come", () => {
  test("does not call the reader to it when its requests fail", async ({ page }) => {
    const { line, list } = await openTheFirst(page);
    await backToTheList(page);
    await line.failFromNowOn(1);
    await untilItGivesUp(page);
    await expect(page).toHaveURL(LIST);
    expect(await documentOf(page)).toBe(list);
  });

  test("is not what a reload of the page gone back to brings", async ({ page }) => {
    await openTheFirst(page);
    await backToTheList(page);
    await page.reload();
    await aWhile(page);
    await expect(page).toHaveURL(LIST);
    await expect(page.locator(FIRST).first()).toBeVisible();
  });

  test("comes when the reader goes Forward to it, its answer having come too late", async ({
    page,
  }) => {
    const { line, path, name, list } = await openTheFirst(page);
    await backToTheList(page);
    await line.answer(1);
    await aWhile(page);
    await page.goForward();
    await expect(page).toHaveURL(path);
    await line.answer(2);
    await expect(page.locator("main h1")).toHaveText(name);
    expect(await documentOf(page)).toBe(list);
  });

  test("comes when the reader goes Forward to it, its request having failed", async ({ page }) => {
    const { line, path, name, list } = await openTheFirst(page);
    await backToTheList(page);
    await line.fail(1);
    await line.fail(2);
    await aWhile(page);
    await page.goForward();
    await expect(page).toHaveURL(path);
    await line.answer(3);
    await expect(page.locator("main h1")).toHaveText(name);
    expect(await documentOf(page)).toBe(list);
  });
});

test("a page gone back to and left again does not take the place of the one on show", async ({
  page,
}) => {
  const { link, path } = await openTheList(page);
  const name = (await link.textContent())!.trim();
  await link.click();
  await expect(page.locator("main h1")).toHaveText(name);
  // After a reload the router holds this page only, and has to ask for the list again.
  await page.reload();
  await routerAtWork(page);
  const line = await slowLine(page, LIST);
  await page.goBack();
  await line.asked(1);
  await page.goForward();
  await expect(page).toHaveURL(path);
  await line.answer(1);
  await aWhile(page);
  await expect(page.locator("main h1")).toHaveText(name);
  await expect(page).toHaveURL(path);
  await page.goBack();
  await line.answer(2);
  await expect(page).toHaveURL(LIST);
  await expect(page.locator(FIRST).first()).toBeVisible();
});

test.describe("a page whose request got no answer", () => {
  test("is asked for once more, and comes without a full load", async ({ page }) => {
    const { line, name, list } = await openTheFirst(page);
    await line.fail(1);
    await line.answer(2);
    await expect(page.locator("main h1")).toHaveText(name);
    expect(await documentOf(page)).toBe(list);
  });

  test("is asked for once more where the address waits for it too", async ({ page }) => {
    const { line, list } = await askForTheSecondPage(page);
    await line.fail(1);
    await line.answer(2);
    await expect(page).toHaveURL(NEXT_PAGE);
    expect(await documentOf(page)).toBe(list);
  });

  test("is loaded by the browser itself when none of its requests gets one", async ({ page }) => {
    const { line, path, name, list } = await openTheFirst(page);
    await line.failFromNowOn(1);
    // It is asked for again each second, for eight.
    await aWhile(page);
    expect(await documentOf(page)).toBe(list);
    await expect.poll(() => documentOf(page).catch(() => list), { timeout: 20_000 }).not.toBe(list);
    await expect(page.locator("main h1")).toHaveText(name);
    await expect(page).toHaveURL(path);
  });
});

test.describe("another address chosen while a page is on its way", () => {
  /** Slow as well: the router asks for its own page again, more than once, before it comes. */
  const goElsewhere = async (page: Page) => {
    await page.route(
      (url) => address(url) === ELSEWHERE,
      async (route) => {
        if (route.request().isNavigationRequest()) await new Promise((go) => setTimeout(go, 3_000));
        await route.fallback();
      },
    );
    await page.goto(ELSEWHERE);
    await aWhile(page);
    await expect(page).toHaveURL(ELSEWHERE);
  };

  test("is where the reader arrives, though a placeholder was up", async ({ page }) => {
    await openTheFirst(page);
    await goElsewhere(page);
  });

  test("is where the reader arrives, though the address was still to move", async ({ page }) => {
    await askForTheSecondPage(page);
    await goElsewhere(page);
  });

  test("is where the reader arrives, though the first page comes meanwhile", async ({
    page,
    browserName,
  }) => {
    test.skip(browserName === "webkit", "Safari lets no answer through meanwhile");
    const { line } = await askForTheSecondPage(page);
    const arrives = goElsewhere(page);
    await line.answer(1);
    await arrives;
  });
});
