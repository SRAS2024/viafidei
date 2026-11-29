/**
 * Copies the website's interface dictionaries (src/lib/i18n/dictionaries) into the app, so
 * the app says exactly what the website says for every shared word.
 *
 *   npm run i18n:sync    writes src/i18n/site/<locale>.json
 *   npm run i18n:check   fails (exit 1) when the copies differ from the website's dictionaries
 *
 * en.json holds every English string; each other locale holds only the strings that differ
 * from English (the website itself falls back to English for the rest), which keeps the app
 * small. The check also fails when the website's language list and the app's differ.
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";

import { DICTIONARIES } from "../../src/lib/i18n/dictionaries/index";
import { SUPPORTED_LOCALES as SITE_LOCALES } from "../../src/lib/i18n/locales";
import { SUPPORTED_LOCALES as APP_LOCALES } from "../src/i18n/locales";

const OUT = path.join(__dirname, "..", "src", "i18n", "site");

function sorted(obj: Record<string, string>): Record<string, string> {
  return Object.fromEntries(
    Object.keys(obj)
      .sort()
      .map((k) => [k, obj[k]]),
  );
}

export function buildSiteFiles(): Record<string, string> {
  const en = DICTIONARIES.en;
  const files: Record<string, string> = {};
  for (const locale of SITE_LOCALES) {
    const dict = DICTIONARIES[locale];
    const body =
      locale === "en"
        ? sorted(en)
        : sorted(Object.fromEntries(Object.entries(dict).filter(([k, v]) => en[k] !== v)));
    files[`${locale}.json`] = JSON.stringify(body, null, 2) + "\n";
  }
  return files;
}

function main(): void {
  const check = process.argv.includes("--check");
  const problems: string[] = [];
  if (JSON.stringify([...SITE_LOCALES]) !== JSON.stringify([...APP_LOCALES])) {
    problems.push(
      `language lists differ: website ${SITE_LOCALES.join(",")} / app ${APP_LOCALES.join(",")}`,
    );
  }
  const files = buildSiteFiles();
  if (!check) mkdirSync(OUT, { recursive: true });
  for (const [name, text] of Object.entries(files)) {
    const file = path.join(OUT, name);
    if (check) {
      const current = existsSync(file) ? readFileSync(file, "utf8") : "";
      if (current !== text) problems.push(`${name} is out of date with the website`);
    } else {
      writeFileSync(file, text);
    }
  }
  if (problems.length) {
    console.error(problems.map((p) => `i18n: ${p}`).join("\n"));
    console.error("Run `npm run i18n:sync` in mobile/ and commit the result.");
    process.exit(1);
  }
  console.log(check ? "i18n: the app's copy matches the website" : `i18n: wrote ${OUT}`);
}

main();
