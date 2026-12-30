import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";

import { expect, test, type BrowserContext, type Locator, type Page } from "@playwright/test";
import { sealData } from "iron-session";

import "./library-database";

import { identityOf } from "../src/lib/admin/identity";
import { createPendingAdminSession, promoteAdminSession } from "../src/lib/auth/admin-session";
import { prisma } from "../src/lib/db/client";
import { fileTicket } from "../src/lib/support/tickets";

// The Support area of the admin console with the keyboard alone, as somebody who hears it uses
// it, by an admin who may work the desk and nothing else. The sign-in's code exists only in an
// email, so the session is made the way the sign-in makes it: that needs E2E_DATABASE_URL (a
// database in UTC) and the server's own SESSION_SECRET (playwright.config.ts's default).
process.env.SESSION_SECRET ??= "e2e-only-session-secret-must-be-32-chars-minimum";

test.skip(!process.env.E2E_DATABASE_URL, "E2E_DATABASE_URL is needed to open an admin's session");
test.skip(({ isMobile }) => isMobile === true, "a keyboard's walk");
test.setTimeout(120_000);
// A colour caught halfway through a transition is not one anybody reads.
test.use({ contextOptions: { reducedMotion: "reduce" } });

// jest-axe's own copy: the one at the top of node_modules is an old one of something else.
const AXE = readFileSync(
  require.resolve("axe-core/axe.min.js", { paths: [require.resolve("jest-axe")] }),
  "utf8",
);

const tag = randomBytes(3).toString("hex");
const SUBJECT = `I cannot find the Litany of the Saints ${tag}`;
const sender = `emma-${tag}@example.test`;
const adminId = `e2e_admin_${tag}`;
const adminName = `Marcus Bryan ${tag}`;

test.beforeAll(async () => {
  await prisma.adminUser.create({
    data: {
      id: adminId,
      firstName: "Marcus",
      lastName: `Bryan ${tag}`,
      email: `${adminId}@example.test`,
      role: "SUPPORT",
      passwordHash: randomBytes(16).toString("hex"),
      acceptedAt: new Date(),
      createdBy: "super",
    },
  });
  await prisma.$transaction((tx) =>
    fileTicket(tx, {
      channel: "site",
      subject: SUBJECT,
      requesterName: "Emma Dawson",
      requesterEmail: sender,
      body: "I pray with VoiceOver.\n\nWhere is it?",
      locale: "en",
      memberId: null,
      now: new Date(Date.now() - 86_400_000),
    }),
  );
});

test.afterAll(async () => {
  await prisma.supportTicket.deleteMany({ where: { requesterEmail: sender } });
  await prisma.supportAvailability.deleteMany({ where: { adminId } });
  await prisma.$executeRaw`DELETE FROM "AdminSession" WHERE "adminId" = ${adminId}`;
  await prisma.adminUser.deleteMany({ where: { id: adminId } });
  await prisma.$disconnect();
});

/**
 * The server runs as production, which takes a write only from etviafidei.com itself, while a
 * browser opened on 127.0.0.1 names that address. So each write the desk makes is passed on
 * with the Origin it has in production. A development server takes only the address it was
 * opened on, and is given that one second.
 */
const origins = (baseURL: string) => ["https://etviafidei.com", new URL(baseURL).origin];
async function writeAsTheSite(context: BrowserContext, baseURL: string): Promise<void> {
  await context.route("**/api/admin/**", async (route) => {
    const request = route.request();
    if (request.method() === "GET") return route.continue();
    const headers = await request.allHeaders();
    const [site, own] = origins(baseURL);
    let response = await route.fetch({ headers: { ...headers, origin: site! } });
    if (response.status() === 403) {
      response = await route.fetch({ headers: { ...headers, origin: own! } });
    }
    await route.fulfill({ response });
  });
}

