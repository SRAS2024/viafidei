import { spawnSync } from "node:child_process";
import path from "node:path";

import { APP_DICTIONARIES } from "@/i18n/app";
import { pluralCategory, pluralMessage, translate } from "@/i18n";
import {
  LOCALE_LABELS,
  matchLocale,
  resolveLocale,
  SPEECH_LANGUAGE,
  SUPPORTED_LOCALES,
} from "@/i18n/locales";

const placeholders = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(",");
/**
 * The two sides of 1.4's agreement sentence: one is empty where its link opens or closes the
 * sentence (i18n-parts.test.ts holds the whole sentence in every language, and never both empty).
 */
const SENTENCE_SIDES: readonly string[] = ["agree.before", "agree.after"];

describe("app dictionary", () => {
  const en = APP_DICTIONARIES.en;
  it.each(SUPPORTED_LOCALES.filter((l) => l !== "en"))(
    "%s has every key, non-empty, same placeholders",
    (l) => {
      const d = APP_DICTIONARIES[l];
      expect(Object.keys(d).sort()).toEqual(Object.keys(en).sort());
      for (const [k, v] of Object.entries(en)) {
        const tr = d[k as keyof typeof en];
        if (!SENTENCE_SIDES.includes(k)) expect(tr.trim().length).toBeGreaterThan(0);
        expect(placeholders(tr)).toBe(placeholders(v));
      }
    },
  );

  it("every language has a label and a speech language", () => {
    for (const l of SUPPORTED_LOCALES) {
      expect(LOCALE_LABELS[l]).toBeTruthy();
      expect(SPEECH_LANGUAGE[l]).toBeTruthy();
    }
  });
});

describe("translate", () => {
  it("reads the website's words and falls back to English", () => {
    expect(translate("es", "site:nav.prayers")).toBe("Oraciones");
    expect(translate("ko", "site:nav.prayers")).not.toBe("");
    expect(translate("la", "site:brand.name")).toBe("Via Fidei");
  });

  it("the Profile tab is named in every language (the website's nav.profile)", () => {
    const names = Object.fromEntries(
      SUPPORTED_LOCALES.map((l) => [l, translate(l, "site:nav.profile")]),
    );
    expect(names).toEqual({
      en: "Profile",
      es: "Perfil",
      fr: "Profil",
      it: "Profilo",
      de: "Profil",
      pt: "Perfil",
      pl: "Profil",
      la: "Pagina tua",
      tl: "Profile",
      vi: "Hồ sơ",
      ko: "프로필",
      zh: "个人资料",
    });
  });

  it("the age question speaks the website's words in every language", () => {
    for (const l of SUPPORTED_LOCALES) {
      for (const key of [
        "site:auth.birthDate.legend",
        "site:auth.birthDate.hint",
        "site:auth.age.tooYoung",
        "site:auth.age.parentNeeded",
        "site:auth.age.parentConsent",
        "site:auth.age.parentMissing",
        "site:agreement.websiteOnlyNote",
      ] as const) {
        const text = translate(l, key, { min: 13, adult: 18 });
        expect(text).not.toBe(key.slice(5));
        expect(text).not.toMatch(/\{\w+\}/);
        if (l !== "en") expect(text).not.toBe(translate("en", key, { min: 13, adult: 18 }));
      }
    }
  });

  it("interpolates and never crashes on an unknown key", () => {
    expect(translate("en", "loading.what", { what: "Prayers" })).toBe("Loading Prayers");
    expect(translate("en", "site:no.such.key")).toBe("no.such.key");
  });
});

describe("locale choice", () => {
  it("matches by language subtag; Filipino maps to tl", () => {
    expect(matchLocale("pt-BR")).toBe("pt");
    expect(matchLocale("zh-Hant-TW")).toBe("zh");
    expect(matchLocale("fil-PH")).toBe("tl");
    expect(matchLocale("ja-JP")).toBeNull();
  });

  it("an explicit choice wins, then the first device language spoken, then English", () => {
    expect(resolveLocale("la", ["es-MX"])).toBe("la");
    expect(resolveLocale(null, ["ja-JP", "fr-CA"])).toBe("fr");
    expect(resolveLocale(null, ["ja-JP"])).toBe("en");
  });
});

it("the app's copy of the website's dictionaries has not drifted", () => {
  const root = path.join(__dirname, "..");
  const res = spawnSync(
    path.join(root, "node_modules", ".bin", "tsx"),
    ["scripts/sync-site-i18n.ts", "--check"],
    {
      cwd: root,
      encoding: "utf8",
    },
  );
  expect(res.stderr).toBe("");
  expect(res.status).toBe(0);
}, 60_000);

describe("plural categories (for counted words, e.g. minutes)", () => {
  it("follow each language's rule for whole numbers", () => {
    expect([0, 1, 2, 5].map((n) => pluralCategory("en", n))).toEqual([
      "other",
      "one",
      "other",
      "other",
    ]);
    expect([0, 1, 2].map((n) => pluralCategory("fr", n))).toEqual(["one", "one", "other"]);
    expect([0, 1, 2].map((n) => pluralCategory("pt", n))).toEqual(["one", "one", "other"]);
    expect([1, 2, 4, 5, 12, 14, 22, 25, 112].map((n) => pluralCategory("pl", n))).toEqual([
      "one",
      "few",
      "few",
      "many",
      "many",
      "many",
      "few",
      "many",
      "many",
    ]);
    expect([1, 5, 21].map((n) => pluralCategory("ko", n))).toEqual(["other", "other", "other"]);
    expect([1, 4, 14].map((n) => pluralCategory("tl", n))).toEqual(["one", "other", "other"]);
  });

  it("pick a counted message's own form in each language (search results)", () => {
    const results = (locale: Parameters<typeof pluralMessage>[0], n: number) =>
      pluralMessage(locale, "site:listSearch.results", n, { query: "Maria" });
    // Polish: 1 wynik, 2–4 wyniki (but 12–14 wyników), 5+ wyników.
    expect(results("pl", 1)).toBe("1 wynik dla „Maria”");
    expect(results("pl", 3)).toBe("3 wyniki dla „Maria”");
    expect(results("pl", 5)).toBe("5 wyników dla „Maria”");
    expect(results("pl", 12)).toBe("12 wyników dla „Maria”");
    expect(results("pl", 22)).toBe("22 wyniki dla „Maria”");
    expect(results("en", 1)).toBe("1 result for “Maria”");
    expect(results("en", 2)).toBe("2 results for “Maria”");
    // A language with one form for every count uses its `.other`.
    expect(results("ko", 1)).toBe(
      translate("ko", "site:listSearch.results.other", { count: 1, query: "Maria" }),
    );
  });
});
