/**
 * 1.4 polish: the website's own short words about its content (a feast's date, a filter, a
 * card's kind, a part's heading, the Rosary's sentence), which its API sends in English, are
 * said in the reader's language; an English reader sees exactly what the API sent; and what
 * must stay English (a patronage, a place, a title) is marked as English. The lines here are
 * the ones the website's presenters write (its src/lib/api-v1/present and lib/content-shared).
 */
import { SUPPORTED_LOCALES, translate, translatorFor, type Locale } from "@/i18n";
import { APP_DICTIONARIES, type AppKey } from "@/i18n/app";
import {
  dayNumberWords,
  englishWeekdays,
  factWords,
  feastWords,
  filterWords,
  headingWords,
  historyLinkWords,
  historyWords,
  lineWords,
  pairLabelWords,
  patronWords,
  phraseWords,
  prayersHeadingWords,
  rosaryDaysSentence,
  rosarySetName,
  typeWords,
} from "@/i18n/content";
import type { SectionKey } from "@/api/types";

const NB = "\u00a0";
const NN = "\u202f";
const en = translatorFor("en");
const OTHERS = SUPPORTED_LOCALES.filter((l) => l !== "en");

const SETS = {
  joyful: { key: "joyful", name: "Joyful Mysteries", days: "Monday & Saturday" },
  luminous: { key: "luminous", name: "Luminous Mysteries", days: "Thursday" },
  sorrowful: { key: "sorrowful", name: "Sorrowful Mysteries", days: "Tuesday & Friday" },
  glorious: { key: "glorious", name: "Glorious Mysteries", days: "Sunday & Wednesday" },
} as const;

/** Words a language shares with English letter for letter, in the dictionary's order. */
const SHARED: Partial<Record<Locale, readonly string[]>> = {
  es: ["filter.guides.general", "filter.church-documents.dogma", "date.circa"],
  fr: [
    "heading.institution",
    "heading.intentions",
    "filter.saints.martyrs",
    "doc.instruction",
    "doc.general",
    "history.kind.mission",
  ],
  de: ["heading.form", "prayerKind.psalm", "history.kind.mission"],
  pt: ["filter.church-documents.dogma", "date.circa"],
  pl: ["prayerKind.psalm"],
  la: ["heading.minister", "date.circa"],
  tl: ["date.beforeChrist"],
};

const ENGLISH =
  /\b(?:Sundays?|Mondays?|Tuesdays?|Wednesdays?|Thursdays?|Fridays?|Saturdays?|January|February|June|July|October|Mysteries|Joyful|Luminous|Sorrowful|Glorious|Feast|begins|About|Since|Defined|translations|steps?|century|tradition)\b/;

