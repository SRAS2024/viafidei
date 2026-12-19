/**
 * Round 4, lane offline: the words. Via Fidei not answering while the phone is online has its own
 * sentences, in all twelve languages, and none of them says that the phone is offline or needs the
 * internet (part v15r4offline). And (NIT) the "unsure" sentence of a journal or goal says what the
 * English says, in every language: the version in the account "has not been replaced", never that
 * it "has not been changed" right after saying that this device cannot tell whether it was.
 */
import { SUPPORTED_LOCALES, translate, type Locale } from "@/i18n";

/**
 * Each language's word for "offline" (as its own offline sentences have it), and since round 2 for
 * the connection too ("Check your connection"), which round 1 left out.
 */
const OFFLINE: Record<Locale, RegExp> = {
  en: /offline|internet|connection/i,
  de: /offline|Internet|Verbindung/i,
  es: /conexión|internet/i,
  fr: /hors ligne|internet|connexion/i,
  it: /offline|internet|connessione/i,
  pt: /offline|internet|conexão/i,
  pl: /offline|połącz|internet/i,
  la: /conex|interret/i,
  tl: /offline|internet|koneksyon/i,
  vi: /ngoại tuyến|mạng|internet|kết nối/i,
  ko: /오프라인|인터넷|연결/,
  zh: /离线|网络|互联网|连接|联网/,
};

const NO_ANSWER = [
  "noAnswer.showingSaved",
  "noAnswer.nothingSaved",
  "noAnswer.tryAgain",
  "noAnswer.nothingChanged",
] as const;

describe("Via Fidei not answering, in its own words (round 4)", () => {
  it.each(SUPPORTED_LOCALES)(
    "%s: four sentences, none of which says the phone is offline or needs the internet",
    (locale) => {
      // The pattern finds this language's own offline words (else it would prove nothing).
      for (const key of ["account.offline", "offline.showingSaved", "offline.line"] as const) {
        expect([key, OFFLINE[locale].test(translate(locale, key))]).toEqual([key, true]);
      }
      for (const key of NO_ANSWER) {
        const words = translate(locale, key);
        expect(words).not.toBe(key);
        expect(words.length).toBeGreaterThan(20);
        expect([key, OFFLINE[locale].test(words)]).toEqual([key, false]);
        // Every one names Via Fidei, which is not answering.
        expect(words).toContain("Via Fidei");
      }
      // The two that show what this phone has are not the offline ones.
      expect(translate(locale, "noAnswer.showingSaved")).not.toBe(
        translate(locale, "offline.showingSaved"),
      );
      expect(translate(locale, "noAnswer.nothingSaved")).not.toBe(
        translate(locale, "offline.nothingSaved"),
      );
      if (locale === "zh") {
        for (const key of NO_ANSWER) expect(translate(locale, key)).not.toContain("你");
      }
    },
  );
});

/** The last sentence of `text`. */
const lastSentence = (text: string) =>
  text
    .trim()
    .replace(/[.。]$/, "")
    .split(/[.。]\s*/)
    .at(-1)!;

/** Each language's "replaced", and its "changed" (which the last sentence never says). */
const REPLACED: Record<Locale, { replaced: RegExp; changed: RegExp }> = {
  en: { replaced: /replaced/, changed: /changed/ },
  de: { replaced: /ersetzt/, changed: /geändert/ },
  es: { replaced: /reemplaz/, changed: /cambi/ },
  fr: { replaced: /remplac/, changed: /modifi/ },
  it: { replaced: /sostituit/, changed: /modificat/ },
  pt: { replaced: /substituíd/, changed: /alterad/ },
  pl: { replaced: /zastąpion/, changed: /zmien/ },
  la: { replaced: /suffect/, changed: /mutat/ },
  tl: { replaced: /napalitan/, changed: /binago/ },
  vi: { replaced: /thay thế/, changed: /thay đổi/ },
  ko: { replaced: /대체/, changed: /바뀌|변경/ },
  zh: { replaced: /替换/, changed: /更改|改变/ },
};

describe("the unsure sentence says what the English says (round 4)", () => {
  it("in every language, the version in the account has not been replaced, not that it was not changed", () => {
    /** Where the last sentence does not say "replaced", or says "changed" again. */
    const wrong: string[] = [];
    for (const locale of SUPPORTED_LOCALES) {
      for (const key of ["waits.unsure.journal", "waits.unsure.goal"] as const) {
        const text = translate(locale, key);
        const { replaced, changed } = REPLACED[locale];
        // The first part says this device cannot tell whether it was changed there.
        expect([locale, key, changed.test(text)]).toEqual([locale, key, true]);
        const last = lastSentence(text);
        if (!replaced.test(last) || changed.test(last)) wrong.push(`${locale} ${key}: ${last}`);
      }
    }
    expect(wrong).toEqual([]);
  });
});

/**
 * Round 4, round 2 (verifier: noticed in round 1, now fixed): the 1.4 "changed elsewhere too"
 * sentences say in every language that the newer version "has not been replaced", as the English
 * does. Korean said that it "was not changed either" (바뀌지 않았습니다), Latin "nor was the newer
 * text changed" (neque textus recentior mutatus est), right after saying it was changed elsewhere.
 */
describe("the changed-elsewhere sentence says what the English says (round 4, round 2)", () => {
  it("in every language, the newer version has not been replaced, not that it was not changed", () => {
    const wrong: string[] = [];
    for (const locale of SUPPORTED_LOCALES) {
      for (const key of ["waits.changed.journal", "waits.changed.goal"] as const) {
        const text = translate(locale, key);
        const replaced = REPLACED[locale].replaced;
        const changed = new RegExp(REPLACED[locale].changed.source, "i");
        // The first sentence says it was changed elsewhere too.
        expect([locale, key, changed.test(text)]).toEqual([locale, key, true]);
        const last = lastSentence(text);
        if (!replaced.test(last) || changed.test(last)) wrong.push(`${locale} ${key}: ${last}`);
      }
    }
    expect(wrong).toEqual([]);
  });
});
