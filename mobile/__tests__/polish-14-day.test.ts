/**
 * 1.4 polish: the day's own name, its obligation, its rank, its readings' headings and the notes
 * over and under them, in the reader's language (src/screens/dayWords.ts, liturgyWords.ts).
 *
 * fixtures/liturgical-days.json is not written by hand: it is every name, title and note the
 * website's own calendar code gives (nine calendars, 2026 to 2045), so a name the app has no
 * words for, or a pattern it reads wrongly, shows here.
 */
import fs from "node:fs";
import path from "node:path";

import { SUPPORTED_LOCALES, translatorFor, type Locale, type Translate } from "@/i18n";
import { ordinalLabel, romanNumeral } from "@/i18n/format";
import { referenceWords } from "@/i18n/scripture";
import {
  celebrationWords,
  colourWords,
  dayObligation,
  massNoteWords,
  obligationWords,
  readingNoteWords,
} from "@/screens/dayWords";
import { massLabel, rankLabel, readingLabel, seasonLabel } from "@/screens/liturgyWords";
import given from "./fixtures/liturgical-days.json";

const T = Object.fromEntries(SUPPORTED_LOCALES.map((l) => [l, translatorFor(l)])) as Record<
  Locale,
  Translate
>;
const OTHERS = SUPPORTED_LOCALES.filter((l) => l !== "en");
/** Words no other of the app's languages has ("Advent" is German's too, "octave" French's). */
const ENGLISH =
  /(?<!\p{L})(?:(?:Sun|Mon|Tues|Wednes|Thurs|Fri|Satur)day|Week|Ordinary|Easter|Lent|within|after|the|of|Lord|Blessed|Lady|Mass|readings?|Psalms?|lectionary|numbering|shown)(?!\p{L})/iu;
const plain = (text: string) => text.replace(/\u00a0/g, " ");
const said = (locale: Locale, name: string) => plain(celebrationWords(T[locale], name, "en").text);