describe("the Rosary (flaw 1: English sets and weekdays inside every translation)", () => {
  it("English: one plain sentence for each set", () => {
    expect(Object.values(SETS).map((s) => rosaryDaysSentence(en, s))).toEqual([
      "The Joyful Mysteries are prayed on Mondays and Saturdays.",
      "The Luminous Mysteries are prayed on Thursdays.",
      "The Sorrowful Mysteries are prayed on Tuesdays and Fridays.",
      "The Glorious Mysteries are prayed on Sundays and Wednesdays.",
    ]);
  });

  it("a whole sentence of each language, its set and days in its own words", () => {
    const said = Object.fromEntries(
      SUPPORTED_LOCALES.map((l) => [l, rosaryDaysSentence(translatorFor(l), SETS.sorrowful)]),
    );
    expect(said).toMatchObject({
      es: "Los misterios dolorosos se rezan los martes y los viernes.",
      fr: "Les mystères douloureux se prient le mardi et le vendredi.",
      it: "I misteri del dolore si recitano il martedì e il venerdì.",
      ko: "고통의 신비는 화요일과 금요일에 바칩니다.",
    });
  });

  it.each(OTHERS)("%s: no English in any set's name or sentence", (locale) => {
    const t = translatorFor(locale);
    for (const set of Object.values(SETS)) {
      expect(rosaryDaysSentence(t, set)).not.toMatch(ENGLISH);
      expect(rosarySetName(t, set)).not.toMatch(ENGLISH);
      expect(rosarySetName(t, set)).not.toBe(set.name);
      expect(rosaryDaysSentence(t, set)).not.toMatch(/[{}]/);
    }
  });

  it("other days than the Church's usual ones are still said, by name", () => {
    const moved = { ...SETS.joyful, days: "Monday & Thursday" };
    expect(rosaryDaysSentence(translatorFor("es"), moved)).toBe("Misterios gozosos: lunes, jueves");
    expect(rosaryDaysSentence(translatorFor("zh"), moved)).toBe("欢喜五端：星期一、星期四");
    expect(rosaryDaysSentence(en, moved)).toBe("Joyful Mysteries: Monday, Thursday");
    // A set or a wording the app does not know is shown as it came.
    const odd = { key: "other", name: "Other Mysteries", days: "Every day" };
    expect(rosaryDaysSentence(translatorFor("es"), odd)).toBe("Other Mysteries: Every day");
    expect(englishWeekdays("Saturday, Sunday and Monday")).toEqual([0, 1, 6]);
    expect(englishWeekdays("Monday to Friday")).toBeNull();
  });
});

describe("a saint's line (flaws 2 and 3)", () => {
  const LINE = "Virgin, patron of the Americas · Feast January 1";

  it("says the feast's date in every language, its parts never parted at a line's end", () => {
    const said = Object.fromEntries(
      SUPPORTED_LOCALES.map((l) => [l, feastWords(translatorFor(l), "January 1")]),
    );
    expect(said).toEqual({
      en: `Feast day: January${NB}1`,
      es: `Fiesta: 1${NB}de${NB}enero`,
      fr: `Fête${NN}: 1er${NB}janvier`,
      it: `Festa: 1º${NB}gennaio`,
      de: `Gedenktag: 1.${NB}Januar`,
      pt: `Festa: 1º${NB}de${NB}janeiro`,
      pl: `Dzień wspomnienia: 1${NB}stycznia`,
      la: `Dies festus: 1${NB}Ianuarii`,
      tl: expect.stringMatching(/^[^:]+: Enero.1$/u),
      vi: `Ngày lễ kính: 1${NB}tháng${NB}1`,
      ko: `축일: 1월${NB}1일`,
      zh: "庆日：1月1日",
    });
  });

  it("the patronage stands after its word where the sentence would wrap English in itself", () => {
    expect(patronWords(translatorFor("ko"), "the Americas")).toBe("수호성인: the Americas");
    expect(patronWords(translatorFor("zh"), "the Americas")).toBe("主保：the Americas");
    expect(patronWords(translatorFor("vi"), "the Americas")).toBe("Bổn mạng: the Americas");
    for (const l of ["tl", "vi", "ko", "zh"] as const) {
      // Never inside a sentence of the language's own ("the Americas의 수호성인").
      expect(patronWords(translatorFor(l), "the Americas")).toMatch(/[:：] ?the Americas$/u);
    }
    expect(patronWords(en, "the Americas")).toBe("Patron of the Americas");
  });

  it.each(OTHERS)("%s: the whole line, nothing of it English but the patronage", (locale) => {
    const said = lineWords(translatorFor(locale), LINE);
    expect(said.replace("the Americas", "")).not.toMatch(ENGLISH);
    expect(said.split(" · ")).toHaveLength(2);
  });

  it("a word that would have to be a man's or a woman's is left out, not guessed", () => {
    const es = translatorFor("es");
    expect(lineWords(es, "Martyr · Feast November 28")).toBe(`Fiesta: 28${NB}de${NB}noviembre`);
    expect(lineWords(es, "Saint")).toBe("");
    // A search result's kind is the name of the saints' section: "Santo" stood under "Santa Inés".
    expect(typeWords(es, "Saint")).toBe("Santos");
  });
});

