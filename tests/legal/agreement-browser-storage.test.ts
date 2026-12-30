/**
 * Section 32 of the Agreement names everything the website keeps in a browser: each cookie,
 * and what browser storage holds. This reads the website's code and fails when it gains a
 * cookie, or a file that uses browser storage, that the section does not name. Say it in
 * section 32 first (a new version of the Agreement), then here.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

import { describe, expect, it } from "vitest";

import { agreementDocument } from "@/lib/legal/agreement";
import { plainText, type AgreementBlock } from "@/lib/legal/markdown";

const ROOT = process.cwd();

const sources = readdirSync(join(ROOT, "src"), { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile() && /\.tsx?$/.test(entry.name))
  .map((entry) => join(entry.parentPath, entry.name))
  .map((path) => ({
    path: relative(ROOT, path).split("\\").join("/"),
    code: readFileSync(path, "utf8"),
  }));

const section32 = agreementDocument("en").parts[1]!.sections.find((s) => s.number === 32)!;
const table = section32.blocks.find((block) => block.kind === "table") as Extract<
  AgreementBlock,
  { kind: "table" }
>;
const said = section32.blocks
  .flatMap((block) => (block.kind === "paragraph" ? [plainText(block.runs)] : []))
  .join("\n");

/** The words of section 32 that cover each file using session or local storage. */
const STORAGE: Readonly<Record<string, RegExp>> = {
  "src/components/ui/PrayerLanguageChips.tsx": /the prayer language you chose/,
  "src/app/saints/today/TodayDateLabel.tsx": /your place in today's saints and readings/,
  "src/app/liturgy/readings/TodayDateSync.tsx": /your place in today's saints and readings/,
  "src/app/profile/journal/journal-save.tsx": /an unsent journal draft/,
  "src/lib/give/paths.ts": /the time the Give page last reloaded itself/,
  "src/components/pray-along/rate-store.ts": /the pray-along speed/,
  "src/lib/legal/terms-notice-store.ts": /which update notices you have closed/,
};

/**
 * The admin console is opened by Averentium's own admins only, never by the visitors and members
 * the section speaks to. One support page there remembers whether single-letter shortcuts are on.
 */
const CONSOLE = /^src\/(app|components)\/admin\//;

describe("section 32, cookies and browser storage", () => {
  it("names every cookie the website sets, and no other of its own", () => {
    const set = new Set(
      sources.flatMap(({ code }) =>
        [...code.matchAll(/\b[A-Z_]*COOKIE[A-Z_]* = "([^"]+)"/g)].map((match) => match[1]!),
      ),
    );
    expect(set.size).toBeGreaterThan(5);
    const named = table.rows
      .map((row) => plainText(row[0]!).trim())
      .filter((name) => !name.startsWith("stripe_"));
    expect(named.sort()).toEqual([...set].sort());
  });

  it("says how long each cookie stays", () => {
    const stays = Object.fromEntries(
      table.rows.map((row) => [plainText(row[0]!).trim(), plainText(row[2]!).trim()]),
    );
    const code = (path: string) => sources.find((source) => source.path === path)!.code;
    const YEAR = "60 * 60 * 24 * 365";

    // iron-session's own time, 14 days, which the website's options leave as it is.
    expect(stays["vf_session"]).toBe("Until you log out, or 14 days");
    expect(code("src/lib/auth/session.ts")).not.toMatch(/\bttl\b/);

    for (const name of ["vf_theme", "vf_rite", "vf_country"]) {
      expect(stays[name], name).toBe("1 year, and removed when you log out");
    }
    expect(code("src/lib/i18n/theme-cookie.ts")).toContain(`ONE_YEAR_SECONDS = ${YEAR};`);
    expect(code("src/lib/i18n/rite-cookie.ts")).toContain(`maxAge: ${YEAR},`);

    // After Log out of every device, and after an account is deleted, the language stays for the
    // page that says so.
    expect(stays["vf_locale"]).toBe("1 year, and removed within a minute after you log out");
    expect(code("src/lib/i18n/cookie.ts")).toContain(`maxAge: ${YEAR},`);
    expect(code("src/lib/i18n/preference-cookies.ts")).toContain("ARRIVAL_SECONDS = 60;");

    expect(stays["vf_dev_id"]).toBe("1 year");
    expect(code("src/middleware.ts")).toContain(`DEVICE_CREDENTIAL_MAX_AGE_S = ${YEAR};`);

    expect(stays["vf_form_flash"]).toBe("60 seconds");
    expect(code("src/lib/auth/form-flash.ts")).toContain("FORM_FLASH_TTL_SECONDS = 60;");
  });

  it("names what each file that uses browser storage keeps there", () => {
    const using = sources
      .filter(({ code }) => /\b(local|session)Storage\b\s*[.[]/.test(code))
      .map(({ path }) => path);
    expect(using.length).toBeGreaterThan(4);
    expect(using.filter((path) => !CONSOLE.test(path) && !(path in STORAGE))).toEqual([]);
    expect(using.filter((path) => CONSOLE.test(path))).toEqual([
      "src/components/admin/support/ticket/Shortcuts.tsx",
    ]);
    for (const [path, words] of Object.entries(STORAGE)) expect(said, path).toMatch(words);
    // Nothing is kept in any other kind of browser storage.
    expect(
      sources.filter(({ code }) => /\bindexedDB\b|\bcaches\.open\(/.test(code)).map((s) => s.path),
    ).toEqual([]);
  });
});
