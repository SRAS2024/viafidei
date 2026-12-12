/**
 * Every translation of the Via Fidei Agreement keeps the English text's shape: the same
 * three parts with the same anchors, the same section numbers in each part, the same
 * paragraphs, lists (with the same number of items) and tables in each section, the
 * same links and email addresses, every figure the English gives, and the version
 * tokens. English governs, and each translation says so before anything else.
 */
import { describe, expect, it } from "vitest";

import { SUPPORTED_LOCALES } from "@/lib/i18n/locales";
import { AGREEMENT_SOURCES } from "@/lib/legal/agreement-text.generated";
import {
  AGREEMENT_EFFECTIVE_DATE,
  AGREEMENT_VERSION,
  agreementDocument,
  agreementTextFor,
  currentAgreement,
  englishAgreement,
  formatEffectiveDate,
} from "@/lib/legal/agreement";
import {
  PART_IDS,
  parseAgreement,
  plainText,
  type AgreementBlock,
  type InlineRun,
} from "@/lib/legal/markdown";

const translations = Object.keys(AGREEMENT_SOURCES).filter((l) => l !== "en");

/** What a block's shape is, without its words. */
function shape(block: AgreementBlock): string {
  if (block.kind === "paragraph") return "paragraph";
  if (block.kind === "list") return `list:${block.items.length}`;
  return `table:${block.head.length}x${block.rows.length}`;
}

function runsOf(blocks: readonly AgreementBlock[]): InlineRun[][] {
  return blocks.flatMap((b) =>
    b.kind === "paragraph" ? [b.runs] : b.kind === "list" ? b.items : [...b.head, ...b.rows.flat()],
  );
}

function hrefs(blocks: readonly AgreementBlock[]): string[] {
  return runsOf(blocks)
    .flat()
    .flatMap((r) => (r.href ? [r.href] : []))
    .sort();
}

/** Every figure written in digits ("21", "30", "100", "668.50", "2019"). */
function figures(blocks: readonly AgreementBlock[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const runs of runsOf(blocks)) {
    for (const m of plainText(runs).matchAll(/\d+(?:\.\d+)?/g)) {
      counts.set(m[0], (counts.get(m[0]) ?? 0) + 1);
    }
  }
  return counts;
}

/** The cookie names in the cookie table, Stripe's among them, which stay as they are. */
function cookieNames(blocks: readonly AgreementBlock[]): string[] {
  return runsOf(blocks)
    .map((runs) => plainText(runs).trim())
    .filter((text) => /^(vf|stripe)_[a-z_]+(, stripe_[a-z_]+)*$/.test(text));
}

const en = agreementDocument("en");