/** Lines as the website's presenters write them, one or more of each kind. */
const LINES = [
  "Blessed · Martyr · Feast November 28",
  "Pope since 2025",
  "264th Pope · 1978–2005",
  "Pope from 1978 to 2005",
  "Marian dogma · defined 1854",
  "Title of the Blessed Virgin Mary · Feast October 7",
  "Nine-day novena · begins 16 December, ending on Christmas Eve",
  "Nine-day novena · the nine days before any feast of Our Lady",
  "30-day novena for healing · any time",
  "Morning prayer · Latin text · 3 translations",
  "Eucharistic devotion · 20 min",
  "Devotion to the Passion · About 30 minutes",
  "Solemnity · December 25 · Christmas season",
  "Season of the liturgical year",
  "How to pray the Rosary · 6 steps",
  "Preparing for Confession",
  "Declaration",
  "Dogmatic Constitution",
  "Catechism of the Catholic Church",
  "Sacrament of Healing",
  "Latin liturgical rite",
  "1978 – 2005",
  "c. 99 – c. 107",
  "Since 2025",
  "Lectio divina · The common practice of the whole Church tradition",
  "A practice of the spiritual life",
  "Family prayer",
];

describe("every other line the website writes", () => {
  it("an English reader sees the API's own words, unchanged", () => {
    for (const line of [...LINES, "Virgin, patron of the Americas · Feast January 1"]) {
      expect(lineWords(en, line)).toBe(line);
      expect(phraseWords(en, line)).toBeNull();
      expect(factWords(en, { value: line, valueLang: "en" })).toEqual({ text: line, lang: "en" });
    }
    expect(typeWords(en, "Church Document")).toBe("Church Document");
    expect(filterWords(en, "saints", "martyrs", "Martyrs")).toBe("Martyrs");
  });

  it.each(OTHERS)("%s: no English word is left in any of them", (locale) => {
    const t = translatorFor(locale);
    for (const line of LINES) {
      const said = lineWords(t, line);
      expect(`${line} -> ${said}`).not.toMatch(
        new RegExp(`-> .*(?:${ENGLISH.source}|\\b(?:devotion|prayer|season|Pope|the|of)\\b)`),
      );
      expect(said).not.toMatch(/[{}]|undefined|^\s*·|·\s*$/);
    }
  });

  it("reads as a native line", () => {
    const de = translatorFor("de");
    const pl = translatorFor("pl");
    expect(lineWords(de, "Marian dogma · defined 1854")).toBe(
      `${translate("de", "site:label.marian.dogma")} · Definiert 1854`,
    );
    expect(lineWords(pl, "How to pray the Rosary · 6 steps")).toBe(
      `${translate("pl", "site:label.guide.rosary")} · 6 kroków`,
    );
    expect(lineWords(de, "Nine-day novena · begins 16 December, ending on Christmas Eve")).toBe(
      `Novene · Beginnt am 16.${NB}Dezember`,
    );
  });

  it("words already in the reader's language, a place or a name stay as they came", () => {
    const es = translatorFor("es");
    for (const line of [
      "Confesor, patrono de la Iglesia universal",
      "Roma, Italia",
      "Novena de nueve días · comienza el 16 de diciembre",
      "Mariana",
      "",
    ]) {
      expect(lineWords(es, line)).toBe(line);
    }
    expect(lineWords(es, "Church-approved Marian apparition · Fatima, Portugal, 1917")).toMatch(
      / · Fatima, Portugal, 1917$/,
    );
  });
});

