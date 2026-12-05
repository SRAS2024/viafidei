/**
 * The pray-along buttons' rules, held where jsdom cannot see them working:
 * e2e/pray-along-polish.spec.ts measures the same in a browser.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");

/** The declarations of the first rule whose selector starts a line exactly so. */
function firstRule(selector: string): string {
  const at = css.indexOf(`\n  ${selector} {`);
  expect(at, selector).toBeGreaterThan(-1);
  const open = css.indexOf("{", at);
  return css.slice(open + 1, css.indexOf("}", open));
}

describe("a novena day's head while it prays", () => {
  // At 320px with 200% text the megaphone, Stop and the speed ran 36px past the column
  // while a day prayed: the row could shrink only while a note was shown.
  it("lets the row of buttons shrink, and so wrap, for the whole prayer", () => {
    const row = firstRule(
      ".vf-disclosure-action:has(.vf-pray-along[data-active], .vf-pray-along-note)",
    );
    expect(row).toMatch(/flex-shrink: 1;/);
    expect(row).toMatch(/min-width: 0;/);
    expect(firstRule(".vf-pray-along")).toMatch(/flex-wrap: wrap;/);
  });
});

describe("the megaphone of a prayer under way, in the dark theme", () => {
  // The action blue is 2.8:1 on the dark theme's charcoal, under 3:1 for a control.
  it("is drawn in the dark theme's link blue", () => {
    const at = css.indexOf('\n  html[data-theme="dark"]\n    .vf-pray-along:is(');
    expect(at).toBeGreaterThan(-1);
    const block = css.slice(at, css.indexOf("}", at));
    expect(block).toMatch(/color: var\(--link\);/);
    expect(block).toMatch(/border-color: var\(--link\);/);
    expect(firstRule('html[data-theme="dark"] .vf-pray-along-level i')).toMatch(
      /background: var\(--link\);/,
    );
  });
});
