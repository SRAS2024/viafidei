import { randomBytes } from "node:crypto";
import { expect, test, type Browser, type Page } from "@playwright/test";

import { SIGNUP_FORM_MIN_FILL_MS } from "../src/lib/auth/signup-guard-fields";

// Profile → Goals and Milestones in a real browser, as someone who cannot see the page uses
// them: by keyboard alone, with focus always on the thing that has just changed. Each test
// signs up its own reader from its own client address; passwords are made here and written
// nowhere.

// A local run may go through a self-signed https proxy: WebKit keeps the production server's
// Secure session cookie only over https.
test.use({ ignoreHTTPSErrors: true });

const clientAddress = () =>
  `198.51.100.${(randomBytes(1)[0]! % 250) + 1}, 203.0.113.${(randomBytes(1)[0]! % 250) + 1}`;

async function signUp(browser: Browser, baseURL: string | undefined): Promise<Page> {
  const context = await browser.newContext({
    baseURL,
    extraHTTPHeaders: { "x-forwarded-for": clientAddress() },
    ignoreHTTPSErrors: true,
  });
  const page = await context.newPage();
  const password = `Vf${randomBytes(12).toString("base64url")}a1!`;
  await page.goto("/register");
  const openedAt = Date.now();
  await page.fill("#firstName", "Emma");
  await page.fill("#lastName", "Dawson");
  await page.fill("#email", `vf-e2e-goals-${randomBytes(5).toString("hex")}@example.test`);
  await page.fill("#password", password);
  await page.fill("#passwordConfirm", password);
  await page.selectOption("#birthMonth", "3");
  await page.fill("#birthYear", "1987");
  await page.check("#register-agreement-accept");
  await page.check("#register-agreement-faith");
  await page.waitForTimeout(Math.max(0, SIGNUP_FORM_MIN_FILL_MS + 250 - (Date.now() - openedAt)));
  await Promise.all([
    page.waitForURL(/\/verify-email\?next=%2Fprofile$/),
    page.locator("form[action='/api/auth/register'] button[type=submit]").click(),
  ]);
  return page;
}

async function startGoal(page: Page, title: string) {
  await page.getByRole("button", { name: "New goal" }).click();
  await page.getByLabel("Title").fill(title);
  await page.getByRole("button", { name: "Start Goal" }).click();
  await expect(page.getByRole("heading", { name: title })).toBeFocused();
}

test("a goal, from its first word to its last, by keyboard alone", async ({ browser, baseURL }) => {
  const page = await signUp(browser, baseURL);
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  /** A press where focus should already be, or should be able to go. */
  const press = async (name: string) => {
    await button(name).focus();
    await page.keyboard.press("Enter");
  };
  await page.goto("/profile/goals");

  await press("New goal");
  await expect(page.getByLabel("Title")).toBeFocused();
  await page.keyboard.type("Pray the Rosary");
  await page.getByLabel("Description (optional)").fill("After dinner");
  await page.getByLabel("Due date (optional)").fill("2020-01-06");
  await page.getByLabel("Title").press("Enter");

  const goal = page.getByRole("article", { name: "Pray the Rosary" });
  await expect(goal.getByRole("heading")).toBeFocused();
  await expect(goal).toContainText("Overdue · Due Jan 6, 2020");
  await expect(goal).toContainText("After dinner");

  // Its description and its due date can be taken away again.
  await press("Edit: Pray the Rosary");
  await expect(goal.getByLabel("Title")).toBeFocused();
  await goal.getByLabel("Description (optional)").fill("");
  await press("Remove due date");
  await expect(goal.getByLabel("Due date (optional)")).toBeFocused();
  await press("Save");
  await expect(button("Edit: Pray the Rosary")).toBeFocused();
  await expect(goal).not.toContainText("After dinner");
  await expect(goal).not.toContainText("Due");

  // Steps: each is said, and the field is ready for the next.
  const step = goal.getByRole("textbox", { name: "Add step" });
  await step.focus();
  for (const label of ["Find the beads", "Learn the mysteries"]) {
    await page.keyboard.type(label);
    await page.keyboard.press("Enter");
    await expect(goal.getByRole("status")).toHaveText(`Step added: ${label}`);
    await expect(step).toBeFocused();
    await expect(step).toHaveValue("");
  }
  await goal.getByRole("checkbox", { name: "Find the beads" }).focus();
  await page.keyboard.press("Space");
  await expect(goal).toContainText("Checklist · 1/2");
  await press("Remove: Learn the mysteries");
  await expect(goal.getByRole("status")).toHaveText("Step removed: Learn the mysteries");
  await expect(step).toBeFocused();

  // Put away, and brought back.
  await press("Archive: Pray the Rosary");
  await expect(button("Archived (1)")).toBeFocused();
  await page.keyboard.press("Enter");
  await press("Restore: Pray the Rosary");
  await expect(goal.getByRole("heading")).toBeFocused();
  await expect(button("Archived (1)")).toHaveCount(0);

  // Finished: focus goes to where it went, and it is there with what was done.
  await press("Mark complete: Pray the Rosary");
  const completed = page.getByRole("link", { name: "View completed goals (1)" });
  await expect(completed).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: "Completed Goals" })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Find the beads" })).toBeChecked();

  // Deleted, after a question that opens on Cancel and can be left by Escape. On a slow
  // connection the page is still being read again when Back is pressed, which stops that.
  await page.route(/\/profile\/goals\/completed\?_rsc=/, () => new Promise(() => {}));
  const remove = button("Delete: Pray the Rosary");
  await remove.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog").getByRole("button", { name: "Cancel" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(remove).toBeFocused();
  await page.keyboard.press("Enter");
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("“Pray the Rosary” has been deleted.")).toBeFocused();

  // Back does not bring it into the count again. Its milestone stays.
  await page.goBack();
  await expect(page.getByText("No active goals. Create one above.")).toBeVisible();
  await expect(completed).toHaveCount(0);
  await page.goto("/profile/milestones");
  await expect(button("Remove: Pray the Rosary")).toBeVisible();
  await page.context().close();
});

