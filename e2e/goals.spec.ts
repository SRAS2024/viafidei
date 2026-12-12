import { randomBytes } from "node:crypto";
import { expect, test, type BrowserContext, type Locator, type Page } from "@playwright/test";

import { SIGNUP_FORM_MIN_FILL_MS } from "../src/lib/auth/signup-guard-fields";

// Profile → Goals, Milestones and Journal in a real browser, as someone who cannot see the page
// uses them: by keyboard alone, with focus always on the thing that has just changed, or where
// they have gone on to. One member for them all, signed up once: the site takes only so many
// new accounts a day (registerSiteDaily), and the browser tests already make most of them.
// Each test starts with no goals and no milestones. The password is made here and written
// nowhere.

// A local run may go through a self-signed https proxy: WebKit keeps the production server's
// Secure session cookie only over https.
test.use({ ignoreHTTPSErrors: true });

const clientAddress = () =>
  `198.51.100.${(randomBytes(1)[0]! % 250) + 1}, 203.0.113.${(randomBytes(1)[0]! % 250) + 1}`;

test.describe.configure({ mode: "serial" });

let context: BrowserContext;
let page: Page;

test.beforeAll(async ({ browser, baseURL }) => {
  context = await browser.newContext({
    baseURL,
    extraHTTPHeaders: { "x-forwarded-for": clientAddress() },
    ignoreHTTPSErrors: true,
  });
  page = await context.newPage();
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
  for (const box of await page.locator("[type=checkbox][id^=register-agreement-]").all()) {
    await box.check();
  }
  await page.waitForTimeout(Math.max(0, SIGNUP_FORM_MIN_FILL_MS + 250 - (Date.now() - openedAt)));
  await Promise.all([
    page.waitForURL(/\/verify-email\?next=%2Fprofile$/),
    page.locator("form[action='/api/auth/register'] button[type=submit]").click(),
  ]);
});

test.beforeEach(async () => {
  await page.unrouteAll({ behavior: "ignoreErrors" });
  await page.goto("/profile");
  await page.evaluate(async () => {
    for (const kind of ["goals", "milestones"]) {
      const rows = (await (await fetch(`/api/${kind}`)).json())[kind] as { id: string }[];
      for (const { id } of rows) await fetch(`/api/${kind}/${id}`, { method: "DELETE" });
    }
  });
});

test.afterAll(() => context.close());

/** What has been said there where no focus goes. */
const said = (place: Page | Locator) => place.getByRole("status").filter({ hasText: /\S/ });

async function startGoal(title: string) {
  await page.getByRole("button", { name: "New goal" }).click();
  await page.getByLabel("Title").fill(title);
  await page.getByRole("button", { name: "Start Goal" }).click();
  await expect(page.getByRole("heading", { name: title })).toBeFocused();
}

test("a goal, from its first word to its last, by keyboard alone", async () => {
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
    await expect(said(goal)).toHaveText(`Step added: ${label}`);
    await expect(step).toBeFocused();
    await expect(step).toHaveValue("");
  }
  await goal.getByRole("checkbox", { name: "Find the beads" }).focus();
  await page.keyboard.press("Space");
  await expect(goal).toContainText("Checklist · 1/2");
  await press("Remove: Learn the mysteries");
  await expect(said(goal)).toHaveText("Step removed: Learn the mysteries");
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
  await expect(page.getByText("No goals in progress. Create one above.")).toBeVisible();
  await expect(completed).toHaveCount(0);
  await page.goto("/profile/milestones");
  await expect(button("Remove: Pray the Rosary")).toBeVisible();
});

test("a goal or a step sent again after its answer was lost is there once", async () => {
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
  await expect(said(page.getByRole("article"))).toHaveText("Step added: Call the hospital");

  await page.reload();
  await expect(page.getByRole("article")).toHaveCount(1);
  await expect(page.getByRole("checkbox")).toHaveCount(1);
});

