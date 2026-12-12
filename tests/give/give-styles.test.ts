/**
 * The Give page's own styles (src/app/globals.css): the chosen amount takes the site's
 * selection blue like the Favorite button and the Latin and Greek chips, and the accepted
 * card marks sit on equal light plates. CSS has no runtime here, so these read the rules.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const css = readFileSync(join(process.cwd(), "src", "app", "globals.css"), "utf8");

/** The declarations of the first rule whose selector is exactly `selector`. */
function rule(selector: string): string {
  const start = css.indexOf(`${selector} {`);
  expect(start, selector).toBeGreaterThan(-1);
  return css.slice(start, css.indexOf("}", start));
}

describe("the chosen amount", () => {
  const checked = ".vf-give-choice:has(input:checked)";

  it("fills with the action blue and a white label, as a pressed button does", () => {
    const light = rule(checked);
    expect(light).toContain("background: var(--action-blue)");
    expect(light).toContain("border-color: var(--action-blue)");
    expect(light).toContain("color: #ffffff");
  });

  it("deepens under the pointer", () => {
    const hover = rule(`${checked}:hover`);
    expect(hover).toContain("background: var(--action-blue-hover)");
  });

  it("takes the lighter blue and the light edge on the charcoal, at rest and under the pointer", () => {
    expect(rule(`html[data-theme="dark"] ${checked}`)).toMatch(
      /background: var\(--btn-blue\);\s*border-color: var\(--link\)/,
    );
    expect(rule(`html[data-theme="dark"] ${checked}:hover`)).toMatch(
      /background: var\(--btn-blue-hover\);\s*border-color: var\(--link\)/,
    );
  });

  it("takes the system's selected colours in forced colours", () => {
    const forced = css.slice(css.indexOf("@media (forced-colors: active) {\n    .vf-give-choice"));
    const body = forced.slice(0, forced.indexOf("}", forced.indexOf("{\n      forced")));
    expect(body).toContain("forced-color-adjust: none");
    expect(body).toContain("background: Highlight !important");
    expect(body).toContain("color: HighlightText !important");
    // The focus ring around it in the system's text colour: the site's blue ring, set
    // later at the same weight, measured 2:1 on a dark system canvas in Chromium.
    expect(body).toContain("outline-color: CanvasText !important");
  });

  it("keeps the check mark, so the choice is never colour alone", () => {
    expect(css).toMatch(/\.vf-give-choice:has\(input:checked\) span::before \{\s*content: "✓ "/);
  });
});

describe("the accepted card marks", () => {
  it("sit in a wrapping row, each on a white plate of one size", () => {
    expect(rule(".vf-give-brands")).toMatch(/display: flex;\s*flex-wrap: wrap/);
    const plate = rule(".vf-give-brand");
    expect(plate).toContain("background: #ffffff");
    expect(plate).toContain("aspect-ratio: 39 / 25");
    expect(plate).toContain("height: 2rem");
  });

  it("keep the white plate in forced colours, where Visa's blue and Discover's black would sink", () => {
    const at = css.indexOf("@media (forced-colors: active) {\n    .vf-give-brand {");
    expect(at, "a forced-colours rule for the plate").toBeGreaterThan(-1);
    expect(css.slice(at, css.indexOf("}", at))).toContain("forced-color-adjust: none");
  });
});
