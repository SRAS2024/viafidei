/**
 * 1.4 polish over the whole app, the new pages with the rest (design section 5): a date, a time
 * or a figure is written in the reader's language at one place (src/i18n/format.ts), so a page
 * added later cannot bring back an English month on a Latin page or "20137" in a German one.
 */
import fs from "node:fs";
import path from "node:path";

import { SUPPORTED_LOCALES, translate, type MessageKey } from "@/i18n";
import { formatNumber } from "@/i18n/format";

const ROOT = path.join(__dirname, "..");

function sources(dir: string): string[] {
  return fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((entry) => {
    const at = path.posix.join(dir, entry.name);
    if (entry.isDirectory()) return sources(at);
    return /\.tsx?$/.test(entry.name) ? [at] : [];
  });
}

it("these files alone ask the phone for dates and figures, each by a name it knows", () => {
  const asks = /Intl\.(?:DateTimeFormat|NumberFormat)\(|\.toLocale(?:Date|Time)?String\(/;
  expect(
    [...sources("app"), ...sources("src")]
      .filter((file) => asks.test(fs.readFileSync(path.join(ROOT, file), "utf8")))
      .sort(),
  ).toEqual([
    // The clock, by intlTag.
    "src/components/TimeStepper.tsx",
    "src/i18n/format.ts",
    // A time zone's parts and the phone's own zone: worked with, never shown.
    "src/reminders/model.ts",
    "src/screens/time.ts",
  ]);
});

it.each([
  "error.tooLong",
  "site:profile.journal.titleTooLong",
  "site:profile.journal.bodyTooLong",
] as const satisfies readonly MessageKey[])(
  "%s: both amounts are in the reader's figures, in every language",
  (key) => {
    for (const locale of SUPPORTED_LOCALES) {
      const said = translate(locale, key, { count: 24_137, max: 24_000 });
      expect(said).toContain(formatNumber(24_137, locale));
      expect(said).toContain(formatNumber(24_000, locale));
    }
  },
);
