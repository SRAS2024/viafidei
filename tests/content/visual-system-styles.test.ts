/**
 * What the second independent check of the visual system found, held in the rules
 * themselves, where jsdom cannot see them working. e2e/visual-system.spec.ts measures
 * the same things in a browser; this fails first in the ordinary test run when a value
 * goes back.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");

/** The declarations of the first rule for exactly this selector. */
function rule(selector: string): string {
  const at = css.indexOf(`\n  ${selector} {`);
  expect(at, selector).toBeGreaterThan(-1);
  const open = css.indexOf("{", at);
  return css.slice(open + 1, css.indexOf("}", open));
}

/** The vw cap of a rule's type: min(<rem>, <cap>vw). */
function cap(selector: string): number {
  const found = /font-size: min\([^,]+, ([\d.]+)vw\);/.exec(rule(selector))?.[1];
  expect(found, selector).toBeDefined();
  return Number(found);
}

describe("the homepage's way into the day's readings", () => {
  // From 980 to 1039 wide the three equal parts left the button 251-266px, and
  // "Read today's Mass readings" wrapped to two lines at 53px.
  it("keeps the readings part wide enough for its button's label on one line", () => {
    expect(css).toMatch(
      /@container vf-home \(min-width: 58rem\) \{\s*\.vf-home-today \{\s*grid-template-columns: minmax\(19\.75rem, 1fr\) repeat\(2, minmax\(0, 1fr\)\);/,
    );
  });
});

describe("a field marked invalid", () => {
  // The error edge stayed and the outline was none: two pink fields looked the same
  // with and without focus.
  it("shows the site's focus ring when it has focus, outside its error edge", () => {
    const focused = rule('.vf-input[aria-invalid="true"]:focus');
    expect(focused).toMatch(/outline: 2px solid var\(--focus-ring\)/);
    expect(focused).toMatch(/outline-offset: 2px/);
  });
});

describe("a chosen control in the dark theme", () => {
  // The #4a6fc4 fill alone is 2.7:1 against the page.
  it("takes the light edge the menu rows have, at rest and under the pointer", () => {
    const at = css.indexOf('html[data-theme="dark"]\n    :is(\n      .vf-filter-active,');
    expect(at).toBeGreaterThan(-1);
    const block = css.slice(at, css.indexOf("}", at));
    for (const selector of [
      '.vf-btn-ghost[aria-pressed="true"]',
      '.vf-btn-ghost[aria-current="true"]',
      '.vf-btn-ghost[aria-current="page"]',
    ]) {
      expect(block).toContain(selector);
    }
    expect(block).toContain("):hover:not(:disabled) {");
    expect(block).toMatch(/border-color: var\(--link\);$/m);
  });

  it("draws an open or landed-on timeline row's marker in the slider's light blue", () => {
    const marker = rule(
      ".vf-timeline-event[open] > .vf-timeline-summary::before,\n  .vf-timeline-current::before",
    );
    expect(marker).toMatch(/background: var\(--slider-fill, var\(--accent-fill\)\)/);
    expect(marker).toMatch(/border-color: var\(--slider-fill, var\(--accent-fill\)\)/);
  });
});

describe("buttons in one row", () => {
  // 4.6vw and 5vw left Get directions at 17px beside Share at 28px, at 200% on a phone.
  it("share one label size: Get directions and Use my location have no cap of their own", () => {
    expect(rule(".vf-entry-action > .vf-btn,\n  .vf-detail-actions > .vf-btn")).not.toMatch(
      /font-size/,
    );
    expect(rule(".vf-locator-actions > .vf-btn")).not.toMatch(/font-size/);
  });

  it("set the Show password toggle at the 14px of every other control", () => {
    expect(rule(".vf-field-toggle")).not.toMatch(/font-size/);
    expect(rule(".vf-link-action")).toMatch(/font-size: 0\.875rem/);
  });
});

describe("a heading over its text, on a phone with enlarged text", () => {
  // At 375 with 200% text an event's title was 36.4px over 37.5px of text, and card,
  // step and novena-day titles were the same size as the text under them.
  it("caps the text a step below its heading, so the heading always leads", () => {
    expect(cap(".vf-timeline-body")).toBeLessThan(cap(".vf-timeline-title"));
    expect(cap(".vf-entry-summary")).toBeLessThan(cap(".vf-entry-title"));
    expect(rule(".vf-step-title + .vf-step-body.vf-reading")).toMatch(
      /font-size: min\(var\(--fs-body\), 9vw\)/,
    );
    // Only a guide's reading text: a rosary mystery's facts keep their smaller size.
    expect(css).not.toContain("\n  .vf-step-title + .vf-step-body {");
    expect(rule(".vf-mystery-facts")).toMatch(/font-size: var\(--fs-note\)/);
    expect(cap(".vf-step-title")).toBeGreaterThan(9);
    expect(rule(".vf-disclosure-body")).toMatch(/font-size: min\(var\(--fs-prayer\), 9vw\)/);
    expect(rule(".vf-disclosure-body .vf-prayer")).toMatch(
      /font-size: min\(var\(--fs-prayer\), 9vw\)/,
    );
    expect(cap(".vf-disclosure-title")).toBeGreaterThan(9);
  });
});

describe("a fact's label", () => {
  // The day's German labels ("Wochentagslesejahr") pushed the homepage 78px sideways
  // at 300% text on a 375 phone.
  it("is capped by the width, and a word longer than the line wraps rather than runs off", () => {
    const label = rule(".vf-facts dt");
    expect(label).toMatch(/font-size: min\(0\.875rem, 7\.5vw\)/);
    expect(label).toMatch(/overflow-wrap: break-word/);
  });
});

describe("a centred lede on an account form", () => {
  // Pretty wrapping left "reset link." alone under a full line on /forgot-password.
  it("is balanced, like the heroes' ledes", () => {
    expect(rule(".vf-account-lede")).toMatch(/text-wrap: balance/);
  });
});

describe("the church history year readout at 320 wide and 300% text", () => {
  // "Enlightenment" at 1rem (48px) was 281px in a 238px box, and the page scrolled sideways.
  it("caps the era name so its longest word fits, and breaks a word only as a last resort", () => {
    expect(rule(".vf-history-readout")).toMatch(/overflow-wrap: break-word/);
    expect(css).toMatch(
      /@container history-panel \(max-width: 21rem\) \{[^@]*?\.vf-history-readout \{\s*font-size: min\(1rem, 12\.5vw\);/,
    );
  });
});

describe("the church history slider's year labels at 320 wide and 300% text", () => {
  // 0.875rem (42px) ran "1000" into "2026" under the track.
  it("are capped to the viewport, with no change at 200% text or less", () => {
    expect(cap(".vf-history-anchor")).toBe(9);
  });
});

describe("the church history pager where it has room", () => {
  // Its numbers kept the old 40px while every other list's became 44px squares.
  it("draws a page number as the 44px square of every other list", () => {
    expect(css).toMatch(
      /@container history-list \(min-width: 36rem\) \{\s*\.vf-history-pager \.vf-chip \{\s*min-width: var\(--control-h-sm\);/,
    );
  });
});

describe("the calendar's dropdowns in the dark theme", () => {
  // Every dark dropdown's own chevron outranked the calendar's: at 200% text on a small phone
  // it stood elsewhere than the light theme's, and was half its size.
  it("keep the calendar's chevron place and size", () => {
    const calendar = ".vf-calendar-controls select.vf-input";
    for (const property of ["background-position", "background-size"]) {
      const of = (selector: string) =>
        new RegExp(`${property}: ([^;]+);`).exec(firstRule(selector))?.[1];
      expect(of(calendar), property).toBeTruthy();
      expect(of(`html[data-theme="dark"] ${calendar}`), property).toBe(of(calendar));
      expect(of('html[data-theme="dark"] select.vf-input'), property).toBe(of("select.vf-input"));
    }
  });
});

describe("the church history pager at 320 wide", () => {
  // Seven 36px chips needed about 312px of 288, and Next wrapped onto a row alone.
  it("takes the smaller chips from 20rem down", () => {
    expect(css).toMatch(
      /@container history-list \(max-width: 20rem\) \{\s*\.vf-history-pager \.vf-chip \{\s*min-width: 1\.875rem;\s*\}\s*\.vf-history-pager a:not\(\[rel\]\) \{\s*padding-inline: 0\.25rem;/,
    );
  });
});

/** The declarations of the first rule whose selector starts a line exactly so. */
function firstRule(selector: string): string {
  const at = css.indexOf(`\n  ${selector} {`);
  expect(at, selector).toBeGreaterThan(-1);
  const open = css.indexOf("{", at);
  return css.slice(open + 1, css.indexOf("}", open));
}

describe("controls of one standard size (owner's item 25)", () => {
  // Small buttons, chips, menu rows and the round megaphone were 40px: under the 44px a
  // finger can be sure of, and a row mixing them did not line up.
  it("has one control height, 44px, which the small variant shares", () => {
    expect(css).toMatch(/--control-h: 2\.75rem;/);
    expect(css).toMatch(/--control-h-sm: var\(--control-h\);/);
  });

  it("sizes the icon button and the sign-in popup's close at that height", () => {
    expect(firstRule(".vf-icon-btn")).toMatch(/min-width: var\(--control-h\);/);
    expect(firstRule(".vf-icon-btn")).toMatch(/min-height: var\(--control-h\);/);
    for (const match of css.matchAll(/\n {2}\.vf-login-popup-close \{([^}]*)\}/g)) {
      expect(match[1]).not.toMatch(/\b(2rem|40px)\b/);
    }
  });

  it("never draws a chip narrower than it is tall (a page number is one figure)", () => {
    expect(firstRule(".vf-chip")).toMatch(/min-width: var\(--control-h-sm\);/);
    expect(firstRule(".vf-footer-link")).toMatch(/min-width: 2\.75rem;/);
    expect(firstRule(".vf-skip-link")).toMatch(/min-height: var\(--control-h\);/);
  });

  // An 18px "Log in", a 24px caret and 21px action links, on a tablet's touch screen.
  it("gives a link that stands alone a 44px touch area without moving anything", () => {
    const touch = firstRule(
      ".vf-link-action:not(.vf-field-toggle)::after,\n  .vf-header-tabs .vf-nav-link::after",
    );
    expect(touch).toMatch(/position: absolute;/);
    expect(touch).toMatch(/inset-block: min\(0px, calc\(50% - 1\.375rem\)\);/);
    expect(touch).toMatch(/inset-inline: min\(-0\.25rem, calc\(50% - 1\.375rem\)\);/);
    // Show password sits 6px above its field: a larger touch there would take the field's.
    expect(css).not.toMatch(/\.vf-field-toggle::after/);
    // The caret's grows away from its tab's word.
    expect(firstRule(".vf-header-tabs .vf-nav-caret::after")).toMatch(
      /inset-inline: 0 min\(-0\.25rem, calc\(100% - 2\.75rem\)\);/,
    );
  });
});

describe("focus that can be seen", () => {
  // A text field showed focus only by its 1px edge turning blue.
  it("rings a focused field with the site's own ring", () => {
    const ring = firstRule(".vf-input:focus-visible");
    expect(ring).toMatch(/outline: 2px solid var\(--focus-ring\);/);
    expect(ring).toMatch(/outline-offset: 2px;/);
  });

  it("turns the header search's line into the ring's blue at twice its weight", () => {
    const line = firstRule(".vf-header-search:focus-within");
    expect(line).toMatch(/border-color: var\(--focus-ring\);/);
    expect(line).toMatch(/box-shadow: 0 1px 0 var\(--focus-ring\);/);
  });
});

describe("dropdowns and outlines alike everywhere", () => {
  it("draws every dropdown with the field's edge and one chevron, in both themes", () => {
    const select = firstRule("select.vf-input");
    expect(select).toMatch(/appearance: none;/);
    expect(select).toMatch(/-webkit-appearance: none;/);
    expect(select).toMatch(/background-image: url\("data:image\/svg\+xml/);
    const dark = firstRule('html[data-theme="dark"] select.vf-input');
    expect(dark).toMatch(/stroke='%23b9b4a8'/);
  });

  // On one line a long Church's name was cut on a phone, as "Römisch (lateinisch)" was in
  // larger text. The browser tests measure it: e2e/liturgical-today and account-settings.
  it("lets a dropdown's chosen words wrap, with room for them in larger text", () => {
    const select = firstRule("select.vf-input");
    expect(select).toMatch(/white-space: normal;/);
    expect(select).toMatch(/height: auto;/);
    expect(select).toMatch(/padding-inline: min\(0\.875rem, 4\.4vw\) min\(2\.25rem, 11\.25vw\);/);
    // 16px at the normal size (iOS zooms the page into anything smaller), then up to the
    // largest that holds "Syromalankarski".
    expect(select).toMatch(/font-size: min\(1rem, 8vw\);/);
    for (const theme of [select, firstRule('html[data-theme="dark"] select.vf-input')]) {
      expect(theme).toMatch(/background-position: right min\(0\.875rem, 4\.4vw\) center;/);
    }
  });

  // Cancel's 40% grey edge was 1.7:1 against the paper; every other outline is 3:1.
  it("gives Cancel the edge every outlined control has", () => {
    expect(firstRule(".vf-btn-cancel")).toMatch(/border-color: var\(--rule-control\);/);
    expect(firstRule('html[data-theme="dark"] .vf-btn-cancel')).toMatch(
      /border-color: var\(--rule-control\);/,
    );
  });
});

describe("nothing moving while a page loads", () => {
  it("holds the window below the header while a page is on its way", () => {
    const page = firstRule(".vf-loading-page");
    expect(page).toMatch(/min-height: calc\(100dvh - var\(--header-h\)\);/);
    // A browser without dvh still gets the room.
    expect(page).toMatch(/min-height: calc\(100vh - var\(--header-h\)\);/);
  });

  // At 200% text on a phone the calendar went 33px sideways until the day's readings came.
  it("keeps a placeholder within the page in larger text", () => {
    expect(firstRule(".vf-skeleton")).toMatch(/max-width: 100%;/);
  });

  it("draws a button not yet there at the button's size, in the placeholder's grey", () => {
    const control = firstRule(".vf-skeleton-control");
    expect(control).toMatch(/border-color: transparent;/);
    expect(control).toMatch(/pointer-events: none;/);
    expect(firstRule(".vf-skeleton-heading")).toMatch(/line-height: var\(--lh-heading\);/);
  });

  // Stripe's card form arrived in three steps, and the Give button dropped some 340px.
  it("holds the room of the Give page's card form, its loading line inside it", () => {
    expect(firstRule(".vf-give-card-mount")).toMatch(/min-height: 298px;/);
    expect(firstRule(".vf-give-card-loading")).toMatch(/position: absolute;/);
  });

  it("keeps a home part at least as tall as its placeholder once its day's text comes", () => {
    expect(firstRule(".vf-home-part-hold > *")).toMatch(/grid-area: 1 \/ 1;/);
    expect(firstRule(".vf-home-part-hold > .vf-home-part-reserve:not(:only-child)")).toMatch(
      /visibility: hidden;/,
    );
  });

  it("shows Share's outcome over the page, not in the button's own words", () => {
    const note = firstRule(".vf-share-note");
    expect(note).toMatch(/position: absolute;/);
    expect(note).toMatch(/pointer-events: none;/);
    expect(firstRule(".vf-share")).toMatch(/position: relative;/);
  });
});

describe("words not yet there", () => {
  // The Rosary's mysteries hold their room with one set's words drawn as grey bars,
  // a line at a time, so the block is the height its text will be and reads as loading.
  it("are drawn as the placeholder's bars, one per line, never as readable text", () => {
    const bars = firstRule(".vf-skeleton-text");
    expect(bars).toMatch(/color: transparent;/);
    expect(bars).toMatch(/box-decoration-break: clone;/);
    expect(bars).toMatch(/0\.62em no-repeat/);
    expect(bars).toMatch(/user-select: none;/);
    expect(firstRule('html[data-theme="dark"] .vf-skeleton-text')).toMatch(/0\.09/);
  });

  // Windows High Contrast turned the transparent words into CanvasText and dropped the
  // bars: before the Rosary woke, a reader saw "Today (Friday) the Sorrowful Mysteries
  // are prayed." and the five Sorrowful Mysteries, whatever the day.
  it("stay unseen in forced colours, where the browser would otherwise draw them", () => {
    expect(css).toMatch(
      /@media \(forced-colors: active\) \{\s*\.vf-skeleton-text \{\s*forced-color-adjust: none;\s*\}\s*\}/,
    );
  });
});

describe("a placeholder's label and row of buttons", () => {
  // Named apart from the page's own, at the same measures, so nothing that looks for the
  // page's label or buttons finds the placeholder's while both are in the document.
  it("take the measures of .vf-eyebrow and .vf-detail-actions", () => {
    const actions = firstRule(".vf-detail-actions");
    const held = firstRule(".vf-skeleton-actions");
    for (const declaration of [
      "display: flex;",
      "flex-wrap: wrap;",
      "align-items: center;",
      "gap: 0.5rem;",
      "margin-top: 0.875rem;",
    ]) {
      expect(actions).toContain(declaration);
      expect(held).toContain(declaration);
    }
    const label = firstRule(".vf-skeleton-eyebrow");
    expect(label).toMatch(/font-size: var\(--fs-label\);/);
    expect(label).toMatch(/line-height: var\(--lh-meta\);/);
    expect(firstRule(".vf-skeleton-eyebrow + .vf-detail-title")).toMatch(/margin-top: 0\.5rem;/);
  });
});

describe("the sign-up form, the acceptance page and the notice of an update, in larger text", () => {
  // "Geschäftsbedingungen" at 200% text pushed the acceptance page sideways and ran out of
  // the notice's button. e2e/agreement.spec.ts measures them in a browser.
  it("breaks a word too long for its line, at a hyphen where the line is narrow", () => {
    expect(firstRule(".vf-account")).toMatch(/overflow-wrap: break-word;/);
    expect(firstRule(".vf-terms-notice-actions .vf-btn")).toMatch(/overflow-wrap: anywhere;/);
    const at = css.indexOf("@container vf-terms-words (min-width: 5rem) and (max-width: 14rem) {");
    expect(at).toBeGreaterThan(-1);
    const block = css.slice(at, css.indexOf("\n  }\n", at));
    expect(block).toMatch(/\n {6}hyphens: auto;/);
    for (const part of [
      ".vf-account-lede",
      ".vf-consent-box > :last-child",
      ".vf-terms-updated > *",
      ".vf-terms-notice > .vf-notice > *",
    ]) {
      expect(block).toContain(part);
    }
  });

  // WebKit does not fall back on overflow-wrap when the first part it may leave before a
  // hyphen is wider than the line: the word runs past the edge. With four letters asked for
  // before the hyphen, "Geschäfts-" was that part, and the sign-up page went sideways.
  it("asks WebKit for no letters before a hyphen, and for no hyphens in a very short line", () => {
    for (const query of [
      "@container vf-terms-words (min-width: 5rem) and (max-width: 14rem) {",
      "@container vf-agreement (min-width: 5.9rem) and (max-width: 16rem) {",
    ]) {
      const at = css.indexOf(query);
      expect(at, query).toBeGreaterThan(-1);
      const block = css.slice(at, css.indexOf("\n  }\n", at));
      expect(block).toMatch(/\n {6}-webkit-hyphens: auto;/);
      expect(block).not.toContain("-webkit-hyphenate-limit-before");
    }
  });

  // Beside its box the control had 3em of line on a 320px phone at 300% text.
  it("puts the words of a box under it where the line is too short for both", () => {
    expect(firstRule(".vf-consent-box")).toMatch(/flex-wrap: wrap;/);
    const words = firstRule(".vf-consent-box > :last-child");
    expect(words).toMatch(/flex: 1 1 5\.5rem;/);
    expect(words).toMatch(/min-width: 0;/);
    expect(firstRule(".vf-consent-box")).toMatch(/\n {4}gap: 0\.75rem;/);
  });

  // Under the box the first words may be the link (Korean). Its margin of touch, in rem,
  // reached up over the box at 300% text, and a finger there opened the page instead.
  it("makes the link a 44px target that takes no more in larger text", () => {
    expect(firstRule(".vf-consent-terms .vf-link::after")).toMatch(
      /inset-block: min\(0px, calc\(50% - 22px\)\);/,
    );
  });

  // "Geschäftsbedingungen" is 8.7em, and a phone's margins leave it 90vw, less a scroll bar.
  it("keeps the longest word of the titles whole", () => {
    expect(cap(".vf-agreement-title")).toBeLessThanOrEqual(10);
    expect(css.indexOf("\n  .vf-agreement-title {")).toBeGreaterThan(
      css.indexOf("\n  .vf-detail-title {"),
    );
    expect(cap(".vf-account-title")).toBeLessThanOrEqual(10);
  });

  // In a grid WebKit keeps the legend at the width it first had, so turning the phone to
  // portrait left it wider than the page.
  it("keeps the birth date's fields out of a grid, so its name follows the page's width", () => {
    expect(firstRule(".vf-birth-date")).not.toMatch(/display: (grid|flex)/);
    expect(firstRule(".vf-birth-date > legend ~ * + *")).toMatch(/margin-top: 0\.5rem;/);
  });

  // "Used only to confirm your age. It is not saved." was the one faint line of the sign-up
  // page, which has no dimmed text beside what it asks (owner, 1.4).
  it("draws what the question is for in the ink of the fields' names", () => {
    const ink = (selector: string) => /(?<![-\w])color: ([^;]+);/.exec(firstRule(selector))?.[1];
    expect(ink(".vf-birth-date > .vf-form-note")).toBe(ink(".vf-label"));
    expect(ink(".vf-label")).toBe("var(--ink-soft)");
  });

  // Two equal halves cut the month's menu on a phone, "Choose a mo", in ten languages.
  it("gives the month the width its words need", () => {
    expect(firstRule(".vf-birth-date > .vf-field-pair")).toMatch(/display: flex;/);
    expect(firstRule(".vf-birth-date > .vf-field-pair > *")).toMatch(/flex: 1 1 auto;/);
    const menu = firstRule(".vf-birth-date > .vf-field-pair select.vf-input");
    // 16px at the normal size (iOS zooms the page into anything smaller), then up to the
    // largest that holds "Choisissez un mois".
    expect(menu).toMatch(/font-size: min\(1rem, 6\.8vw\);/);
  });
});

describe("the Agreement's pages on a phone, at 400% zoom and in larger text", () => {
  // At 200% text on a phone the long words of the contents list pushed the page sideways
  // ("Nutzungsbedingungen"), and the tables' last column was off the screen.
  // e2e/agreement.spec.ts measures both pages in every language.
  it("breaks a long word rather than push the page sideways", () => {
    const text = firstRule(".vf-agreement");
    expect(text).toMatch(/container: vf-agreement \/ inline-size;/);
    expect(text).toMatch(/overflow-wrap: break-word;/);
  });

  it("stands each row of a table by itself, its column names still in the page", () => {
    const at = css.indexOf("@container vf-agreement-table (max-width: 26rem) {");
    expect(at).toBeGreaterThan(-1);
    const block = css.slice(at, css.indexOf("\n  }\n", at));
    expect(block).toMatch(
      /\.vf-agreement-table :is\(table, tbody, tr, th, td\) \{\s*display: block;/,
    );
    const names = /\.vf-agreement-table thead \{([^}]*)\}/.exec(block)?.[1] ?? "";
    expect(names).toMatch(/clip-path: inset\(50%\);/);
    expect(names).not.toMatch(/display: none|visibility/);
  });
});

describe("the footer's links on a phone (the owner, 2026-12-05)", () => {
  // On an iPhone the fourth link had dropped to a second line: 20px apart in 14px type the
  // five needed 385px, and a 320px screen has 288px. The gap is the widest that still holds
  // the Polish row ("Wesprzyj … Regulamin, Prywatność") on one line at 375px.
  // e2e/footer.spec.ts measures the row in a browser at each phone width.
  it("narrows the space between the links, their padding and their type with the screen", () => {
    const row = firstRule(".vf-footer-links");
    expect(row).toMatch(/flex-wrap: wrap;/);
    expect(row).toMatch(/gap: 0 clamp\(0\.125rem, 8\.4vw - 1\.56rem, 1\.25rem\);/);
    const link = firstRule(".vf-footer-link");
    expect(link).toMatch(/padding-inline: clamp\(0\.125rem, 3\.2vw - 0\.5rem, 0\.25rem\);/);
    // 12px at 320px, 14px from 430px; the bounds are in rem, so enlarged text still grows.
    expect(link).toMatch(/font-size: clamp\(0\.75rem, 0\.375rem \+ 1\.875vw, 0\.875rem\);/);
  });

  it("keeps each link a 44px target that wraps rather than runs off the screen", () => {
    const link = firstRule(".vf-footer-link");
    expect(link).toMatch(/min-height: 2\.75rem;/);
    expect(link).toMatch(/min-width: 2\.75rem;/);
    // A label alone on its line may still break: never held to one line past the edge.
    expect(link).toMatch(/overflow-wrap: anywhere;/);
    expect(link).not.toMatch(/white-space: nowrap/);
    expect(link).not.toMatch(/outline/);
  });
});