test("a goal or a step sent again after its answer was lost is there once", async ({
  browser,
  baseURL,
}) => {
  const page = await signUp(browser, baseURL);
  await page.goto("/profile/goals");
  /** The server does what it is asked, and the browser never hears of it. */
  const loseOneAnswer = (url: string) =>
    page.route(
      url,
      async (route) => {
        await route.fetch();
        await route.abort("connectionreset");
      },
      { times: 1 },
    );
  const noAnswer = page.getByRole("alert").filter({ hasText: "No answer came back" });

  await loseOneAnswer("**/api/goals");
  await page.getByRole("button", { name: "New goal" }).click();
  await page.getByLabel("Title").fill("Visit the sick");
  await page.getByRole("button", { name: "Start Goal" }).click();
  await expect(noAnswer).toBeVisible();
  await expect(page.getByLabel("Title")).toHaveValue("Visit the sick");
  await page.getByRole("button", { name: "Start Goal" }).click();
  await expect(page.getByRole("heading", { name: "Visit the sick" })).toBeFocused();

  await loseOneAnswer("**/checklist");
  const step = page.getByRole("textbox", { name: "Add step" });
  await step.fill("Call the hospital");
  await step.press("Enter");
  await expect(noAnswer).toBeVisible();
  await expect(step).toHaveValue("Call the hospital");
  await step.press("Enter");
  await expect(page.getByRole("article").getByRole("status")).toHaveText(
    "Step added: Call the hospital",
  );

  await page.reload();
  await expect(page.getByRole("article")).toHaveCount(1);
  await expect(page.getByRole("checkbox")).toHaveCount(1);
  await page.context().close();
});

test("milestones say what was recorded and what was removed", async ({ browser, baseURL }) => {
  const page = await signUp(browser, baseURL);
  await page.goto("/profile/milestones");
  const sacraments = page
    .locator("section")
    .filter({ has: page.getByRole("heading", { level: 2, name: "Sacraments" }) });

  await sacraments.getByRole("button", { name: "Baptism" }).focus();
  await page.keyboard.press("Enter");
  await expect(sacraments.getByRole("status")).toHaveText("“Baptism” has been recorded.");
  await expect(sacraments.getByRole("button", { name: "Baptism: Already recorded" })).toBeFocused();

  await sacraments.getByRole("button", { name: "Remove: Baptism" }).focus();
  await page.keyboard.press("Enter");
  await page.getByRole("dialog").getByRole("button", { name: "Remove" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("“Baptism” has been removed from your milestones.")).toBeFocused();
  await expect(sacraments.getByRole("button", { name: "Baptism", exact: true })).toBeVisible();
  await expect(sacraments.getByRole("button", { name: "Remove: Baptism" })).toHaveCount(0);

  await page.reload();
  await expect(sacraments.getByText("None recorded yet.")).toBeVisible();
  await page.context().close();
});

// German is the longest of the site's languages, and "Wiederherstellen" (Restore), in a card
// within a card, the longest word on these pages.
test("at 200% text on a narrow phone every word stays in its button, in German", async ({
  browser,
  baseURL,
}) => {
  const page = await signUp(browser, baseURL);
  await page.goto("/profile/goals");
  await startGoal(page, "Pray Vespers");
  await page.getByRole("button", { name: "Archive: Pray Vespers" }).click();
  await startGoal(page, "Read Luke");
  await page.context().addCookies([{ name: "vf_locale", value: "de", url: baseURL! }]);
  await page.setViewportSize({ width: 320, height: 800 });

  const outside = async () => {
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "200%";
    });
    return page.evaluate(() => {
      const found: string[] = [];
      for (const button of document.querySelectorAll(
        "main :is(.vf-btn, .vf-chip, .vf-link-danger)",
      )) {
        const edge = button.getBoundingClientRect();
        const words = document.createRange();
        words.selectNodeContents(button);
        const { left, right } = words.getBoundingClientRect();
        if (left < edge.left - 0.5 || right > edge.right + 0.5) found.push(button.textContent!);
      }
      const page = document.documentElement;
      return { found, sideways: page.scrollWidth - page.clientWidth };
    });
  };

  await page.goto("/profile/goals");
  await page.getByRole("button", { name: "Archiviert (1)" }).click();
  await page.getByRole("button", { name: "Bearbeiten: Read Luke" }).click();
  await expect(page.getByRole("button", { name: "Wiederherstellen: Pray Vespers" })).toBeVisible();
  expect(await outside()).toEqual({ found: [], sideways: 0 });

  await page.goto("/profile/milestones");
  await expect(page.getByRole("button", { name: "Taufe" })).toBeVisible();
  expect(await outside()).toEqual({ found: [], sideways: 0 });
  await page.context().close();
});
