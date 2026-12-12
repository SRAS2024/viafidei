/**
 * A page's title is the first thing a screen reader says when the page opens, and the name of
 * its tab, so it is in the reader's language like the rest. Six pages kept one English title
 * for everybody: log in, forgot password, reset password, the sacraments, the saints of the
 * day and the liturgical calendar. So did the timeline, whose title stood in a constant, where
 * this test did not look.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import ts from "typescript";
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
import { generateMetadata as history } from "@/app/history/page";
import { generateMetadata as calendar } from "@/app/liturgical-calendar/page";
import { generateMetadata as logIn } from "@/app/login/page";
import { generateMetadata as home } from "@/app/page";
import { generateMetadata as resetPassword } from "@/app/reset-password/page";
import { generateMetadata as sacraments } from "@/app/sacraments/(list)/page";
import { generateMetadata as saintsToday } from "@/app/saints/today/page";

/** The administrator's console is in English alone; the root layout's title is the site's name. */
const ENGLISH_ON_PURPOSE = ["src/app/admin/", "src/app/layout.tsx"];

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

/**
 * The titles that are text in a page's own code: at `title:` itself, or in a constant it
 * names. What stands in ${…} is put there by the page, which takes it from the dictionaries.
 */
function titlesWrittenOut(source: string): string[] {
  const tree = ts.createSourceFile("page.tsx", source, ts.ScriptTarget.Latest, true);
  const constants = new Map<string, ts.Expression>();
  const titles: ts.Expression[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
      constants.set(node.name.text, node.initializer);
    }
    if (ts.isPropertyAssignment(node) && node.name.getText(tree) === "title") {
      titles.push(node.initializer);
    }
    if (ts.isShorthandPropertyAssignment(node) && node.name.text === "title") {
      titles.push(node.name);
    }
    ts.forEachChild(node, visit);
  };
  visit(tree);
  const written = (node: ts.Expression | undefined, seen = new Set<string>()): string => {
    if (!node) return "";
    if (ts.isStringLiteralLike(node)) return node.text;
    if (ts.isTemplateExpression(node)) {
      return [node.head.text, ...node.templateSpans.map((span) => span.literal.text)].join("");
    }
    if (ts.isIdentifier(node) && !seen.has(node.text)) {
      return written(constants.get(node.text), seen.add(node.text));
    }
    return "";
  };
  return titles.map((node) => written(node)).filter((text) => /\p{L}/u.test(text));
}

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

  it.each([
    ["en", "Church History"],
    ["de", "Kirchengeschichte"],
    ["fr", "Histoire de l’Église"],
    ["ko", "교회사"],
  ])("name the timeline as its heading does: %s", async (locale, title) => {
    reader.locale = locale;
    expect((await history({})).title).toBe(title);
  });

  it.each([
    ["en", "Via Fidei · The Way of Faith"],
    ["de", "Via Fidei · Der Weg des Glaubens"],
    ["ko", "Via Fidei · 믿음의 길"],
    ["la", "Via Fidei"],
  ])("say the site's name and what it means on the front page: %s", async (locale, title) => {
    reader.locale = locale;
    expect((await home()).title).toEqual({ absolute: title });
  });

  it("are written out in no page of the public site", () => {
    const pages = filesOf(/(^|\/)(page|layout)\.tsx$/).filter(
      (file) => !ENGLISH_ON_PURPOSE.some((path) => file.startsWith(path)),
    );
    expect(pages.length).toBeGreaterThan(50);
    const fixed = pages.filter((file) => titlesWrittenOut(readFileSync(file, "utf8")).length > 0);
    expect(fixed).toEqual([]);
  });

  it("are found where a page keeps one in a constant, or beside words it looks up", () => {
    const page = (code: string) => titlesWrittenOut(code);
    expect(page('const TITLE = "Church History"; const m = { title: TITLE };')).toEqual([
      "Church History",
    ]);
    expect(page("const title = `${name} of the day`; const m = { title };")).toEqual([
      " of the day",
    ]);
    expect(page('const m = { title: t("nav.saints") };')).toEqual([]);
    expect(page("const m = { title: `${view.title}: ${t(key)}` };")).toEqual([]);
  });

  // A page without one has the site's name for a title: an earlier version of the Agreement
  // did, so a reader who opened one heard only "Via Fidei".
  it("are missing from no page of the public site, but two that lead elsewhere", () => {
    const untitled = filesOf(/(^|\/)page\.tsx$/)
      .filter((file) => !file.startsWith("src/app/admin/"))
      .filter((file) => !/\btitle\b|Metadata\(\s*\w/.test(metadataOf(readFileSync(file, "utf8"))));
    expect(untitled).toEqual([
      "src/app/i/[id]/page.tsx",
      "src/app/liturgy-history/(list)/page.tsx",
    ]);
  });
});
