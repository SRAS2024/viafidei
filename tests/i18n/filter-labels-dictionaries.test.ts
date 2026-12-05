/**
 * Every list's filter is named in the reader's language: the name a screen reader gives
 * the chips' group (ariaLabel) and the folded filter's button (triggerLabel, "Filter"
 * otherwise) come from the dictionaries, never from a word written in the page. Read from
 * the pages' source, since a forgotten one puts English on every translated page.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

import { describe, expect, it } from "vitest";

import { DICTIONARIES } from "@/lib/i18n/dictionaries";
import { SUPPORTED_LOCALES } from "@/lib/i18n/locales";

const APP = join(process.cwd(), "src", "app");

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) walk(path, out);
    else if (entry.name.endsWith(".tsx")) out.push(path);
  }
  return out;
}

/** Each <FilterChips …/> on a reader's page (the admin portal's are not), with its props. */
const USES = walk(APP)
  .filter((file) => !file.includes(`${sep}admin${sep}`))
  .flatMap((file) =>
    [...readFileSync(file, "utf8").matchAll(/<FilterChips\s([\s\S]*?)\/>/g)].map((match) => ({
      file: relative(process.cwd(), file),
      props: match[1]!,
    })),
  );

describe("every list's filter, named in the reader's language", () => {
  it("finds the lists' filters", () => {
    expect(USES.length).toBeGreaterThanOrEqual(11);
  });

  it.each(USES)("names the group and the button in $file from the dictionaries", ({ props }) => {
    expect(props).toMatch(/\bariaLabel=\{/);
    expect(props).not.toMatch(/\bariaLabel="/);
    expect(props).toMatch(/\btriggerLabel=\{/);
  });

  it("has each list's group name in every language", () => {
    const keys = Object.keys(DICTIONARIES.en).filter((key) => key.startsWith("listFilter."));
    expect(keys.length).toBeGreaterThanOrEqual(9);
    for (const locale of SUPPORTED_LOCALES.filter((l) => l !== "en")) {
      for (const key of [...keys, "common.filter", "prayers.filter.label"]) {
        expect(DICTIONARIES[locale][key], `${locale} ${key}`).toBeTruthy();
        expect(DICTIONARIES[locale][key], `${locale} ${key}`).not.toBe(DICTIONARIES.en[key]);
      }
    }
  });
});
