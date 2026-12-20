import fs from "node:fs";
import path from "node:path";

import { translate } from "@/i18n";
import { APP_DICTIONARIES, type AppKey } from "@/i18n/app";
import { BASE_KEYS } from "@/i18n/app/en";
import { SUPPORTED_LOCALES, type Locale } from "@/i18n/locales";

/**
 * DESIGN-1.1 §9.3: each stream adds its words in its own part (src/i18n/app/parts/sN), in all
 * 12 languages. A part that gives a base word another text defines the key again and names it in
 * its overrides.ts. A word that is wrong is corrected where it stands.
 */
type Dict = Record<string, string>;
type Parts = Record<string, { dicts: Record<string, Dict>; overrides: readonly string[] }>;

const PARTS = [
  "s1",
  "s2",
  "s3",
  "v12a",
  "v12b",
  "v12c",
  "v12d",
  "v12e",
  "v13a",
  "v13b",
  "v13c",
  "v13d",
  "v131a",
  "v131b",
  "v14",
  "v14a",
  "v14b",
  "v14c",
  "v14d",
  "v14e",
  "v14f",
  "v14g",
  "v14paths",
  "v14h",
  "v14net",
  "v14keep",
  "v14forms",
  "v14voice",
  "v14w",
  "v15s",
  "v15save",
  "v15pa",
  "v15data",
  "v15inbox",
  "v15parish",
  "v15fixsac",
  "v15fixpa",
  "v15polishpa",
  "v15polishdata",
  "v15r4polish",
  "v15r4offline",
  "v15r5bell",
  "v15r7offline",
  "v15r7engine",
  "v15r7polish",
  "v15r8quiet",
] as const;
const LANGS: readonly string[] = SUPPORTED_LOCALES;

/**
 * The words beside the link in the agreement control (1.4): empty where the link opens or closes
 * the sentence, which the language decides. Every other word must say something.
 */
const MAY_BE_EMPTY: readonly string[] = ["agree.before", "agree.after"];

/** What is wrong with a set of parts (empty when they keep the rules). */
function partProblems(baseKeys: readonly string[], parts: Parts, langs: readonly string[]) {
  const problems: string[] = [];
  const base = new Set(baseKeys);
  const owner = new Map<string, string>();
  for (const [name, { dicts, overrides }] of Object.entries(parts)) {
    const keys = Object.keys(dicts.en ?? {});
    for (const lang of langs) {
      const dict = dicts[lang];
      if (!dict) {
        problems.push(`${name}: no ${lang} file`);
        continue;
      }
      const have = Object.keys(dict);
      for (const k of keys) if (!(k in dict)) problems.push(`${name}/${lang}: ${k} is missing`);
      for (const k of have)
        if (!keys.includes(k)) problems.push(`${name}/${lang}: ${k} is not in en`);
      for (const [k, v] of Object.entries(dict)) {
        if (typeof v !== "string" || (!v.trim() && !MAY_BE_EMPTY.includes(k)))
          problems.push(`${name}/${lang}: ${k} is empty`);
      }
    }
    for (const k of keys) {
      if (k.startsWith("site:")) problems.push(`${name}: ${k} is a website word`);
      const first = owner.get(k);
      if (first) problems.push(`${k} is defined in ${first} and ${name}`);
      else owner.set(k, name);
      if (base.has(k) && !overrides.includes(k)) {
        problems.push(`${name}: ${k} changes a base word but is not in its overrides`);
      }
    }
    for (const k of overrides) {
      if (!base.has(k)) problems.push(`${name}: override ${k} is not a base key`);
      for (const lang of langs) {
        if (!(k in (dicts[lang] ?? {}))) problems.push(`${name}/${lang}: override ${k} is missing`);
      }
    }
  }
  return problems;
}

function loadParts(): Parts {
  return Object.fromEntries(
    PARTS.map((p) => [
      p,
      {
        dicts: Object.fromEntries(
          LANGS.map((l) => [
            l,
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            (require(`@/i18n/app/parts/${p}/${l}`) as Record<string, Dict>)[`${p}${l}`]!,
          ]),
        ),
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        overrides: (require(`@/i18n/app/parts/${p}/overrides`) as { OVERRIDES: readonly string[] })
          .OVERRIDES,
      },
    ]),
  );
}