describe("the day's name", () => {
  it("every day of the seasons and every feast of the Lord and of Our Lady has words in every language", () => {
    expect(given.seasons.length + given.feasts.length).toBeGreaterThan(400);
    for (const locale of OTHERS) {
      const all = new Map<string, string>();
      for (const name of [...given.seasons, ...given.feasts]) {
        const words = celebrationWords(T[locale], name, "en");
        // In the reader's language, so no longer marked as English, and no word of it left.
        expect([name, words.lang]).toEqual([name, undefined]);
        expect(words.text).not.toMatch(ENGLISH);
        expect(words.text).not.toMatch(/[{}]|undefined|NaN/);
        // It is a title: it opens with a capital or a figure, never with a small letter.
        expect(words.text).not.toMatch(/^\p{Ll}/u);
        // Two days never get one name.
        expect([name, all.get(words.text)]).toEqual([name, undefined]);
        all.set(words.text, name);
      }
    }
  });

  it("each language counts its weeks its own way", () => {
    expect(OTHERS.map((l) => said(l, "Friday of the 2nd Week of Advent"))).toEqual([
      "Viernes de la II semana de Adviento",
      "Vendredi de la 2e semaine de l’Avent",
      "Venerdì della II settimana di Avvento",
      "Freitag der 2. Adventswoche",
      "Sexta-feira da 2ª semana do Advento",
      "Piątek 2. tygodnia Adwentu",
      "Feria sexta hebdomadae II Adventus",
      "Biyernes ng Ikalawang Linggo ng Adbiyento",
      "Thứ Sáu Tuần II Mùa Vọng",
      "대림 제2주간 금요일",
      "将临期第二周星期五",
    ]);
    expect(OTHERS.map((l) => said(l, "32nd Sunday in Ordinary Time"))).toEqual([
      "XXXII domingo del Tiempo Ordinario",
      "32e dimanche du temps ordinaire",
      "XXXII domenica del tempo ordinario",
      "32. Sonntag im Jahreskreis",
      "32º domingo do Tempo Comum",
      "32. Niedziela zwykła",
      "Dominica XXXII per annum",
      "Ika-32 Linggo sa Karaniwang Panahon",
      "Chúa Nhật XXXII Thường Niên",
      "연중 제32주일",
      "常年期第三十二主日",
    ]);
    // The first week of French and Portuguese, whose week is feminine and whose Sunday is not.
    expect(said("fr", "1st Sunday of Lent")).toBe("1er dimanche de Carême");
    expect(said("fr", "Monday of the 1st Week of Lent")).toBe("Lundi de la 1re semaine de Carême");
    expect(said("pt", "1st Sunday of Lent")).toBe("1º domingo da Quaresma");
    expect(said("pt", "Monday of the 1st Week of Lent")).toBe(
      "Segunda-feira da 1ª semana da Quaresma",
    );
  });

  it("the days beside a feast, the octaves and the weekdays of Christmas", () => {
    expect(said("de", "Thursday after Ash Wednesday")).toBe("Donnerstag nach Aschermittwoch");
    expect(said("ko", "Monday within the Octave of Easter")).toBe("부활 팔일 축제 월요일");
    expect(said("pl", "Tuesday of Holy Week")).toBe("Wtorek Wielkiego Tygodnia");
    expect(said("es", "Fifth Day within the Octave of the Nativity of the Lord")).toBe(
      "Día V de la Octava de Navidad",
    );
    expect(said("fr", "Christmas Weekday (January 3)")).toBe("Férie du temps de Noël (3 janvier)");
    expect(said("zh", "Christmas Weekday (January 3)")).toBe("圣诞期平日（1月3日）");
    expect(said("vi", "Wednesday after Epiphany")).toBe("Thứ Tư sau Lễ Hiển Linh");
    expect(said("fr", "The Nativity of the Lord")).toBe("La Nativité du Seigneur");
    expect(said("la", "Holy Saturday (Easter Vigil)")).toBe("Sabbatum Sanctum (Vigilia paschalis)");
  });

  it("a week's number stays on the line of the word it counts", () => {
    const set = (l: Locale) => celebrationWords(T[l], "Friday of the 2nd Week of Advent").text;
    expect(set("de")).toBe("Freitag der 2.\u00a0Adventswoche");
    expect(set("fr")).toBe("Vendredi de la 2e\u00a0semaine de l’Avent");
    expect(set("vi")).toBe("Thứ Sáu Tuần\u00a0II Mùa Vọng");
    expect(set("la")).toBe("Feria sexta hebdomadae\u00a0II Adventus");
    expect(celebrationWords(T.fr, "Christmas Weekday (January 3)").text).toBe(
      "Férie du temps de Noël (3\u00a0janvier)",
    );
  });

  it("a saint's own day keeps the saint's name as it came, marked as English", () => {
    expect(given.saints.length).toBeGreaterThan(100);
    for (const locale of OTHERS) {
      for (const name of given.saints) {
        expect(celebrationWords(T[locale], name, "en")).toEqual({ text: name, lang: "en" });
      }
    }
  });

  it("an evening Mass's readings are titled by the day it opens", () => {
    const saints = ["Saint Patrick", "Saint Mary of the Cross"];
    for (const locale of OTHERS) {
      for (const title of given.vigils) {
        const words = celebrationWords(T[locale], title, "en");
        const isSaints = saints.some((name) => title.includes(name));
        expect([title, words.lang]).toEqual([title, isSaints ? "en" : undefined]);
        if (!isSaints) expect(words.text).not.toMatch(ENGLISH);
      }
    }
    expect(said("de", "Vigil of the 3rd Sunday of Advent")).toBe(
      "Vorabendmesse: 3. Adventssonntag",
    );
    expect(said("ko", "Vigil of the Nativity of the Lord")).toBe("주님 성탄 대축일 전야 미사");
    expect(said("it", "Vigil of All Saints")).toBe("Messa vespertina della vigilia: Tutti i Santi");
    expect(said("fr", "Vigil of Pentecost Sunday")).toMatch(
      /^Messe de la veille\s: Dimanche de la Pentecôte$/,
    );
  });

  it("English keeps every word of the website's, and so does a name in another language", () => {
    for (const name of [...given.seasons, ...given.feasts, ...given.saints, ...given.vigils]) {
      expect(celebrationWords(T.en, name, "en")).toEqual({ text: name, lang: "en" });
    }
    // The website may one day send the names in the reader's language.
    expect(celebrationWords(T.de, "Easter Sunday", "de")).toEqual({
      text: "Easter Sunday",
      lang: "de",
    });
    // Words the app has not heard of, and names that only look like one it knows.
    for (const name of [
      "Friday of the 2nd Week of Septuagesima",
      "Someday of the 2nd Week of Advent",
      "Christmas Weekday (Late January)",
      "The Feast of Something New",
      "constructor",
      "",
    ]) {
      expect(celebrationWords(T.de, name, "en")).toEqual({ text: name, lang: "en" });
    }
    expect(celebrationWords(T.de, "12. Dezember")).toEqual({ text: "12. Dezember" });
  });

  it("the figures themselves", () => {
    expect([1, 4, 9, 14, 19, 29, 34, 40, 90].map(romanNumeral)).toEqual([
      "I",
      "IV",
      "IX",
      "XIV",
      "XIX",
      "XXIX",
      "XXXIV",
      "XL",
      "XC",
    ]);
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 34].map((n) => ordinalLabel(n, "en"))).toEqual([
      "1st",
      "2nd",
      "3rd",
      "4th",
      "11th",
      "12th",
      "13th",
      "21st",
      "22nd",
      "34th",
    ]);
    expect([1, 10, 11, 20, 34].map((n) => ordinalLabel(n, "zh"))).toEqual([
      "一",
      "十",
      "十一",
      "二十",
      "三十四",
    ]);
    expect([1, 4, 10, 11].map((n) => ordinalLabel(n, "tl"))).toEqual([
      "Unang",
      "Ikaapat na",
      "Ikasampung",
      "Ika-11",
    ]);
  });
});