async function signIn(context: BrowserContext, baseURL: string): Promise<void> {
  await writeAsTheSite(context, baseURL);
  const { username, credentialTag } = identityOf(
    await prisma.adminUser.findUniqueOrThrow({ where: { id: adminId } }),
  )!;
  const pending = await createPendingAdminSession({ username, adminId, credentialTag });
  const done = await promoteAdminSession(pending!.sessionId);
  if (!done.ok) throw new Error(`No session: ${done.reason}. Is the database's time zone UTC?`);
  const value = await sealData(
    {
      role: "ADMIN",
      userEmail: done.username,
      adminSessionId: done.sessionId,
      adminAuthStage: "AUTHENTICATED",
      adminSignedInAt: done.authenticatedAt.getTime(),
    },
    { password: process.env.SESSION_SECRET! },
  );
  await context.addCookies([{ name: "vf_session", value, url: baseURL }]);
}

const isFocused = (locator: Locator) =>
  locator.evaluate((element) => element === document.activeElement).catch(() => false);

/** The Tab key; in Safari, where Tab alone passes over links and buttons, with Option held. */
const tab = (page: Page) =>
  page.keyboard.press(
    page.context().browser()?.browserType().name() === "webkit" ? "Alt+Tab" : "Tab",
  );

/** Tab until the control has the focus: everything here must be reachable so. */
async function tabTo(page: Page, control: Locator): Promise<void> {
  for (let presses = 0; presses < 60; presses += 1) {
    if (await isFocused(control)) return;
    await tab(page);
  }
  throw new Error(`${control} was not reached with the Tab key`);
}

async function noViolations(page: Page, where: string): Promise<void> {
  await page.evaluate(AXE);
  const found = await page.evaluate(async () => {
    const axe = (window as unknown as { axe: { run: (o: unknown) => Promise<AxeResult> } }).axe;
    const result = await axe.run({
      runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
    });
    return result.violations.map(
      (rule) => `${rule.id}: ${rule.nodes.map((node) => node.target.join(" ")).join(", ")}`,
    );
  });
  expect(found, where).toEqual([]);
}
type AxeResult = { violations: { id: string; nodes: { target: string[] }[] }[] };