describe("the streams' word parts", () => {
  it("keep the rules: every key in all 12, no key in two parts, base words changed only by a listed override", () => {
    expect(partProblems(BASE_KEYS, loadParts(), LANGS)).toEqual([]);
  });

  it("each language's dictionary is the base, then every part in its order, so a part's word wins", () => {
    const parts = loadParts();
    for (const lang of LANGS) {
      const source = fs.readFileSync(
        path.join(__dirname, "..", "src", "i18n", "app", `${lang}.ts`),
        "utf8",
      );
      // Base, then the 1.1 parts, the 1.2 parts and so on, in that order (one spread per line).
      const spreads = ["base", ...PARTS.map((p) => `${p}${lang}`)].map((n) => `...${n},`);
      expect(source.replace(/\s+/g, " ")).toContain(`{ ${spreads.join(" ")} }`);
      const dict = APP_DICTIONARIES[lang as keyof typeof APP_DICTIONARIES] as Dict;
      for (const p of PARTS) {
        for (const [k, v] of Object.entries(parts[p]!.dicts[lang]!)) expect(dict[k]).toBe(v);
      }
    }
  });

  it("a box's spoken name begins with the words it draws, in every language (Voice Control)", () => {
    // [spoken key, drawn key]: a box drawn with the second is named by the first.
    const pairs = [
      ["box.setParishNamed", "box.setParish"],
      ["parishes.directionsTo", "parish.directions"],
      ["parishes.mapsSearchFor", "parishes.mapsSearch"],
    ] as const;
    const problems: string[] = [];
    for (const lang of LANGS) {
      const dict = APP_DICTIONARIES[lang as keyof typeof APP_DICTIONARIES] as Dict;
      for (const [spoken, drawn] of pairs) {
        const said = dict[spoken]!.replace("{name}", "Saint Joseph").toLocaleLowerCase(lang);
        if (!said.startsWith(dict[drawn]!.toLocaleLowerCase(lang)))
          problems.push(`${lang}: "${dict[spoken]}" does not begin with "${dict[drawn]}"`);
      }
    }
    expect(problems).toEqual([]);
  });

  it("the parts address the reader as the app does: 您 in Chinese, a capital Twój in Polish", () => {
    const parts = loadParts();
    const problems: string[] = [];
    for (const [name, { dicts }] of Object.entries(parts)) {
      for (const [k, v] of Object.entries(dicts.zh ?? {})) {
        if (v.includes("你")) problems.push(`${name}/zh: ${k} says 你`);
      }
      for (const [k, v] of Object.entries(dicts.pl ?? {})) {
        if (/(^|[^\p{L}])tw(oj|oi|ój)/u.test(v))
          problems.push(`${name}/pl: ${k} writes twoj… small`);
      }
    }
    expect(problems).toEqual([]);
  });

  it("1.3's journal: the Heading button never sounds like the Title field, in any language", () => {
    // A screen reader hears both on the same page: "Title, text field" and "Heading, button".
    const same = SUPPORTED_LOCALES.filter(
      (l) => translate(l, "journals.format.heading") === translate(l, "site:profile.journal.title"),
    );
    expect(same).toEqual([]);
  });

  it("1.3's Saved pages say they are empty the same way, page by page, in each language", () => {
    // The owner's five: "No Prayers or Devotions", "No Readings", "No Saints", "No Sacraments",
    // "No Journals". Each language opens all five with the same words.
    const keys = [
      "saved.empty.prayers",
      "saved.empty.readings",
      "saved.empty.saints",
      "saved.empty.sacraments",
      "journals.empty",
    ] as const;
    const opening = (text: string) => text.split(/\s+/)[0]!.replace(/[^\p{L}]/gu, "");
    const mixed = SUPPORTED_LOCALES.filter((l) => {
      if (l === "ko" || l === "zh") return false; // the word comes last (없습니다, 没有…: below)
      const first = new Set(keys.map((k) => opening(translate(l, k)).toLowerCase()));
      // The word agrees with the noun: French, Italian and Portuguese have two genders
      // (aucun/aucune), Latin three (nulli/nullae/nulla).
      return first.size > (l === "la" ? 3 : ["fr", "it", "pt"].includes(l) ? 2 : 1);
    });
    expect(mixed).toEqual([]);
    expect(keys.every((k) => translate("ko", k).endsWith("없습니다"))).toBe(true);
    expect(keys.every((k) => translate("zh", k).startsWith("没有"))).toBe(true);
  });

  it("1.4's agreement control is one whole sentence in every language, its link the page's name", () => {
    // before + link + after, exactly as the design gives them.
    const sentences: Record<Locale, string> = {
      en: "I Agree with Terms & Conditions",
      es: "Acepto los Términos y condiciones",
      fr: "J’accepte les Conditions générales",
      it: "Accetto i Termini e condizioni",
      de: "Ich stimme den Allgemeinen Geschäftsbedingungen zu",
      pt: "Concordo com os Termos e Condições",
      pl: "Akceptuję Regulamin",
      la: "Legibus et condicionibus assentior",
      tl: "Sumasang-ayon ako sa Mga Tuntunin at Kundisyon",
      vi: "Tôi đồng ý với Điều khoản và Điều kiện",
      ko: "약관에 동의합니다",
      zh: "我同意条款和条件",
    };
    for (const l of SUPPORTED_LOCALES) {
      const [before, link, after] = (["agree.before", "agree.link", "agree.after"] as const).map(
        (k) => translate(l, k),
      ) as [string, string, string];
      expect(`${before}${link}${after}`).toBe(sentences[l]);
      // Never the link alone, and no space inside it to underline.
      expect(`${before}${after}`.trim()).not.toBe("");
      expect(link).toBe(link.trim());
      // The link says the name the page it opens carries. German and Latin decline it, so there
      // the words are the same but for their endings.
      const title = translate(l, "terms.title");
      const stems = (text: string) => text.split(" ").map((w) => w.slice(0, 3).toLowerCase());
      if (l === "de" || l === "la") expect(stems(link)).toEqual(stems(title));
      else expect(link).toBe(title);
    }
  });

  it("1.4's shared words are each language's own: none left in English", () => {
    const keys = Object.keys(loadParts().v14!.dicts.en!) as AppKey[];
    // Tagalog says "Personal" too; the empty sides of the agreement sentence are no words.
    const same = SUPPORTED_LOCALES.filter((l) => l !== "en").flatMap((l) =>
      keys
        .filter((k) => translate(l, k) && translate(l, k) === translate("en", k))
        .map((k) => `${l}: ${k}`),
    );
    expect(same).toEqual(["tl: milestones.personal"]);
  });

  it("1.4's rows of Profile and Account management never sound alike, in any language", () => {
    // A screen reader hears the six rows of one page (Sources since 1.5), and the three of the
    // other, by name alone.
    const lists = [
      [
        "site:profile.section.goals",
        "site:profile.tab.milestones",
        "profilePage.settings",
        "profile.accountManagement",
        "site:sources.title",
        "site:nav.logout",
      ],
      ["site:account.delete.heading", "privacy.title", "terms.title"],
    ] as const;
    for (const l of SUPPORTED_LOCALES) {
      for (const keys of lists) {
        const names = keys.map((k) => translate(l, k).toLocaleLowerCase(l));
        expect([l, new Set(names).size]).toEqual([l, keys.length]);
      }
    }
  });

  it("1.2's Italian and German name a part of the app in a sentence in quotes, as their grammar needs", () => {
    const named = {
      it: ["«", ["Le mie preghiere", "Miei contenuti", "Mia parrocchia"]],
      de: ["„", ["Meine Gebete", "Meine Inhalte", "Meine Pfarrei"]],
    } as const;
    const problems: string[] = [];
    for (const [name, { dicts }] of Object.entries(loadParts())) {
      if (!name.startsWith("v12")) continue;
      for (const [lang, [open, names]] of Object.entries(named)) {
        for (const [k, v] of Object.entries(dicts[lang] ?? {})) {
          for (const n of names) {
            if (v === n) continue;
            if (
              v
                .split(n)
                .slice(0, -1)
                .some((before) => !before.endsWith(open))
            )
              problems.push(`${name}/${lang}: ${k} names ${n} without quotes`);
          }
        }
      }
    }
    expect(problems).toEqual([]);
  });

  describe("the checker finds each broken rule", () => {
    const base = ["account.syncNote", "nav.back"];
    const full = (words: Dict) => Object.fromEntries(LANGS.map((l) => [l, { ...words }]));
    const ok = (): Parts => ({
      s1: { dicts: full({ "onboarding.continue": "Continue" }), overrides: [] },
      s2: {
        dicts: full({ "account.syncNote": "On your other devices" }),
        overrides: ["account.syncNote"],
      },
      s3: { dicts: full({}), overrides: [] },
    });

    it("accepts a new key and a listed override", () => {
      expect(partProblems(base, ok(), LANGS)).toEqual([]);
    });

    it("a key missing in one language", () => {
      const parts = ok();
      delete parts.s1!.dicts.ko!["onboarding.continue"];
      expect(partProblems(base, parts, LANGS)).toContain("s1/ko: onboarding.continue is missing");
    });

    it("a word left empty, but for the sides of the agreement sentence", () => {
      const parts = ok();
      parts.s1!.dicts.fr!["onboarding.continue"] = " ";
      parts.s3 = { dicts: full({ "agree.before": "", "agree.after": " zu" }), overrides: [] };
      expect(partProblems(base, parts, LANGS)).toEqual(["s1/fr: onboarding.continue is empty"]);
    });

    it("a key defined in two parts", () => {
      const parts = ok();
      parts.s3 = { dicts: full({ "onboarding.continue": "Go on" }), overrides: [] };
      expect(partProblems(base, parts, LANGS)).toContain(
        "onboarding.continue is defined in s1 and s3",
      );
    });

    it("a base word changed without being listed", () => {
      const parts = ok();
      parts.s3 = { dicts: full({ "nav.back": "Go back" }), overrides: [] };
      expect(partProblems(base, parts, LANGS)).toContain(
        "s3: nav.back changes a base word but is not in its overrides",
      );
    });

    it("a listed override missing in one language", () => {
      const parts = ok();
      delete parts.s2!.dicts.zh!["account.syncNote"];
      expect(partProblems(base, parts, LANGS)).toEqual(
        expect.arrayContaining(["s2/zh: override account.syncNote is missing"]),
      );
    });

    it("an override that names no base key", () => {
      const parts = ok();
      parts.s1!.overrides = ["onboarding.continue"];
      expect(partProblems(base, parts, LANGS)).toContain(
        "s1: override onboarding.continue is not a base key",
      );
    });
  });
});