describe("the day's rank, its obligation and its readings' headings", () => {
  it("every rank and season the website prints has words in every language", () => {
    for (const locale of OTHERS) {
      for (const pair of given.ranks) {
        const [rank, label] = pair.split("|") as [string, string];
        const words = rankLabel(T[locale], { rank, rankLabel: label });
        expect([label, words === label]).toEqual([label, false]);
      }
    }
    for (const locale of OTHERS) {
      const all = given.seasonLabels.map((pair) => {
        const [season, label] = pair.split("|") as [string, string];
        const words = seasonLabel(T[locale], { season, seasonLabel: label });
        // "Advent" is German's word too.
        if (!(locale === "de" && label === "Advent")) expect(words).not.toBe(label);
        return words;
      });
      expect(new Set(all).size).toBe(6);
    }
    expect(rankLabel(T.de, { rank: "SOLEMNITY", rankLabel: "Paschal Triduum" })).toBe(
      "Österliches Triduum",
    );
    expect(rankLabel(T.ko, { rank: "SOLEMNITY", rankLabel: "Kept as a solemnity" })).toBe(
      "대축일처럼 지냄",
    );
    expect(rankLabel(T.en, { rank: "SOLEMNITY", rankLabel: "Paschal Triduum" })).toBe(
      "Paschal Triduum",
    );
  });

  /** Everything the website's code says beside a rank: the calendar's own words, and the API's. */
  const OBLIGATIONS = [
    ...new Set(
      ["content-shared/liturgical-calendar.ts", "api-v1/today.ts"].flatMap((file) =>
        [
          ...fs
            .readFileSync(path.join(__dirname, "../../src/lib", file), "utf8")
            .matchAll(/[?:n] "((?:Holy|Not a holy) day of obligation[^"]*)"/g),
        ].map((m) => m[1]!),
      ),
    ),
  ];

  it("a holy day of obligation, where it is one, and when it is none", () => {
    expect(OBLIGATIONS.sort()).toEqual([
      "Holy day of obligation",
      "Holy day of obligation (except in the Diocese of Honolulu)",
      "Holy day of obligation in England and Wales",
      "Not a holy day of obligation in the Diocese of Honolulu",
      "Not a holy day of obligation this year",
    ]);
    for (const locale of SUPPORTED_LOCALES) {
      const all = OBLIGATIONS.map((obligationLabel) => {
        const words = dayObligation(T[locale], { obligationLabel, lang: "en" })!;
        if (locale === "en") return expect(words).toEqual({ text: obligationLabel, lang: "en" });
        expect([obligationLabel, words.lang]).toEqual([obligationLabel, undefined]);
        expect(words.text).not.toMatch(/\b(?:Holy|except|this year|Diocese of)\b/);
        return words.text;
      });
      if (locale !== "en") expect(new Set(all).size).toBe(OBLIGATIONS.length);
    }
    expect(obligationWords(T.fr, "Holy day of obligation", "en").text).toBe("Fête d’obligation");
    // Anything new the website may say stays as it came, in its English voice; nothing is nothing.
    expect(obligationWords(T.fr, "Holy day of obligation in Malta", "en")).toEqual({
      text: "Holy day of obligation in Malta",
      lang: "en",
    });
    expect(dayObligation(T.fr, { obligationLabel: null, lang: "en" })).toBeNull();
  });

  it("every heading of the readings, the Easter Vigil's too", () => {
    for (const locale of OTHERS) {
      const all = given.headings.map((pair) => {
        const [kind, label] = pair.split("|") as [string, string];
        const words = readingLabel(T[locale], { kind, label });
        expect([label, words === label]).toEqual([label, false]);
        return words;
      });
      expect(new Set(all).size).toBe(given.headings.length);
    }
    expect(readingLabel(T.de, { kind: "OTHER", label: "Seventh Reading" })).toBe("Siebte Lesung");
    expect(readingLabel(T.zh, { kind: "OTHER", label: "Epistle" })).toBe("书信");
    expect(readingLabel(T.en, { kind: "OTHER", label: "Third Reading" })).toBe("Third Reading");
  });

  it("the Philippines' vigil of the Santo Niño, which the website's dictionaries do not name", () => {
    const mass = { label: "Santo Niño Vigil (Saturday evening)" };
    expect(massLabel(T.tl, mass, "2027-01-16")).toBe("Bisperas: Ang Santo Niño (Sabado ng gabi)");
    expect(massLabel(T.en, mass, "2027-01-16")).toBe(mass.label);
  });
});

