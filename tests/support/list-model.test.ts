import { describe, expect, it } from "vitest";

import {
  ago,
  availabilityFailure,
  foundSentence,
  lastColumnText,
  listCaption,
  listOutcome,
  mixedRow,
  navItems,
  paginationModel,
  sidebarName,
} from "@/components/admin/support/shell/model";
import { SUPPORT_DONE, SUPPORT_ERRORS } from "@/lib/support/outcomes";
import { PAGE_SIZE, pageWindow } from "@/lib/support/pagination";

/** What the Support pages say and link to, before anything is drawn. */

const NOW = new Date("2026-12-28T12:00:00Z");
const before = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000);

describe("the Support pages' words", () => {
  it("say how long ago in whole words, never abbreviations", () => {
    const said = [0, 1, 59, 60, 60 * 25, 60 * 24 * 8, 60 * 24 * 65, 60 * 24 * 800].map((minutes) =>
      ago(before(minutes), NOW),
    );
    expect(said).toEqual([
      "just now",
      "1 minute ago",
      "59 minutes ago",
      "1 hour ago",
      "1 day ago",
      "1 week ago",
      "2 months ago",
      "2 years ago",
    ]);
  });

  it("name the lists in order with their counts, and mark only the open one", () => {
    const items = navItems("/admin/support/mine", { queue: 4, mine: 1, escalated: 0 });
    expect(items.map(sidebarName)).toEqual([
      "Queue, 4 tickets",
      "Mine, 1 ticket",
      "Escalated, 0 tickets",
      "Closed",
      "History",
      "Spam",
    ]);
    expect(items.filter((item) => item.current).map((item) => item.key)).toEqual(["mine"]);
    expect(navItems("/admin/support/V12", null).some((item) => item.current)).toBe(false);
  });

  it("caption a table with its order and page", () => {
    const window = pageWindow(2, 7 * PAGE_SIZE);
    expect(listCaption("closed", 134, window, false, PAGE_SIZE)).toBe(
      "Closed: 134 tickets, most recently closed first. Page 2 of 7.",
    );
    expect(lastColumnText("queue", { closedAt: null, waitingSince: before(120) }, NOW).text).toBe(
      "2 hours ago",
    );
    expect(lastColumnText("closed", { closedAt: null, waitingSince: null }, NOW).text).toBe(
      "Not recorded",
    );
  });

  it("name every page button, and dim an arrow with nowhere to go", () => {
    const model = paginationModel("/admin/support/closed", pageWindow(3, 7 * PAGE_SIZE));
    expect(model.previous).toBeNull();
    expect(model.next).toEqual({
      href: "/admin/support/closed?page=6",
      label: "Next pages, 6 to 7",
    });
    expect(model.pages.map((page) => page.href).slice(0, 2)).toEqual([
      "/admin/support/closed",
      "/admin/support/closed?page=2",
    ]);
    expect(model.pages.find((page) => page.current)?.label).toBe("Page 3");
  });

  it("say what was found, with a row in words", () => {
    expect([foundSentence(0, false), foundSentence(1, false)]).toEqual([
      "No tickets found.",
      "1 ticket found.",
    ]);
    const row = mixedRow(
      {
        id: "t1",
        label: "#S2",
        href: "/admin/support/S2",
        subject: " ",
        preview: "",
        customerName: "",
        contact: "x@example.com",
        member: false,
        source: "email",
        sourceLabel: "Email",
        status: "active",
        statusLabel: "Spam",
        assignee: null,
        lastActivityAt: before(60),
        waitingSince: null,
        createdAt: before(90),
        closedAt: null,
        spamAt: before(5),
      },
      NOW,
    );
    expect(row).toMatchObject({
      subject: "No subject",
      name: "No name",
      state: "Spam",
      lastMessage: { words: "1 hour ago" },
      movedToSpam: { words: "5 minutes ago" },
    });
  });

  it("show an outcome only from the closed set", () => {
    expect(listOutcome({ done: "available" })).toEqual({
      role: "status",
      message: SUPPORT_DONE.available,
    });
    expect(listOutcome({ done: "available", error: "rate" })).toEqual({
      role: "alert",
      message: SUPPORT_ERRORS.rate,
    });
    expect(listOutcome({ done: "<b>hello</b>" })).toBeNull();
    expect(availabilityFailure(null)).toContain("was not changed");
  });
});
