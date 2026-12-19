/**
 * The e2e tests of today's saints (e2e/liturgical-today.spec.ts) stand aside on a day with no
 * saints by waiting for the words /saints/today shows then. The page's words changed and the
 * test's copy of them did not, so on such days the tests failed instead of standing aside
 * (e2e runs only on main, where nobody saw it before a release). The test now reads the words
 * from the dictionary key the page shows them by; this pins that, where no browser is needed.
 */
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { createTranslator } from "@/lib/i18n/translator";

const spec = readFileSync("e2e/liturgical-today.spec.ts", "utf8");
const page = readFileSync("src/app/saints/today/page.tsx", "utf8");

/** The body of the e2e helper that decides whether the day has saints. */
function helperBody(): string {
  const start = spec.indexOf("async function skipWithoutSaints");
  expect(start).toBeGreaterThanOrEqual(0);
  return spec.slice(start, spec.indexOf("\n}\n", start));
}

describe("the saints e2e tests' day without saints", () => {
  it("waits for the words the page shows, by the dictionary key the page shows them by", () => {
    expect(page).toContain('emptyMessage={t("saints.today.none")}');
    expect(spec).toContain('createTranslator("en")("saints.today.none")');
    expect(helperBody()).toContain("page.getByText(NO_SAINTS_TODAY)");
  });

  it("holds no sentence of its own that could drift from the page's", () => {
    expect(helperBody()).not.toMatch(/getByText\(\s*["'`]/);
    // The words are the English site's, as the e2e browser reads the page.
    expect(createTranslator("en")("saints.today.none")).not.toBe("saints.today.none");
  });
});