describe("the colours a day may have", () => {
  const words = (locale: Locale, ...colorOptions: string[]) =>
    colourWords(T[locale], { color: colorOptions[0], colorOptions });

  it("each choice that the website's calendar gives is one phrase, in every language", () => {
    const choices = fs
      .readFileSync(
        path.join(__dirname, "../../src/lib/content-shared/liturgical-calendar.ts"),
        "utf8",
      )
      .split("const COLOR_CHOICES")[1]!
      .split("};")[0]!
      .match(/\[.+\]/g)!
      .map((list) => JSON.parse(list) as string[]);
    expect(choices.length).toBeGreaterThan(2);
    for (const [first, ...others] of choices) {
      const last = others.at(-1)!.toLowerCase();
      const before = others.slice(0, -1).map((c) => `, ${c.toLowerCase()}`);
      // In English word for word the website's own (liturgicalColorLabel).
      expect(words("en", first!, ...others)).toBe(`${first}${before.join("")} or ${last}`);
      for (const locale of OTHERS) {
        const said = words(locale, first!, ...others)!;
        for (const color of [first!, ...others]) {
          const name = T[locale](`liturgical.${color.toLowerCase()}` as "liturgical.rose");
          expect(said.toLowerCase()).toContain(name.toLowerCase());
        }
      }
    }
  });

  it("in the order and the spelling of each language", () => {
    const all = SUPPORTED_LOCALES.map((l) => [
      words(l, "Rose", "Violet"),
      words(l, "Violet", "White", "Black"),
    ]);
    expect(Object.fromEntries(SUPPORTED_LOCALES.map((l, i) => [l, all[i]]))).toEqual({
      en: ["Rose or violet", "Violet, white or black"],
      es: ["Rosa o morado", "Morado, blanco o negro"],
      fr: ["Rose ou violet", "Violet, blanc ou noir"],
      it: ["Rosaceo o viola", "Viola, bianco o nero"],
      de: ["Rosa oder Violett", "Violett, Weiß oder Schwarz"],
      pt: ["Rosa ou roxo", "Roxo, branco ou preto"],
      pl: ["Różowy lub fioletowy", "Fioletowy, biały lub czarny"],
      la: ["Rosaceus vel violaceus", "Violaceus, albus vel niger"],
      tl: ["Rosas o lila", "Lila, puti o itim"],
      vi: ["Hồng hoặc tím", "Tím, trắng hoặc đen"],
      ko: ["장미색 또는 자색", "자색, 백색 또는 흑색"],
      zh: ["玫瑰色或紫色", "紫色、白色或黑色"],
    });
  });

  it("one colour is its name, and a day without one has no word for it", () => {
    expect(words("en", "Green")).toBe("Green");
    expect(colourWords(T.en, { color: "violet" })).toBe("Violet");
    expect(colourWords(T.en, { color: "violet", colorOptions: [] })).toBe("Violet");
    expect(colourWords(T.en, {})).toBeNull();
  });
});