/** Changes the one goal or journal entry there is, as an app or another window does meanwhile. */
const changeElsewhere = (kind: "goals" | "journal", change: object) =>
  page.evaluate(
    async ({ kind, change }) => {
      const rows = await (await fetch(`/api/${kind}`)).json();
      const [{ id }] = (rows.goals ?? rows.entries) as { id: string }[];
      const { status } = await fetch(`/api/${kind}/${id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(change),
      });
      if (status !== 200) throw new Error(`the change elsewhere was answered ${status}`);
    },
    { kind, change },
  );

test("a goal changed on a phone meanwhile is not overwritten unseen", async ({ browserName }) => {
  const nextStop = () => page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");
  await page.goto("/profile/goals");
  await startGoal("Fast on Fridays");
  const press = async (name: string) => {
    await page.getByRole("button", { name, exact: true }).focus();
    await page.keyboard.press("Enter");
  };
  await press("Edit: Fast on Fridays");
  await page.getByLabel("Title").fill("Fast on Fridays and Wednesdays");
  await changeElsewhere("goals", { title: "Fast every Friday", description: "From the phone" });
  await press("Save");

  const goal = page.getByRole("article");
  await expect(goal.getByText("This goal was changed elsewhere too.")).toBeFocused();
  await expect(page.getByLabel("Title")).toHaveValue("Fast on Fridays and Wednesdays");
  // What was not changed here is as it is there.
  await expect(page.getByLabel("Description (optional)")).toHaveValue("From the phone");

  // The next two stops are the two ways on, and the newer version can be read from there.
  await nextStop();
  await expect(goal.getByRole("button", { name: "Keep my version" })).toBeFocused();
  await nextStop();
  const look = goal.getByRole("button", { name: "Look at the newer version" });
  await expect(look).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(look).toHaveAttribute("aria-expanded", "true");
  await nextStop();
  const newer = goal.getByRole("region", { name: "The newer version" });
  await expect(newer).toBeFocused();
  await expect(newer).toContainText("Fast every Friday");
  await press("Save");
  await expect(
    page.getByRole("button", { name: "Edit: Fast on Fridays and Wednesdays" }),
  ).toBeFocused();
  await page.reload();
  await expect(goal).toContainText("Fast on Fridays and Wednesdays");
  await expect(goal).toContainText("From the phone");
});

test("a journal entry changed on a phone meanwhile keeps both: the newer one, and mine beside it", async () => {
  await page.goto("/profile/journal");
  await page.getByRole("button", { name: "New entry" }).click();
  await page.fill("#journalTitle", "Friday");
  await page.fill("#journalBody", "Bread and water.");
  await page.locator("form[action='/api/journal'] button[type=submit]").click();
  await expect(page.getByRole("heading", { name: "Friday" })).toBeVisible();

  await page.getByRole("button", { name: "Edit: Friday" }).click();
  const body = page.getByLabel("Body");
  await body.fill("Bread and water. I was hungry.");
  await changeElsewhere("journal", { body: "Bread, water and patience." });
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("This entry was changed elsewhere too.")).toBeFocused();
  await expect(body).toHaveValue("Bread and water. I was hungry.");
  // The page has been read again by now, and the form is where it was.
  await expect(
    page.locator("p.vf-panel-text", { hasText: "Bread, water and patience." }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Save mine as a new entry" }).click();
  await expect(page.getByText("Saved as a new entry.")).toBeFocused();
  await expect(page.getByRole("article")).toHaveCount(2);
  await page.reload();
  await expect(page.getByRole("article")).toHaveCount(2);
  for (const words of ["Bread, water and patience.", "Bread and water. I was hungry."]) {
    await expect(page.getByRole("article").filter({ hasText: words })).toHaveCount(1);
  }
});

test("an answer that comes late leaves a reader who has gone on where they are", async () => {
  await page.goto("/profile/goals");
  await startGoal("Fast on Fridays");
  await startGoal("Read Luke");
  /** The server does what it is asked, and its answer waits until it is let go. */
  async function holdBack(url: string) {
    let letGo = () => {};
    const gate = new Promise<void>((resolve) => (letGo = resolve));
    await page.route(
      url,
      async (route) => {
        const response = await route.fetch();
        await gate;
        await route.fulfill({ response });
      },
      { times: 1 },
    );
    return letGo;
  }
  const step = page
    .getByRole("article", { name: "Read Luke" })
    .getByRole("textbox", { name: "Add step" });

  const letGo = await holdBack("**/archive");
  await page.getByRole("button", { name: "Archive: Fast on Fridays" }).click();
  await step.click();
  await page.keyboard.type("Chapter ");
  letGo();
  await expect(said(page)).toHaveText("“Fast on Fridays” has been archived.");
  await page.keyboard.type("one");
  await expect(step).toHaveValue("Chapter one");

  // With a mouse too, where Safari gives the button that was pressed no focus, it goes with a
  // reader who has stayed.
  const letGoToo = await holdBack("**/restore");
  await page.getByRole("button", { name: "Archived (1)" }).click();
  await page.getByRole("button", { name: "Restore: Fast on Fridays" }).click();
  letGoToo();
  await expect(page.getByRole("heading", { name: "Fast on Fridays" })).toBeFocused();
  await expect(said(page)).toHaveCount(0);
  await expect(step).toHaveValue("Chapter one");
});

// After a change the page is read again. Safari stops that the moment the reader sets off for
// another address, which was taken for a lost connection: the page was loaded anew, and they
// were back on it.
test("a page still being read again does not bring back a reader who leaves it", async () => {
  await page.goto("/profile/goals");
  const read = /\/profile\/goals\?_rsc=/;
  await page.route(read, () => new Promise(() => {}));
  const asked = page.waitForRequest(read);
  await startGoal("Visit the sick");
  await asked;
  await page.goto("/terms");
  await page.waitForTimeout(1500);
  await expect(page).toHaveURL(/\/terms$/);
});

test("on a weak line the page stays, and is read again until it shows the change", async () => {
  await page.goto("/profile/milestones");
  await page.evaluate(() => Object.assign(window, { stillHere: true }));
  const sacraments = page
    .locator("section")
    .filter({ has: page.getByRole("heading", { level: 2, name: "Sacraments" }) });
  let times = 0;
  await page.route(/\/profile\/milestones\?_rsc=/, (route) => {
    times += 1;
    return times > 2 ? route.continue() : route.abort("connectionreset");
  });

  await sacraments.getByRole("button", { name: "Baptism" }).click();
  await expect(said(sacraments)).toHaveText("“Baptism” has been recorded.");
  await sacraments.getByRole("button", { name: "Confirmation" }).focus();
  await expect(sacraments.getByRole("button", { name: "Remove: Baptism" })).toBeVisible();
  await expect(sacraments.getByRole("button", { name: "Confirmation" })).toBeFocused();
  expect(times).toBe(3);
  expect(await page.evaluate(() => "stillHere" in window)).toBe(true);
});

test("milestones say what was recorded and what was removed", async () => {
  await page.goto("/profile/milestones");
  const sacraments = page
    .locator("section")
    .filter({ has: page.getByRole("heading", { level: 2, name: "Sacraments" }) });

  await sacraments.getByRole("button", { name: "Baptism" }).focus();
  await page.keyboard.press("Enter");
  await expect(said(sacraments)).toHaveText("“Baptism” has been recorded.");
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
});

// German is the longest of the site's languages, and "Wiederherstellen" (Restore), in a card
// within a card, the longest word on these pages.
test("at 200% text on a narrow phone every word stays in its button, in German", async ({
  baseURL,
}) => {
  await page.goto("/profile/goals");
  await startGoal("Pray Vespers");
  await page.getByRole("button", { name: "Archive: Pray Vespers" }).click();
  await startGoal("Read Luke");
  await context.addCookies([{ name: "vf_locale", value: "de", url: baseURL! }]);
  await page.setViewportSize({ width: 320, height: 800 });

  const outside = async () => {
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "200%";
    });
    return page.evaluate(() => {
      const found: string[] = [];
      for (const button of document.querySelectorAll(
        "main :is(.vf-btn, .vf-chip, .vf-link-danger, .vf-dash-link)",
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

  // And where the goal was changed on a phone too, with what can be done then.
  await page.getByLabel("Titel").fill("Lukasevangelium");
  await changeElsewhere("goals", { title: "Read all of Luke" });
  await page.getByRole("button", { name: "Speichern", exact: true }).click();
  await page.getByRole("button", { name: "Neuere Fassung ansehen" }).click();
  await expect(page.getByRole("region", { name: "Die neuere Fassung" })).toContainText(
    "Read all of Luke",
  );
  expect(await outside()).toEqual({ found: [], sideways: 0 });

  await page.goto("/profile/milestones");
  await expect(page.getByRole("button", { name: "Taufe" })).toBeVisible();
  expect(await outside()).toEqual({ found: [], sideways: 0 });

  // The profile leads here, and asks for the address to be verified: a longer button still.
  await page.goto("/profile");
  await expect(
    page.getByRole("button", { name: "Bestätigungs-E-Mail erneut senden" }),
  ).toBeVisible();
  expect(await outside()).toEqual({ found: [], sideways: 0 });
});
