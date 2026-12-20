/**
 * 1.4 polish: every word the app shows takes its language's own punctuation, its dates, times
 * and figures are the reader's, its counted words are in the reader's plural, and a name put
 * into a sentence is joined to it as the language asks. The flaws were seen in the 1.3.1 store
 * pictures (design section 5); each rule is held over every word of all 12 dictionaries, not
 * only where its flaw was seen.
 */
import fs from "node:fs";
import path from "node:path";

import { counted, pluralCategory, SUPPORTED_LOCALES, translate, translatorFor } from "@/i18n";
import { APP_DICTIONARIES, type AppKey } from "@/i18n/app";
import {
  formatCivil,
  formatDayOfYear,
  formatNumber,
  intlTag,
  parseEnglishDate,
  weekdayLabel,
} from "@/i18n/format";
import type { Locale } from "@/i18n/locales";
import { fillIn, joinName, particleAfter } from "@/i18n/names";
import siteEn from "@/i18n/site/en.json";
import { comma, NARROW_NO_BREAK, NO_BREAK, typeset } from "@/i18n/typography";
import { speedLabel } from "@/components/PrayAlongPlayer";
import { formatTime } from "@/components/TimeStepper";
import { whenLabel } from "@/explore/NotificationsPanel";
import { formatDate } from "@/screens/time";

const NNBSP = NARROW_NO_BREAK;
const NBSP = NO_BREAK;
/** The words with every kind of space as a plain one. */
const plain = (text: string) => text.replace(/[\u00a0\u202f]/g, " ");

/** Every word the app can show in a language: its own and the website's, as a screen gets them. */
function everyWord(locale: Locale): [string, string][] {
  const keys = [
    ...(Object.keys(APP_DICTIONARIES.en) as AppKey[]),
    ...(Object.keys(siteEn).map((k) => `site:${k}`) as `site:${string}`[]),
  ];
  return keys.map((key) => [key, translate(locale, key)]);
}
/** The words that break a rule, named by key so a failure says where to look. */
const breaking = (locale: Locale, rule: RegExp) =>
  everyWord(locale)
    .filter(([, text]) => rule.test(text))
    .map(([key, text]) => `${key}: ${text}`);

describe("punctuation, over every word of every dictionary", () => {
  it("French: a narrow no-break space before : ; ! ? and inside « », never a plain one or none", () => {
    // Flaw 3: "Fête:" without its space, and a line that could begin with the colon.
    expect(breaking("fr", /[\p{L}\p{N}»)} \u00a0][:;!?](?=$|[\s)])/u)).toEqual([]);
    expect(breaking("fr", /«(?!\u202f)|(?<!\u202f)»/u)).toEqual([]);
    expect(typeset("fr", "Fête: 1er janvier")).toBe(`Fête${NNBSP}: 1er janvier`);
    expect(typeset("fr", "Fête : {day}")).toBe(`Fête${NNBSP}: {day}`);
    expect(typeset("fr", "Retirer la marque « prié »")).toBe(
      `Retirer la marque «${NNBSP}prié${NNBSP}»`,
    );
    expect(typeset("fr", "Quoi ?!")).toBe(`Quoi${NNBSP}?!`);
    // A time and an address keep their colon as it is.
    expect(typeset("fr", "À 8:00, sur https://viafidei.app")).toBe(
      "À 8:00, sur https://viafidei.app",
    );
  });

  it.each(SUPPORTED_LOCALES.filter((l) => l !== "en"))(
    "%s: one apostrophe, the curly one",
    (locale) => {
      // Flaw 3: straight and curly apostrophes mixed on one screen.
      expect(breaking(locale, /\p{L}'\p{L}/u)).toEqual([]);
    },
  );

  it("Italian keeps the apostrophe of a word cut at its end; English its straight ones", () => {
    expect(typeset("it", "un po' dell'app")).toBe("un po’ dell’app");
    expect(typeset("en", "The day's prayers: today's")).toBe("The day's prayers: today's");
  });

  it("Korean quotes are curly, Chinese marks full width between Chinese words", () => {
    expect(breaking("ko", /'[^']+'|"[^"]+"/u)).toEqual([]);
    expect(breaking("zh", /\p{Script=Han}[,:;!?](?=\s*\p{Script=Han}|$)/u)).toEqual([]);
    expect(typeset("ko", "'지금'을 누르세요")).toBe("‘지금’을 누르세요");
    expect(typeset("zh", "礼仪颜色: {color}")).toBe("礼仪颜色：{color}");
    // Between Latin letters or figures a mark stays as it was ("8:00", "Via Fidei, Inc.").
    expect(typeset("zh", "每天 8:00")).toBe("每天 8:00");
  });

  it.each(SUPPORTED_LOCALES)("%s: a figure is never parted from its unit", (locale) => {
    expect(breaking(locale, /[}\d] (?:km|mi|MB|KB|Mo|Ko|min|h|%)(?![\p{L}\p{N}])/u)).toEqual([]);
  });

  it("only the words are set: a name or a title put into them keeps its own letters", () => {
    expect(translate("fr", "downloads.update", { title: "L'Angelus: midi" })).toContain(
      "L'Angelus: midi",
    );
  });

  it("names in a list: a comma and a space, and Chinese's own comma", () => {
    expect(comma("fr")).toBe(", ");
    expect(comma("zh")).toBe("，");
  });
});