describe("a page's facts", () => {
  it("a date, a year, a length: in the reader's words; anything else marked as English", () => {
    const fr = translatorFor("fr");
    const said = (value: string) => factWords(fr, { value, valueLang: "en" });
    expect(said("October 11, 1992")).toEqual({ text: "11 octobre 1992" });
    expect(said("January 1")).toEqual({ text: `1er${NB}janvier` });
    expect(said("4th century")).toEqual({ text: "IVe siècle" });
    expect(said("About 1 hour 30 minutes").text).toMatch(/1.h.30.min/);
    expect(said("The United States")).toEqual({ text: "The United States", lang: "en" });
    // The API says when a value is already the reader's: it is never read as English.
    expect(factWords(fr, { value: "1992", valueLang: "fr" })).toEqual({ text: "1992", lang: "fr" });
    expect(factWords(fr, { value: "Rome" })).toEqual({ text: "Rome" });
  });

  it("the day a novena ends is the day itself, not the feast it leads to", () => {
    const es = translatorFor("es");
    const day = (value: string) =>
      factWords(es, { value, valueLang: "en" }).text.replace(/\u00a0/g, " ");
    expect(day("The eve of his feast, 8 August")).toBe("7 de agosto");
    expect(day("The eve of the feast, 1 March")).toBe("28 de febrero");
    expect(day("24 March, the eve of the solemnity")).toBe("24 de marzo");
    expect(day("The feast of Our Lady of Mount Carmel, 16 July")).toBe("16 de julio");
    expect(day("Her feast on 15 October")).toBe("15 de octubre");
    expect(day("Christmas Eve")).toBe("24 de diciembre");
    // No day in it: left as it came, marked as English.
    expect(factWords(es, { value: "Late June", valueLang: "en" })).toEqual({
      text: "Late June",
      lang: "en",
    });
  });
});

describe("headings and their parts (flaw 1: “Days” in English)", () => {
  const IDS = [
    "history",
    "background",
    "theologicalOverview",
    "institution",
    "matterAndForm",
    "minister",
    "recipient",
    "effects",
    "preparation",
    "origin",
    "theologicalSignificance",
    "iconographyNotes",
    "messageHighlights",
    "purpose",
    "intentions",
    "days",
    "howToPractice",
    "practiceInstructions",
    "instructions",
    "practiceText",
    "bodyExcerpt",
    "keyThemes",
    "associatedReadings",
    "guide-what-you-need",
    "guide-when",
    "guide-steps",
    "guide-tips",
    "guide-mysteries",
    "guide-prayers",
    "related",
    "pray-along",
  ];

  it.each(OTHERS)("%s: each part's heading is the reader's, with no tag of another", (locale) => {
    const t = translatorFor(locale);
    for (const id of IDS) {
      const said = headingWords(t, { id, heading: "An English heading", lang: "en" });
      expect(said.text).not.toBe("An English heading");
      expect(said.lang).toBeUndefined();
    }
    for (const heading of ["Prayers", "Prayers of this guide", "Prayers of this novena"]) {
      expect(prayersHeadingWords(t, heading)).not.toBe(heading);
    }
    expect(dayNumberWords(t, "Day 3")).not.toBe("Day 3");
    expect(dayNumberWords(t, "Day 3")).toContain("3");
    expect(pairLabelWords(t, "Matter")).not.toBe("Matter");
  });

  it("a heading the API already says in the reader's language, or that has no word, is kept", () => {
    const de = translatorFor("de");
    expect(headingWords(de, { id: "days", heading: "Die Tage", lang: "de" })).toEqual({
      text: "Die Tage",
      lang: "de",
    });
    expect(headingWords(de, { id: "novelty", heading: "A new part", lang: "en" })).toEqual({
      text: "A new part",
      lang: "en",
    });
    expect(headingWords(en, { id: "days", heading: "Days" })).toEqual({ text: "Days" });
    expect(prayersHeadingWords(de, null)).toBe(translate("de", "item.prayers"));
    expect(dayNumberWords(de, null)).toBeNull();
    expect(dayNumberWords(de, "Vorbereitung")).toBe("Vorbereitung");
  });
});