describe("the Agreement's translations", () => {
  it("cover every language of the site", () => {
    expect(Object.keys(AGREEMENT_SOURCES).sort()).toEqual([...SUPPORTED_LOCALES].sort());
  });

  it.each(translations)("%s: is its own text of this version, hashed as served", (locale) => {
    const source = AGREEMENT_SOURCES[locale]!;
    expect(source.split("{{VERSION}}")).toHaveLength(2);
    expect(source.split("{{EFFECTIVE_DATE}}")).toHaveLength(2);
    const text = agreementTextFor(locale)!;
    expect(text.locale).toBe(locale);
    expect(text.version).toBe(AGREEMENT_VERSION);
    expect(text.body).not.toMatch(/\{\{[A-Z_]+\}\}/);
    expect(text.body).toContain(AGREEMENT_VERSION);
    expect(text.body).toContain(formatEffectiveDate(AGREEMENT_EFFECTIVE_DATE, locale));
    expect(text.sha256).not.toBe(englishAgreement().sha256);
    const shown = currentAgreement(locale);
    expect(shown).toMatchObject({ locale, translated: true, shownSha256: text.sha256 });
    // An acceptance always names the governing English text.
    expect(shown.sha256).toBe(englishAgreement().sha256);
  });

  it.each(translations)("%s: keeps the names that are not translated", (locale) => {
    const { body, title } = agreementTextFor(locale)!;
    // German joins the name into a compound ("Via-Fidei-Vereinbarung"); the name itself is unchanged.
    expect(title).toMatch(/Via[ -]Fidei/);
    for (const name of [
      "AVERENTIUM LLC",
      "Averentium",
      "Via Fidei",
      "Stripe",
      "Railway",
      "Resend",
    ]) {
      expect(body).toContain(name);
    }
    expect(body).toContain("support@averentium.com");
    expect(body).toContain("https://etviafidei.com/account-deletion");
  });

  it.each(translations)("%s: has the same parts, anchors and section numbers", (locale) => {
    const doc = agreementDocument(locale);
    expect(doc.parts.map((p) => [p.id, p.number])).toEqual(en.parts.map((p) => [p.id, p.number]));
    expect(doc.parts.map((p) => p.id)).toEqual(Object.values(PART_IDS));
    doc.parts.forEach((part, i) => {
      const enPart = en.parts[i]!;
      expect(part.sections.map((s) => [s.id, s.number])).toEqual(
        enPart.sections.map((s) => [s.id, s.number]),
      );
      for (const s of part.sections) expect(s.heading).toMatch(new RegExp(`^${s.number}\\. \\S`));
      expect(part.blocks.map(shape)).toEqual(enPart.blocks.map(shape));
    });
    expect(doc.parts.flatMap((p) => p.sections)).toHaveLength(53);
  });

  it.each(translations)("%s: says first that the English text governs", (locale) => {
    const doc = agreementDocument(locale);
    // One paragraph more than the English, before everything else: the notice.
    expect(doc.preamble.map(shape)).toEqual(["paragraph", ...en.preamble.map(shape)]);
    expect(hrefs(doc.preamble)).toEqual(hrefs(en.preamble));
  });

  it.each(translations)(
    "%s: each section has the English's paragraphs, lists, tables, links and figures",
    (locale) => {
      const doc = agreementDocument(locale);
      const problems: string[] = [];
      doc.parts.forEach((part, i) => {
        part.sections.forEach((s, j) => {
          const enSection = en.parts[i]!.sections[j]!;
          const where = `${locale} section ${s.number}`;
          if (s.blocks.map(shape).join() !== enSection.blocks.map(shape).join()) {
            problems.push(
              `${where}: blocks ${s.blocks.map(shape).join()} != ${enSection.blocks.map(shape).join()}`,
            );
          }
          if (hrefs(s.blocks).join() !== hrefs(enSection.blocks).join()) {
            problems.push(
              `${where}: links ${hrefs(s.blocks).join()} != ${hrefs(enSection.blocks).join()}`,
            );
          }
          if (cookieNames(s.blocks).join() !== cookieNames(enSection.blocks).join()) {
            problems.push(`${where}: cookie names differ`);
          }
          const ours = figures(s.blocks);
          for (const [figure, count] of figures(enSection.blocks)) {
            if ((ours.get(figure) ?? 0) < count) {
              problems.push(`${where}: figure ${figure} x${count}, has ${ours.get(figure) ?? 0}`);
            }
          }
        });
      });
      expect(problems).toEqual([]);
    },
  );

  it("compares the cookies it names, the website's own and Stripe's", () => {
    const s32 = en.parts[1]!.sections.find((s) => s.number === 32)!;
    expect(cookieNames(s32.blocks)).toContain("vf_session");
    expect(cookieNames(s32.blocks)).toContain("stripe_mid, stripe_sid");
  });

  it.each(translations)("%s: leaves nothing in English", (locale) => {
    /** Every title, sentence, list item and table cell of more than three words. */
    const said = (doc: typeof en) =>
      [
        doc.title,
        ...runsOf(doc.preamble).map(plainText),
        ...doc.parts.flatMap((part) => [
          part.heading,
          ...runsOf(part.blocks).map(plainText),
          ...part.sections.flatMap((s) => [s.heading, ...runsOf(s.blocks).map(plainText)]),
        ]),
        // Names, figures and addresses are the same everywhere; a sentence never is.
      ].filter((text) => text.trim().split(/\s+/).length > 3);
    const english = new Set(said(en));
    expect(english.size).toBeGreaterThan(250);
    expect(said(agreementDocument(locale)).filter((text) => english.has(text))).toEqual([]);
  });

  it("reads part numbers whatever word the language puts around them", () => {
    const md = (h: string) => `# T\n\n# ${h}\n\n## 1. A\n\nx\n`;
    for (const heading of [
      "Part 1. Terms of Use",
      "Parte 1. Términos de uso",
      "Część 1. Warunki",
      "제1부. 이용약관",
      "第1部分. 使用条款",
    ]) {
      const [part] = parseAgreement(md(heading)).parts;
      expect([part!.id, part!.number]).toEqual(["terms-of-use", 1]);
    }
  });
});