test("works a ticket from the Queue to Spam and back with the keyboard alone", async ({
  context,
  page,
  baseURL,
  browserName,
}) => {
  await signIn(context, baseURL!);
  const webkit = browserName === "webkit";
  const press = (key: string) => page.keyboard.press(key);
  // Heard while the focus stays where it is, or where it lands when the control has gone.
  const said = page.locator(".ticket-outcome [role=status]");
  const landed = page.locator(".ticket-outcome [tabindex='-1']");
  const conversation = page.getByRole("list", { name: /^Conversation, / });

  // The Queue: past the sidebar with the skip link, and into the ticket.
  await page.goto("/admin/support");
  await noViolations(page, "Queue");
  await tabTo(page, page.getByRole("link", { name: "Skip to page content" }));
  await press("Enter");
  await expect(page.locator("#admin-content")).toBeFocused();
  await tabTo(page, page.getByRole("link", { name: new RegExp(`^Ticket V\\d+: ${SUBJECT}$`) }));
  await press("Enter");
  await expect(page).toHaveURL(/\/admin\/support\/V\d+$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    new RegExp(`^Ticket #V\\d+: ${SUBJECT}$`),
  );
  // Until the page's script is in, this is a link and the letters do nothing.
  const move = page.getByRole("button", { name: "Move to Spam" });
  await expect(move).toBeVisible();
  await noViolations(page, "ticket");

  // The status and the assignment, each from its letter; the focus comes back to the pill.
  await press("s");
  await expect(page.getByRole("combobox", { name: "Set the status" })).toBeFocused();
  await noViolations(page, "status picker");
  await press("Escape");
  await expect(page.getByRole("button", { name: "Status: Active" })).toBeFocused();
  await press("s");
  await page.keyboard.type("e");
  await press("Enter");
  await expect(said).toHaveText("Status changed to Escalated.");
  await expect(page.getByRole("button", { name: "Status: Escalated" })).toBeFocused();
  await press("a");
  await page.keyboard.type("nobody");
  await expect(page.getByText("No admin matches that name.")).toBeVisible();
  await press("Escape");
  await press("a");
  await page.keyboard.type(adminName.toLowerCase());
  await press("Enter");
  await expect(said).toHaveText("Assigned to you.");
  await expect(page.getByRole("button", { name: `Assign: ${adminName}` })).toBeFocused();

  // An internal note, then changed from its menu. A letter typed in the box is only a letter.
  await press("n");
  const box = page.locator("textarea");
  await expect(box).toBeFocused();
  await page.keyboard.type("she uses an iPhone");
  await expect(box).toHaveValue("she uses an iPhone");
  await tabTo(page, page.getByRole("button", { name: "Add note" }));
  await press("Enter");
  await expect(landed).toHaveText("Note added.");
  await expect(landed).toBeFocused();
  await expect(said).toBeEmpty();
  await expect(conversation.getByRole("heading", { name: `Note by ${adminName}` })).toHaveCount(1);
  const dots = page.getByRole("button", { name: "Note actions" });
  await tabTo(page, dots);
  await press("Enter");
  await expect(page.getByRole("menuitem", { name: "Edit" })).toBeFocused();
  await press("ArrowDown");
  await expect(page.getByRole("menuitem", { name: "Delete" })).toBeFocused();
  await noViolations(page, "note menu");
  await press("Escape");
  await expect(dots).toBeFocused();
  await press("Enter");
  await press("Enter");
  await expect(box).toBeFocused();
  await press("ControlOrMeta+a");
  await page.keyboard.type("She uses an iPhone 16.");
  await tabTo(page, page.getByRole("button", { name: "Save", exact: true }));
  await press("Enter");
  await expect(landed).toHaveText("Note saved.");
  await expect(conversation.getByText("She uses an iPhone 16.")).toBeVisible();

  // A reply, with its first line in bold from the toolbar, which is one stop of the Tab key.
  await press("r");
  await expect(box).toBeFocused();
  await expect(page.getByRole("heading", { name: "Reply to Emma Dawson" })).toBeVisible();
  await page.keyboard.type("Dear Emma");
  await press("Shift+Home");
  await press(webkit ? "Alt+Shift+Tab" : "Shift+Tab");
  await expect(page.getByRole("button", { name: "Bold" })).toBeFocused();
  await press("ArrowRight");
  await expect(page.getByRole("button", { name: "Italic" })).toBeFocused();
  await press("Home");
  await press("Enter");
  await expect(box).toBeFocused();
  await expect(box).toHaveValue("**Dear Emma**");
  // Off the words the button left chosen, and past the two stars after them.
  for (let step = 0; step < 3; step += 1) await press("ArrowRight");
  await page.keyboard.type("\n\nIt is under Prayers.");
  await expect(box).toHaveValue("**Dear Emma**\n\nIt is under Prayers.");
  await noViolations(page, "reply composer");
  await tabTo(page, page.getByRole("button", { name: "Send", exact: true }));
  const answer = page.waitForResponse((response) => response.url().endsWith("/reply"));
  await press("Enter");
  const { delivery } = (await (await answer).json()) as { delivery: string };
  await expect(landed).toHaveText(
    delivery === "sent"
      ? /^Reply sent to e•••@example\.test\. The ticket stays Escalated\.$/
      : /^The reply was saved but could not be emailed to e•••@example\.test\./,
  );
  await expect(landed).toBeFocused();
  const reply = conversation.getByRole("heading", { name: `Reply from ${adminName}` });
  await expect(reply).toHaveCount(1);
  await page.reload();
  await expect(reply).toHaveCount(1);
  await expect(conversation.locator("strong", { hasText: "Dear Emma" })).toBeVisible();

  // Into Spam: the question starts on Cancel, Escape puts the focus back, and the ticket is
  // read only once it is there.
  await tabTo(page, move);
  await press("Enter");
  const question = page.getByRole("alertdialog", { name: /^Move #V\d+ to Spam\?$/ });
  await expect(question).toHaveAccessibleDescription(new RegExp(`${sender} will no longer reach`));
  await expect(question.getByRole("button", { name: "Cancel" })).toBeFocused();
  await noViolations(page, "Spam question");
  await press("Escape");
  await expect(move).toBeFocused();
  await press("Enter");
  await expect(question.getByRole("button", { name: "Cancel" })).toBeFocused();
  await tab(page);
  await press("Enter");
  await expect(page).toHaveURL(/\/admin\/support\/S\d+\b/);
  await expect(landed).toHaveText(
    new RegExp(`^Moved to Spam as #S\\d+\\. ${sender} is blocked\\.$`),
  );
  await expect(landed).toBeFocused();
  await expect(page.getByRole("button", { name: "Reply" })).toHaveCount(0);
  await noViolations(page, "ticket in Spam");
  await page.goto("/admin/support/spam");
  await noViolations(page, "Spam");
  await tabTo(page, page.getByRole("link", { name: new RegExp(`^Ticket S\\d+: ${SUBJECT}$`) }));
  await press("Enter");
  await expect(page).toHaveURL(/\/admin\/support\/S\d+$/);
  await tabTo(page, page.getByRole("button", { name: "Not spam" }));
  await press("Enter");
  await expect(page).toHaveURL(/\/admin\/support\/V\d+\b/);
  await expect(landed).toHaveText(
    new RegExp(`^Taken out of Spam\\. It is #V\\d+ now\\. ${sender} is no longer blocked\\.$`),
  );
});

test("finds a ticket and turns Availability off and on with the keyboard alone", async ({
  context,
  page,
  baseURL,
}) => {
  await signIn(context, baseURL!);
  await page.goto("/admin/support/mine");
  const glass = page.getByRole("button", { name: "Search tickets" });
  await tabTo(page, glass);
  await page.keyboard.press("Enter");
  const field = page.getByRole("textbox", { name: /^Search tickets by name/ });
  await expect(field).toBeFocused();
  await page.keyboard.type(tag);
  await page.keyboard.press("Enter");
  const result = page.getByRole("link", { name: new RegExp(`^Ticket V\\d+: ${SUBJECT}$`) });
  await expect(result).toBeVisible();
  await noViolations(page, "search");
  await tabTo(page, result);
  await page.keyboard.press("Escape");
  await expect(glass).toBeFocused();
  await expect(result).toHaveCount(0);

  const available = page.getByRole("switch", { name: "Availability" });
  await tabTo(page, available);
  await expect(available).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("Space");
  await expect(available).toHaveAttribute("aria-checked", "false");
  await expect(page.locator(".desk-switch [role=status]")).toHaveText(
    "Availability is off: no new tickets will be assigned to you.",
  );
  await page.keyboard.press("Space");
  await expect(available).toHaveAttribute("aria-checked", "true");
  await expect(available).toBeFocused();
});

test("lets a Support Admin into the desk and nowhere else", async ({ context, page, baseURL }) => {
  await signIn(context, baseURL!);
  await page.goto("/admin/support");
  await tabTo(page, page.getByRole("link", { name: "Back to admin" }));
  await page.keyboard.press("Enter");
  const sections = page.getByRole("navigation").filter({ hasText: "Dashboard" });
  await expect(sections.getByRole("link", { name: /^Support/ })).toBeVisible();
  for (const closed of ["Finances", "Content", "Legal", "System", "Admin Users"]) {
    await expect(sections.getByText(closed, { exact: true })).toHaveCount(0);
  }
  await page.goto("/admin/audit");
  await expect(page).toHaveURL(/\/admin\/forbidden\b/);
  // Refused for the role, so from the site's own address too.
  for (const origin of origins(baseURL!)) {
    const answer = await page.request.post("/api/admin/admins", {
      headers: { origin },
      form: { firstName: "A", lastName: "B", email: "a@example.test", role: "ADMIN" },
    });
    expect(answer.status(), origin).toBe(403);
  }
});