describe("dates in the reader's language", () => {
  it("Latin has its own names everywhere (Intl has none and wrote English)", () => {
    expect(formatDate("2026-12-11", "la")).toBe("Feria sexta, 11 Decembris 2026");
    expect(formatDate("2026-12-01", "la", { month: "long", year: "numeric" })).toBe(
      "December 2026",
    );
    expect(
      formatCivil("2026-12-11", "la", { weekday: "short", month: "short", day: "numeric" }),
    ).toBe("Fer. VI, 11 Dec.");
    expect(weekdayLabel(0, "la", "narrow")).toBe("D");
    expect(weekdayLabel(6, "la")).toBe("Sabbato");
  });

  it("Tagalog is asked of Intl as Filipino", () => {
    expect(intlTag("tl")).toBe("fil");
    expect(formatDate("2026-12-11", "tl")).toMatch(/Biyernes/);
    expect(formatDate("2026-12-11", "tl")).toMatch(/Disyembre/);
  });

  it.each(SUPPORTED_LOCALES.filter((l) => l !== "en"))(
    "%s: no English day or month in any date",
    (locale) => {
      const english =
        /\b(Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|January|February|March|May|June|July|October)\b/;
      for (let month = 1; month <= 12; month++) {
        expect(formatDayOfYear({ month, day: 11 }, locale)).not.toMatch(english);
      }
      for (let day = 0; day < 7; day++) expect(weekdayLabel(day, locale)).not.toMatch(english);
    },
  );

  it("the first of a month is written and said as the first", () => {
    expect(formatDayOfYear({ month: 1, day: 1 }, "fr")).toBe("1er janvier");
    expect(formatDayOfYear({ month: 1, day: 1 }, "it")).toBe("1º gennaio");
    expect(formatDayOfYear({ month: 1, day: 1 }, "pt")).toBe("1º de janeiro");
    // Only the first: the 11th, the 21st and a year that ends in 1 are left alone.
    expect(formatDayOfYear({ month: 1, day: 11 }, "fr")).toBe("11 janvier");
    expect(formatDayOfYear({ month: 1, day: 21, year: 1601 }, "fr")).toBe("21 janvier 1601");
    expect(formatDayOfYear({ month: 1, day: 1 }, "es")).toBe("1 de enero");
    expect(formatDayOfYear({ month: 1, day: 1 }, "vi")).toBe("1 tháng 1");
    expect(formatDayOfYear({ month: 1, day: 1 }, "ko")).toBe("1월 1일");
    expect(formatDayOfYear({ month: 1, day: 1 }, "zh")).toBe("1月1日");
    // A month's picker shows no day: nothing to mark.
    expect(formatDate("2026-01-01", "fr", { month: "long", year: "numeric" })).toBe("janvier 2026");
  });

  it("an old date keeps its day and its year (the engine is never asked about them)", () => {
    expect(formatDayOfYear({ month: 10, day: 4, year: 1226 }, "es")).toBe("4 de octubre de 1226");
    expect(formatDayOfYear({ month: 5, day: 20, year: 325 }, "de")).toBe("20. Mai 325");
    expect(formatDayOfYear({ month: 2, day: 29 }, "de")).toBe("29. Februar");
  });

  it("reads a date as the API writes it, and nothing else", () => {
    expect(parseEnglishDate("January 1")).toEqual({ month: 1, day: 1 });
    expect(parseEnglishDate("16 December")).toEqual({ month: 12, day: 16 });
    expect(parseEnglishDate("October 4, 1226")).toEqual({ month: 10, day: 4, year: 1226 });
    expect(parseEnglishDate("February 29")).toEqual({ month: 2, day: 29 });
    for (const not of ["February 30", "Late June", "Christmas Eve", "1 enero", "May", "", "13"]) {
      expect(parseEnglishDate(not)).toBeNull();
    }
  });

  it("times: Latin's clock is the Holy See's, Tagalog's the Philippines'", () => {
    expect(formatTime(20, 0, "la")).toBe("20:00");
    expect(formatTime(20, 0, "tl")).toMatch(/8:00/);
  });
});

