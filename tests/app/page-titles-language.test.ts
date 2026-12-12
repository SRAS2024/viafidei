/**
 * A page's title is the first thing a screen reader says when the page opens, and the name of
 * its tab, so it is in the reader's language like the rest. Six pages kept one English title
 * for everybody: log in, forgot password, reset password, the sacraments, the saints of the
 * day and the liturgical calendar.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const reader = vi.hoisted(() => ({ locale: "en" }));
vi.mock("@/lib/i18n/server", async () => {
  const { createTranslator } = await import("@/lib/i18n/translator");
  return {
    getTranslator: async () => ({
      t: createTranslator(reader.locale as never),
      locale: reader.locale,
    }),
  };
});

import { generateMetadata as forgotPassword } from "@/app/forgot-password/page";
import { generateMetadata as calendar } from "@/app/liturgical-calendar/page";
import { generateMetadata as logIn } from "@/app/login/page";
import { generateMetadata as resetPassword } from "@/app/reset-password/page";
import { generateMetadata as sacraments } from "@/app/sacraments/(list)/page";
import { generateMetadata as saintsToday } from "@/app/saints/today/page";

/**
 * The administrator's console is in English alone; the root layout's title is the site's name;
 * and the daily readings are an English page, title and all: the Douay-Rheims text, the Mass's
 * name and the words around them.
 */
const ENGLISH_ON_PURPOSE = [
  "src/app/admin/",
  "src/app/layout.tsx",
  "src/app/liturgy/readings/page.tsx",
];

const filesOf = (name: RegExp) =>
  readdirSync("src/app", { recursive: true, encoding: "utf8" })
    .filter((file) => name.test(file))
    .map((file) => join("src/app", file))
    .sort();

/** What a page says of itself to the browser: its `metadata`, or the body of its `generateMetadata`. */
const metadataOf = (source: string) =>
  /export const metadata\b[^;]*;/.exec(source)?.[0] ??
  /export (?:async )?function generateMetadata\b[^{]*\{[\s\S]*?\n\}\n/
    .exec(source)?.[0]
    .replace(/^.*generateMetadata/, "") ??
  "";

beforeEach(() => {
  reader.locale = "en";
});

describe("page titles", () => {
  it.each([
    ["en", "Log in", "Forgot password", "Reset password", "Sacraments", "Liturgical Calendar"],
    [
      "es",
      "Iniciar sesión",
      "Contraseña olvidada",
      "Restablecer la contraseña",
      "Sacramentos",
      "Calendario litúrgico",
    ],
    ["ko", "로그인", "비밀번호 찾기", "비밀번호 재설정", "성사", "전례력"],
  ])("are in the reader's language: %s", async (locale, ...titles) => {
    reader.locale = locale;
    const pages = [logIn, forgotPassword, resetPassword, sacraments, calendar];
    const found = await Promise.all(pages.map(async (page) => (await page()).title));
    expect(found).toEqual(titles);
  });

  it("names the saints of the day as the page's heading does", async () => {
    reader.locale = "pl";
    expect((await saintsToday()).title).toBe("Święci dnia");
  });

  it("are written out in no page of the public site", () => {
    const pages = filesOf(/(^|\/)(page|layout)\.tsx$/).filter(
      (file) => !ENGLISH_ON_PURPOSE.some((path) => file.startsWith(path)),
    );
    expect(pages.length).toBeGreaterThan(50);
    // What stands in ${…} is put there by the page, which takes it from the dictionaries.
    const fixed = pages.filter((file) =>
      /\btitle: ["'`][^"'`]*\p{L}/u.test(readFileSync(file, "utf8").replace(/\$\{[^}]*\}/g, "")),
    );
    expect(fixed).toEqual([]);
  });

  // A page without one has the site's name for a title: an earlier version of the Agreement
  // did, so a reader who opened one heard only "Via Fidei".
  it("are missing from no page of the public site, but the front page and two that lead elsewhere", () => {
    const untitled = filesOf(/(^|\/)page\.tsx$/)
      .filter((file) => !file.startsWith("src/app/admin/"))
      .filter((file) => !/\btitle\b|Metadata\(\s*\w/.test(metadataOf(readFileSync(file, "utf8"))));
    expect(untitled).toEqual([
      "src/app/i/[id]/page.tsx",
      "src/app/liturgy-history/(list)/page.tsx",
      "src/app/page.tsx",
    ]);
  });
});
