/**
 * The day's liturgical words in the reader's language (review D4): the API's English rank,
 * season, reading headings and Mass names give way to the app's words wherever the API also
 * sends the code they stand for; anything else stays as the API sends it.
 */
import { translate, type Locale, type MessageKey, type Translate } from "@/i18n";
import {
  massLabel,
  rankLabel,
  readingLabel,
  seasonLabel,
  weekdayName,
} from "@/screens/liturgyWords";

const tFor = (locale: Locale): Translate =>
  Object.assign((k: MessageKey, v?: Record<string, string | number>) => translate(locale, k, v), {
    locale,
    speechLanguage: locale,
  });
const de = tFor("de");
const pl = tFor("pl");
const en = tFor("en");

// The live answer for Saturday 5 December 2026 (/api/v1/today?lang=de): English words, codes.
const DAY = { rank: "WEEKDAY", rankLabel: "Weekday", season: "advent", seasonLabel: "Advent" };
const SECTIONS = [
  { kind: "FIRST_READING", label: "First Reading" },
  { kind: "PSALM", label: "Responsorial Psalm" },
  { kind: "ACCLAMATION", label: "Gospel Acclamation" },
  { kind: "GOSPEL", label: "Gospel" },
];
const MASSES = [{ label: "Saturday Mass" }, { label: "Sunday Vigil (Saturday evening)" }];
const DATE = "2026-12-05";

it("a German day says no English word where the API sends the word's code", () => {
  const words = [
    rankLabel(de, DAY),
    seasonLabel(de, DAY),
    ...SECTIONS.map((s) => readingLabel(de, s)),
    ...MASSES.map((m) => massLabel(de, m, DATE)),
  ];
  expect(words).toEqual([
    "Wochentag",
    "Advent",
    "Erste Lesung",
    "Antwortpsalm",
    "Ruf vor dem Evangelium",
    "Evangelium",
    "Messe am Samstag",
    "Vorabendmesse zum Sonntag (Samstagabend)",
  ]);
  for (const english of ["Weekday", "First Reading", "Responsorial Psalm", "Saturday Mass"]) {
    expect(words).not.toContain(english);
  }
});

it("Polish too; English keeps the website's own words", () => {
  expect(rankLabel(pl, DAY)).toBe("Dzień powszedni");
  expect(seasonLabel(pl, DAY)).toBe("Adwent");
  expect(readingLabel(pl, SECTIONS[0]!)).toBe("Pierwsze czytanie");
  expect(massLabel(pl, MASSES[0]!, DATE)).toBe("Msza z dnia (sobota)");
  expect(massLabel(pl, MASSES[1]!, DATE)).toBe("Msza wigilijna niedzieli (sobota, wieczorem)");
  expect(MASSES.map((m) => massLabel(en, m, DATE))).toEqual([
    "Saturday Mass",
    "Sunday Vigil (Saturday evening)",
  ]);
  expect(readingLabel(en, SECTIONS[1]!)).toBe("Responsorial Psalm");
});

it("the words the website writes in a code's place are said too (1.4)", () => {
  // The Triduum and the Easter octave are printed with their own words, whatever the rank.
  expect(rankLabel(de, { rank: "SOLEMNITY", rankLabel: "Paschal Triduum" })).toBe(
    "Österliches Triduum",
  );
  expect(rankLabel(de, { rank: "SOLEMNITY", rankLabel: "Kept as a solemnity" })).toBe(
    "Wie ein Hochfest gefeiert",
  );
  // The Easter Vigil's readings have one code between them.
  expect(readingLabel(de, { kind: "OTHER", label: "Seventh Reading" })).toBe("Siebte Lesung");
  expect(massLabel(de, { label: "The Ascension of the Lord" }, "2027-05-09")).toBe(
    "Christi Himmelfahrt",
  );
  // Vigils the website's dictionaries do not name: the Philippines', and a country's patron's.
  expect(massLabel(de, { label: "Santo Niño Vigil (Saturday evening)" }, DATE)).toBe(
    "Vorabendmesse: Der Santo Niño (Samstagabend)",
  );
  expect(massLabel(de, { label: "Saint Patrick Vigil (Saturday evening)" }, DATE)).toBe(
    "Vorabendmesse: Saint Patrick (Samstagabend)",
  );
  // English has the website's words for them all.
  for (const [kind, label] of [
    ["OTHER", "Seventh Reading"],
    ["OTHER", "Epistle"],
  ] as const) {
    expect(readingLabel(en, { kind, label })).toBe(label);
  }
  for (const label of [
    "Santo Niño Vigil (Saturday evening)",
    "Saint Patrick Vigil (Saturday evening)",
    "The Ascension of the Lord",
  ]) {
    expect(massLabel(en, { label }, DATE)).toBe(label);
  }
  expect(rankLabel(en, { rank: "SOLEMNITY", rankLabel: "Kept as a solemnity" })).toBe(
    "Kept as a solemnity",
  );
});

it("words the app does not know stay as the API sends them", () => {
  expect(rankLabel(de, { rank: "SOLEMNITY", rankLabel: "A rank of tomorrow" })).toBe(
    "A rank of tomorrow",
  );
  expect(rankLabel(de, { rankLabel: "Weekday" })).toBe("Weekday");
  // A table's own heading, an unknown code.
  expect(readingLabel(de, { kind: "OTHER", label: "Eighth Reading" })).toBe("Eighth Reading");
  expect(readingLabel(de, { kind: "NEW_KIND", label: "Reading" })).toBe("Reading");
  // An evening that is not the date's own weekday, or a vigil nobody has a name for.
  expect(massLabel(de, { label: "Sunday Vigil (Friday evening)" }, DATE)).toBe(
    "Sunday Vigil (Friday evening)",
  );
  expect(massLabel(de, { label: "Something New Vigil (Saturday evening)" }, DATE)).toBe(
    "Something New Vigil (Saturday evening)",
  );
});

it("the Ascension's observances and a holy day's vigil take the website's words", () => {
  expect(massLabel(de, { label: "The Ascension, where kept on Thursday" }, "2027-05-06")).toBe(
    "Christi Himmelfahrt, wo sie am Donnerstag gefeiert wird",
  );
  // 7 December 2026 (a Monday): the Immaculate Conception's vigil that evening.
  expect(
    massLabel(de, { label: "Immaculate Conception Vigil (Monday evening)" }, "2026-12-07"),
  ).toBe("Vorabendmesse zu Mariä Empfängnis (Montagabend)");
});

it("the weekday in the reader's language, in Latin as the Church names it", () => {
  expect(weekdayName(DATE, "de")).toBe("Samstag");
  expect(weekdayName(DATE, "la")).toBe("Sabbato");
  expect(weekdayName(DATE, "en")).toBe("Saturday");
});