describe("a list's filters and a search result's kind", () => {
  const FILTERS = (Object.keys(APP_DICTIONARIES.en) as AppKey[])
    .filter((k) => k.startsWith("filter."))
    .map((k) => {
      const [, section, key] = k.split(".") as [string, SectionKey, string];
      return { section, key, label: APP_DICTIONARIES.en[k] };
    });

  it.each(OTHERS)("%s: every filter is said in the reader's language", (locale) => {
    const t = translatorFor(locale);
    const same = FILTERS.filter((f) => filterWords(t, f.section, f.key, f.label) === f.label);
    expect(same.map((f) => `filter.${f.section}.${f.key}`)).toEqual(
      (SHARED[locale] ?? []).filter((k) => k.startsWith("filter.")),
    );
    // One the app does not know (a filter the website adds later) keeps the API's word.
    expect(filterWords(t, "saints", "hermits", "Hermits")).toBe("Hermits");
  });

  it.each(OTHERS)("%s: every kind of search result is said in the reader's language", (locale) => {
    const t = translatorFor(locale);
    for (const kind of ["Prayer", "Pope", "Parish", "Church Document", "Spiritual Life"]) {
      expect(typeWords(t, kind)).not.toBe(kind);
    }
    // One word for a man and a woman, or else the name of the section they are in.
    const oneWord = ["vi", "ko", "zh"].includes(locale);
    expect(typeWords(t, "Saint")).toBe(
      translate(locale, oneWord ? "site:search.type.saint" : "site:nav.saintsTab"),
    );
    expect(typeWords(t, "Something new")).toBe("Something new");
  });
});

describe("the Church's history", () => {
  const EVENT = {
    dateLabel: "May 20, 325",
    kind: "council",
    kindLabel: "Council",
    era: "fathers",
    eraLabel: "The Fathers and the first councils",
  };

  it("an event's date and kind are the reader's; its English keeps the API's words", () => {
    const es = historyWords(translatorFor("es"), EVENT);
    expect(es.date).toBe("20 de mayo de 325");
    expect(es.kind).toBe(translate("es", "site:label.liturgy.council"));
    expect(historyWords(en, EVENT)).toEqual({
      date: "May 20, 325",
      kind: "Council",
      era: "The Fathers and the first councils",
    });
    // A kind or an era the app has no word for is shown as it came.
    expect(
      historyWords(translatorFor("es"), { dateLabel: "Pentecost", kindLabel: "Something" }),
    ).toEqual({ date: "Pentecost", kind: "Something", era: null });
  });

  it("the links that are the website's own words are said; a page's name is marked as English", () => {
    const fr = translatorFor("fr");
    expect(historyLinkWords(fr, { label: "Official text" })).toEqual({ text: "Texte officiel" });
    expect(historyLinkWords(fr, { label: "Pope Leo XIII" })).toEqual({
      text: "Pope Leo XIII",
      lang: "en",
    });
    const doctor = historyLinkWords(fr, { label: "Saint Augustine", asDoctor: true });
    expect(doctor.text).toContain("Saint Augustine");
    expect(doctor.text).not.toBe("Saint Augustine");
  });
});

it.each(OTHERS as readonly Locale[])(
  "%s: every word this part added is translated (the same only where the languages agree)",
  (locale) => {
    const own = APP_DICTIONARIES[locale];
    const alike = (Object.keys(APP_DICTIONARIES.en) as AppKey[]).filter(
      (k) =>
        /^(?:heading|filter|doc|devotion|apparition|riteKind|riteFamily|date|novena\.(?:begins|any)|dogma|prayerKind|prayer\.|history|about|rosary\.(?:set|when))/.test(
          k,
        ) && own[k] === APP_DICTIONARIES.en[k],
    );
    expect(alike).toEqual(SHARED[locale] ?? []);
  },
);