describe("the system's own questions (locales/*.json)", () => {
  it.each(SUPPORTED_LOCALES)("%s: the same sentences, in its own punctuation", (locale) => {
    const read = (l: Locale) =>
      (
        JSON.parse(fs.readFileSync(path.join(__dirname, "..", "locales", `${l}.json`), "utf8")) as {
          ios: Record<string, string>;
        }
      ).ios;
    const words = read(locale);
    const english = read("en");
    expect(Object.keys(words)).toEqual(Object.keys(english));
    if (locale === "en") return;
    for (const [key, text] of Object.entries(words)) {
      expect(text).not.toMatch(/["']/);
      if (key !== "CFBundleDisplayName") expect(text).not.toBe(english[key]);
    }
  });
});

describe("figures and counted words", () => {
  it("a figure as the reader's language writes it", () => {
    expect(formatNumber(28_000, "de")).toBe("28.000");
    expect(formatNumber(28_000, "en")).toBe("28,000");
    expect(formatNumber(0.4, "es", { maximumFractionDigits: 1 })).toBe("0,4");
    // Latin has no figures of its own in Intl: the Holy See's, never the phone's.
    expect(formatNumber(28_000, "la")).toBe(formatNumber(28_000, "it"));
  });

  const COUNTED = [
    "about.minutes",
    "about.hours",
    "guide.steps",
    "parish.nearFound",
    "parish.nearest",
    "parishes.directoryCount",
    "reminders.readings.saved",
    "downloads.total",
  ] as const;

  it.each(SUPPORTED_LOCALES)("%s: every counted word has its figure in every form", (locale) => {
    const t = translatorFor(locale);
    for (const base of COUNTED) {
      for (const n of [0, 1, 2, 4, 5, 12, 21, 22, 1500]) {
        const said = counted(t, base, n, { size: "1 MB" });
        expect(said).toContain(formatNumber(n, locale));
        expect(said).not.toMatch(/[{}]/);
      }
    }
  });

  it("an amount put into a sentence is in the reader's figures; a request's number is no amount", () => {
    const tooLong = (locale: Locale) =>
      plain(translate(locale, "site:profile.journal.bodyTooLong", { count: 20_137, max: 20_000 }));
    expect(tooLong("en")).toContain(
      "This entry is 20,137 characters long and the limit is 20,000.",
    );
    expect(tooLong("de")).toContain("20.137");
    expect(tooLong("fr")).toContain("20 137 caractères et la limite est de 20 000.");
    for (const locale of SUPPORTED_LOCALES) {
      expect(tooLong(locale)).toContain(plain(formatNumber(20_137, locale)));
      expect(tooLong(locale)).toContain(plain(formatNumber(20_000, locale)));
      // Small ones look as they always did.
      expect(translate(locale, "saved.all", { count: 12 })).toContain("12");
      expect(translate(locale, "site:support.sent.number", { number: 1042 })).toContain("1042");
    }
  });

  it("the pray-along's speeds: a decimal comma where the language writes one", () => {
    const speeds = (locale: Locale) =>
      ([1, 1.25, 1.5] as const).map((rate) => plain(speedLabel(translatorFor(locale), rate)));
    expect(speeds("en")).toEqual(["1×", "1.25×", "1.5×"]);
    expect(speeds("zh")).toEqual(["1 倍", "1.25 倍", "1.5 倍"]);
    expect(speeds("ko")).toEqual(["1배", "1.25배", "1.5배"]);
    for (const locale of ["es", "fr", "it", "de", "pt", "pl", "la", "vi"] as const) {
      expect(speeds(locale)).toEqual(["1×", "1,25×", "1,5×"]);
    }
  });

  it("one is not many: the singular where the language has one", () => {
    const of = (locale: Locale, n: number) => counted(translatorFor(locale), "guide.steps", n);
    expect([of("en", 1), of("en", 6)]).toEqual(["1 step", "6 steps"]);
    expect([of("de", 1), of("de", 6)]).toEqual(["1 Schritt", "6 Schritte"]);
    // Polish has three: 1 krok, 2 kroki, 5 kroków (and 22 kroki, 12 kroków).
    expect([1, 2, 5, 12, 22].map((n) => of("pl", n))).toEqual([
      "1 krok",
      "2 kroki",
      "5 kroków",
      "12 kroków",
      "22 kroki",
    ]);
    expect(pluralCategory("pl", 22)).toBe("few");
  });
});

describe("a name joined to its sentence", () => {
  it("Tagalog: the sentence's article is the name's (no \"ang Ang Koronilya\")", () => {
    // Flaw 8, as TalkBack read the cards' buttons.
    const title = "Ang Koronilya ng Banal na Awa";
    expect(translate("tl", "downloads.remove", { title })).toBe(
      "Alisin ang Koronilya ng Banal na Awa",
    );
    expect(translate("tl", "parish.nowYours", { name: "Ang Katedral" })).toBe(
      "Ang Katedral na ang iyong parokya.",
    );
    expect(joinName("tl", "ng", title)).toBe("ng Koronilya ng Banal na Awa");
    // A name without an article is put in as it is, and so is one that only begins alike.
    expect(translate("tl", "downloads.remove", { title: "Angelus" })).toBe("Alisin ang Angelus");
  });

  it.each(SUPPORTED_LOCALES)("%s: no sentence says a name's article twice", (locale) => {
    // Every sentence of both dictionaries that takes one name, with a name that has its article.
    const article: Partial<Record<Locale, string>> = {
      tl: "Ang",
      fr: "Le",
      it: "La",
      pt: "O",
      de: "Der",
    };
    const own = article[locale];
    if (!own) return;
    const doubled: Partial<Record<Locale, RegExp>> = {
      tl: /\b(?:ang|ng|sa) Ang /iu,
      fr: /(?:^|\s)(?:de|à) Le /u,
      it: /(?:^|\s)(?:di|a|da) La /u,
      pt: /(?:^|\s)(?:de|a) O /u,
      de: /(?:^|\s)(?:für|von|zu|aus|mit|an|in|bei) Der /u,
    };
    const wrong = everyWord(locale)
      .filter(([, text]) => /\{(?:title|name|what)\}/.test(text))
      .map(([key]) => {
        const name = `${own} Xyz`;
        const said = translate(locale, key as AppKey, { title: name, name, what: name });
        return doubled[locale]!.test(said) ? `${key}: ${said}` : null;
      })
      .filter(Boolean);
    expect(wrong).toEqual([]);
  });

  it("French, Italian and Portuguese join the preposition and the article", () => {
    expect(joinName("fr", "de", "Le Chapelet de la Divine Miséricorde")).toBe(
      "du Chapelet de la Divine Miséricorde",
    );
    expect(joinName("fr", "à", "Les Litanies")).toBe("aux Litanies");
    expect(joinName("fr", "de", "L’Angélus")).toBe("de l’Angélus");
    expect(joinName("it", "di", "La Coroncina")).toBe("della Coroncina");
    expect(joinName("it", "a", "L'Angelus")).toBe("all’Angelus");
    expect(joinName("pt", "de", "O Terço")).toBe("do Terço");
    expect(joinName("fr", "de", "Lectio divina")).toBeNull();
    expect(joinName("es", "de", "El Rosario")).toBeNull();
  });

  it("German quotes a name whose article would have to change its case", () => {
    expect(joinName("de", "für", "Der Barmherzigkeitsrosenkranz")).toBe(
      "für „Der Barmherzigkeitsrosenkranz“",
    );
    expect(joinName("de", "für", "Rosenkranz")).toBeNull();
  });

  it("Korean: the one particle the name asks for; both where it does not end in Hangul", () => {
    expect(particleAfter("기도", "을(를)")).toBe("를");
    expect(particleAfter("묵주", "이(가)")).toBe("가");
    expect(particleAfter("성모송", "은(는)")).toBe("은");
    expect(particleAfter("성 요셉 본당", "과(와)")).toBe("과");
    expect(particleAfter("기도문”", "을(를)")).toBe("을");
    expect(particleAfter("Angelus", "을(를)")).toBeNull();
    expect(fillIn("ko", "{title}을(를) 삭제", { title: "주님의 기도" })).toBe("주님의 기도를 삭제");
    expect(fillIn("ko", "{title}을(를) 삭제", { title: "Angelus" })).toBe("Angelus 삭제");
    expect(fillIn("ko", "“{title}”과(와) 그 알림", { title: "Regina Caeli" })).toBe(
      "“Regina Caeli” 및 그 알림",
    );
    expect(fillIn("ko", "{name}은(는) 이제", { name: "St. Mary" })).not.toMatch(/\(.\)/u);
    // In quotation marks, too: the sentence asks for the name, not for the mark.
    expect(translate("ko", "journals.deleteTitle", { title: "감사 일기" })).toBe(
      "“감사 일기”를 삭제할까요?",
    );
    expect(fillIn("ko", "“{title}”과(와) 그 알림", { title: "성모송" })).toBe("“성모송”과 그 알림");
    // "To": 로 after an open syllable and after ㄹ.
    expect(particleAfter("본당", "(으)로")).toBe("으로");
    expect(particleAfter("서울", "(으)로")).toBe("로");
    expect(translate("ko", "parish.moved", { old: "성 요셉 본당", new: "성모 마리아 성지" })).toBe(
      "성 요셉 본당은 이제 성모 마리아 성지로 등록되어 있습니다.",
    );
  });

  it("a name is put in whole, whatever it holds", () => {
    expect(fillIn("tl", "Alisin ang {title}", { title: "Ang {name}", name: "X" })).toBe(
      "Alisin ang {name}",
    );
    expect(fillIn("en", "{title} removed", { title: "$& {x}" })).toBe("$& {x} removed");
  });
});

describe("what the bell lists, and what Saved says", () => {
  it("a day and its time, with the language's own comma between them", () => {
    const when = (locale: Locale) =>
      plain(
        whenLabel(new Date(2026, 11, 1, 19, 5).toISOString(), "2026-12-12", translatorFor(locale)),
      );
    expect(when("en")).toBe("Tue, Dec 1, 7:05 PM");
    expect(when("fr")).toBe("mar. 1er déc., 19:05");
    expect(when("de")).toBe("Di., 1. Dez., 19:05");
    expect(when("zh")).toBe("12月1日周二，19:05");
  });

  it("no verb has to agree with the day's name", () => {
    // "La Présentation du Seigneur au Temple a été ajouté" and its like in Italian, Portuguese.
    const title = "La Présentation du Seigneur au Temple";
    expect(plain(translate("fr", "savedReadings.added", { title }))).toBe(
      `Ajouté à Lectures enregistrées : ${title}.`,
    );
    for (const locale of ["fr", "it", "pt"] as const) {
      for (const key of ["savedReadings.added", "savedReadings.removed"] as const) {
        expect(translate(locale, key, { title: "X" })).toMatch(/\s?: X\.$/);
      }
    }
  });
});

describe("words found wrong in the pictures", () => {
  it("English as America writes it, everywhere the app speaks", () => {
    const british =
      /\b(?:colour|licence|centre|honour|favour|neighbour|programme|kilometre|catalogue)/i;
    const said = (Object.keys(APP_DICTIONARIES.en) as AppKey[])
      .map((k) => [k, APP_DICTIONARIES.en[k]] as const)
      .filter(([, v]) => british.test(v))
      .map(([k]) => k);
    expect(said).toEqual([]);
    expect(translate("en", "liturgical.label")).toBe("Liturgical color");
  });

  it("the Korean line under Downloads reads as one natural sentence each", () => {
    expect(translate("ko", "downloads.lede")).toBe(
      "이 기기에 저장한 페이지와 기도 음성입니다. 비행기 모드에서도 이용할 수 있습니다.",
    );
  });

  it("French sizes are in octets", () => {
    expect(translate("fr", "size.mb", { n: "1,2" })).toBe(`1,2${NBSP}Mo`);
    expect(translate("fr", "size.kb", { n: "350" })).toBe(`350${NBSP}Ko`);
  });
});