describe("the notes of the readings", () => {
  it("every note under a reading is said in every language, with its figures", () => {
    expect(given.readingNotes.length).toBeGreaterThan(15);
    for (const locale of OTHERS) {
      for (const note of given.readingNotes) {
        const words = readingNoteWords(T[locale], note);
        expect([note, words.lang]).toEqual([note, undefined]);
        // The place in the Douay-Rheims is written as the reading's own reference is.
        const cited = /Verse numbers follow the Douay-Rheims: ([^.(]+)/.exec(note)?.[1]?.trim();
        const place = cited ? referenceWords(T[locale], cited, { douay: true }) : null;
        expect([cited, place?.lang]).toEqual([cited, undefined]);
        expect(words.text).toContain(place?.text ?? "");
        expect(words.text.replace(place?.text ?? "", "")).not.toMatch(ENGLISH);
        if (note.startsWith("Text withheld")) continue;
        // Every figure is there ("42:4, 42:5" is written once, as "42,4-5").
        const figures = (text: string) => [...new Set(text.match(/\d+/g) ?? [])].sort().join();
        expect([note, figures(words.text)]).toEqual([note, figures(note)]);
      }
    }
    expect(
      readingNoteWords(
        T.es,
        "Psalm 98 of the lectionary is Psalm 97 in the Douay-Rheims (Vulgate) numbering.",
      ).text,
    ).toBe("Numeración de los salmos: 98 en el Leccionario, 97 en la Douay-Rheims (Vulgata).");
    expect(
      readingNoteWords(
        T.de,
        "Psalms 42 and 43 of the lectionary are Psalms 41 and 42 in the Douay-Rheims (Vulgate) numbering. The Douay-Rheims divides verses differently here: modern 43:4 spans Douay 42:4, 42:5.",
      ).text,
    ).toBe(
      "Zählung der Psalmen: 42–43 im Lektionar, 41–42 in der Douay-Rheims (Vulgata). Die Douay-Rheims teilt die Verse hier anders ein: 43,4 = Douay 42,4-5.",
    );
    // Its place in the Douay-Rheims is written as the reading's own reference above it is.
    expect(
      readingNoteWords(
        T.it,
        "Verse numbers follow the Douay-Rheims: Isaias 63:16-17, 19—64:1, 3-8. The Douay-Rheims divides verses differently here: modern 63:19 spans Douay 63:19, 64:1.",
      ).text,
    ).toBe(
      "I versetti sono numerati come nella Douay-Rheims (Vulgata): Isaia 63,16-17.19–64,1.3-8. La Douay-Rheims divide qui i versetti in altro modo: 63,19 = Douay 63,19; 64,1.",
    );
  });

  it("every note over a day's readings is said in every language", () => {
    expect(given.massNotes.length).toBe(9);
    for (const locale of OTHERS) {
      for (const note of given.massNotes) {
        const words = massNoteWords(T[locale], note);
        expect([note, words.lang]).toEqual([note, undefined]);
        expect(words.text.replace(/New York|Via Fidei/g, "")).not.toMatch(ENGLISH);
      }
    }
    const ascension = given.massNotes.find((n) => n.startsWith("In the ecclesiastical"))!;
    const days = /(\w+ \d+), as a holy day.+ (\w+ \d+)\.$/.exec(ascension)!;
    const [thursday, sunday] = [days[1]!, days[2]!].map((d) => d.replace("May ", ""));
    expect(plain(massNoteWords(T.pl, ascension).text)).toBe(
      `W prowincjach kościelnych Boston, Hartford, Nowy Jork, Omaha i Filadelfia Wniebowstąpienie Pańskie obchodzi się w czwartek ${thursday} maja jako święto nakazane. Wszystkie pozostałe prowincje Stanów Zjednoczonych obchodzą je w niedzielę ${sunday} maja.`,
    );
  });

  it("a note with one sentence the app does not know stays whole, marked as English", () => {
    const known =
      "Where the lectionary reads only part of a verse (a/b/c), the whole Douay-Rheims verse is shown.";
    const other = `${known} Another sentence, new to the app.`;
    expect(readingNoteWords(T.fr, other)).toEqual({ text: other, lang: "en" });
    expect(readingNoteWords(T.en, known)).toEqual({ text: known });
    expect(massNoteWords(T.fr, "A note of tomorrow.")).toEqual({
      text: "A note of tomorrow.",
      lang: "en",
    });
    expect(massNoteWords(T.en, given.massNotes[0]!)).toEqual({ text: given.massNotes[0]! });
  });
});
