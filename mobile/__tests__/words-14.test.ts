/**
 * The app's own words as a reader of each language meets them: a reminder's sentence for every
 * day of the week, a date, a year or a time after its small word, a button, a tab or a page
 * called in a sentence by its own name, one word for one thing, and nothing said of anybody that
 * may not be true of them. What a rule can see is held over every word of all 12 dictionaries,
 * so a word written later is read by it too.
 */
import fs from "node:fs";
import path from "node:path";

import { Platform } from "react-native";

import { SUPPORTED_LOCALES, translate, translatorFor, type Locale, type MessageKey } from "@/i18n";
import { ANDROID_WORDS } from "@/i18n/android";
import { APP_DICTIONARIES, type AppKey } from "@/i18n/app";
import {
  doctorWords,
  factWords,
  historyLinkWords,
  lineWords,
  phraseWords,
  typeWords,
} from "@/i18n/content";
import { formatDayOfYear, ordinalLabel } from "@/i18n/format";
import { joinName, joinNumber } from "@/i18n/names";
import siteEn from "@/i18n/site/en.json";
import { typeset } from "@/i18n/typography";
import { formatTime } from "@/components/TimeStepper";
import { kindWords, lineRepeatsTitle } from "@/mycontent/kinds";
import { weekdayName } from "@/reminders/text";
import { sectionCardLines } from "@/screens/sections";

const APP_KEYS = Object.keys(APP_DICTIONARIES.en) as AppKey[];
const EVERY_KEY: readonly MessageKey[] = [
  ...APP_KEYS,
  ...(Object.keys(siteEn).map((k) => `site:${k}`) as `site:${string}`[]),
];

/** A text with every kind of space as a plain one. */
const plain = (text: string) => text.replace(/[\u00a0\u202f]/g, " ");
const say = (locale: Locale, key: MessageKey, vars?: Record<string, string | number>) =>
  plain(translate(locale, key, vars));

describe("a reminder's sentence, for every day of the week", () => {
  /** The days by their names, Sunday first. */
  const DAYS: Record<Locale, string> = {
    en: "Sunday Monday Tuesday Wednesday Thursday Friday Saturday",
    es: "domingo lunes martes miércoles jueves viernes sábado",
    fr: "dimanche lundi mardi mercredi jeudi vendredi samedi",
    it: "domenica lunedì martedì mercoledì giovedì venerdì sabato",
    de: "Sonntag Montag Dienstag Mittwoch Donnerstag Freitag Samstag",
    pt: "domingo segunda-feira terça-feira quarta-feira quinta-feira sexta-feira sábado",
    pl: "niedziela poniedziałek wtorek środa czwartek piątek sobota",
    la: "Dominica Feria_secunda Feria_tertia Feria_quarta Feria_quinta Feria_sexta Sabbato",
    tl: "Linggo Lunes Martes Miyerkules Huwebes Biyernes Sabado",
    vi: "Chủ_Nhật Thứ_Hai Thứ_Ba Thứ_Tư Thứ_Năm Thứ_Sáu Thứ_Bảy",
    ko: "일요일 월요일 화요일 수요일 목요일 금요일 토요일",
    zh: "星期日 星期一 星期二 星期三 星期四 星期五 星期六",
  };
  /** "*" is the day's name. Where the day changes with its sentence, all seven are written. */
  const WEEKLY: Record<Locale, string | readonly string[]> = {
    en: "Every * at 8:00 AM",
    es: "Cada * a las 8:00",
    fr: "Chaque * à 8:00",
    it: "Ogni * alle 8:00",
    de: "Jeden * um 8:00",
    pt: [
      "Todo domingo às 8:00",
      "Toda segunda-feira às 8:00",
      "Toda terça-feira às 8:00",
      "Toda quarta-feira às 8:00",
      "Toda quinta-feira às 8:00",
      "Toda sexta-feira às 8:00",
      "Todo sábado às 8:00",
    ],
    pl: [
      "W każdą niedzielę o 8:00",
      "W każdy poniedziałek o 8:00",
      "W każdy wtorek o 8:00",
      "W każdą środę o 8:00",
      "W każdy czwartek o 8:00",
      "W każdy piątek o 8:00",
      "W każdą sobotę o 8:00",
    ],
    la: "Singulis hebdomadis, *, hora 8:00",
    tl: "Tuwing * sa ganap na 8:00 AM",
    vi: "Mỗi * lúc 8:00",
    ko: "매주 * 오전 8:00",
    zh: "每* 8:00",
  };
  const EVERY_TWO_WEEKS: Record<Locale, string | readonly string[]> = {
    en: "Every two weeks on * at 8:00 AM",
    es: "Cada dos semanas, el * a las 8:00",
    fr: "Toutes les deux semaines le * à 8:00",
    it: "Ogni due settimane, di *, alle 8:00",
    de: "Alle zwei Wochen am * um 8:00",
    pt: [
      "A cada duas semanas, no domingo, às 8:00",
      "A cada duas semanas, na segunda-feira, às 8:00",
      "A cada duas semanas, na terça-feira, às 8:00",
      "A cada duas semanas, na quarta-feira, às 8:00",
      "A cada duas semanas, na quinta-feira, às 8:00",
      "A cada duas semanas, na sexta-feira, às 8:00",
      "A cada duas semanas, no sábado, às 8:00",
    ],
    pl: [
      "Co dwa tygodnie w niedzielę o 8:00",
      "Co dwa tygodnie w poniedziałek o 8:00",
      "Co dwa tygodnie we wtorek o 8:00",
      "Co dwa tygodnie w środę o 8:00",
      "Co dwa tygodnie w czwartek o 8:00",
      "Co dwa tygodnie w piątek o 8:00",
      "Co dwa tygodnie w sobotę o 8:00",
    ],
    la: "Alternis hebdomadis, *, hora 8:00",
    tl: "Kada dalawang linggo, tuwing *, sa ganap na 8:00 AM",
    vi: "Hai tuần một lần vào * lúc 8:00",
    ko: "2주마다 * 오전 8:00",
    zh: "每两周的* 8:00",
  };
  const DAILY: Record<Locale, string> = {
    en: "Daily at 8:00 AM",
    es: "Cada día a las 8:00",
    fr: "Chaque jour à 8:00",
    it: "Ogni giorno alle 8:00",
    de: "Täglich um 8:00",
    pt: "Todos os dias às 8:00",
    pl: "Codziennie o 8:00",
    la: "Cotidie hora 8:00",
    tl: "Araw-araw sa ganap na 8:00 AM",
    vi: "Hằng ngày lúc 8:00",
    ko: "매일 오전 8:00",
    zh: "每天 8:00",
  };

  it.each(SUPPORTED_LOCALES)("%s: daily, weekly and every two weeks, all seven days", (locale) => {
    const time = formatTime(8, 0, locale);
    const said = (key: MessageKey) =>
      [0, 1, 2, 3, 4, 5, 6].map((d) => say(locale, key, { day: weekdayName(d, locale), time }));
    const written = (text: string | readonly string[]) =>
      typeof text === "string"
        ? DAYS[locale].split(" ").map((day) => text.replace("*", day.replace("_", " ")))
        : text;
    expect(said("reminders.when.weekly")).toEqual(written(WEEKLY[locale]));
    expect(said("reminders.when.biweekly")).toEqual(written(EVERY_TWO_WEEKS[locale]));
    expect(say(locale, "reminders.when.daily", { time })).toBe(DAILY[locale]);
  });

  it("one o'clock is one hour in Spanish, Italian and Portuguese, the others are many", () => {
    const daily = (locale: Locale, hour: number, minute = 0) =>
      say(locale, "reminders.when.daily", { time: formatTime(hour, minute, locale) });
    expect([daily("es", 1), daily("es", 1, 30), daily("es", 2), daily("es", 13)]).toEqual([
      "Cada día a la 1:00",
      "Cada día a la 1:30",
      "Cada día a las 2:00",
      "Cada día a las 13:00",
    ]);
    expect([daily("it", 1), daily("it", 8), daily("it", 11), daily("it", 13)]).toEqual([
      "Ogni giorno all’1:00",
      "Ogni giorno alle 8:00",
      "Ogni giorno alle 11:00",
      "Ogni giorno alle 13:00",
    ]);
    // Portuguese counts the hour after midnight as one, too.
    expect([daily("pt", 1), daily("pt", 0, 30), daily("pt", 10), daily("pt", 13)]).toEqual([
      "Todos os dias à 1:00",
      "Todos os dias à 0:30",
      "Todos os dias às 10:00",
      "Todos os dias às 13:00",
    ]);
    // Inside a longer sentence, and written by a phone with two figures.
    expect(say("es", "saved.prayDailyAdded", { time: "1:15" })).toMatch(/cada día a la 1:15\.$/);
    expect(say("es", "reminders.when.daily", { time: "01:00" })).toBe("Cada día a la 01:00");
    expect(say("it", "reminders.when.daily", { time: "01:00" })).toBe("Ogni giorno alle 01:00");
  });
});

describe("Italian: the article before a number said with a vowel first", () => {
  const december = (day: number) => formatDayOfYear({ month: 12, day }, "it");

  it("the days, the weeks and the years that the app speaks of", () => {
    expect(say("it", "myContent.until", { date: december(8) })).toBe(
      "Nove giorni, fino all’8 dicembre",
    );
    expect(say("it", "myContent.state.ended", { date: december(8) })).toBe(
      "I suoi nove giorni sono finiti l’8 dicembre",
    );
    expect(say("it", "novena.begins", { date: december(11) })).toBe("Inizia l’11 dicembre");
    expect(say("it", "calendar.weekOf", { date: december(8) })).toBe("Settimana dell’8 dicembre");
    expect(say("it", "site:label.saint.popeFromTo", { start: 858, end: 867 })).toBe(
      "Papa dall’858 all’867",
    );
    expect(say("it", "date.since", { year: 867 })).toBe("Dall’867");
    // The same number said with a consonant first, and the first of a month, keep the article.
    expect(say("it", "novena.begins", { date: december(18) })).toBe("Inizia il 18 dicembre");
    expect(say("it", "date.since", { year: 1118 })).toBe("Dal 1118");
    expect(say("it", "novena.begins", { date: december(1) })).toBe("Inizia il 1º dicembre");
    // The eighth and the eleventh week, as they are numbered.
    const week = (n: number) =>
      say("it", "day.ordinary.weekday", { weekday: "Lunedì", nth: ordinalLabel(n, "it", "f") });
    expect([week(8), week(11), week(18), week(13)]).toEqual([
      "Lunedì dell’VIII settimana del tempo ordinario",
      "Lunedì dell’XI settimana del tempo ordinario",
      "Lunedì della XVIII settimana del tempo ordinario",
      "Lunedì della XIII settimana del tempo ordinario",
    ]);
  });

  it("every sentence with an article before what is put in, for every day and many years", () => {
    const ARTICLE = /(?:^|[^\p{L}])(?:il|al|del|dal|nel|sul|la|alla|della|dalla|nella|sulla)/iu;
    const held = new RegExp(`${ARTICLE.source} (?=\\{\\w+\\})`, "iu");
    const keys = EVERY_KEY.filter((key) => held.test(translate("it", key)));
    expect(keys.length).toBeGreaterThan(12);
    const days = Array.from({ length: 31 }, (_, i) => i + 1);
    const years = [80, 88, 108, 180, 181, 795, 800, 816, 899, 900, 1081, 1100, 1118, 1800, 2025];
    // Said "otto…" or "undici": 8, 11, the eighties and the eight hundreds.
    const vowelFirst = (n: number) =>
      n === 8 || n === 11 || (n >= 80 && n < 90) || (n / 100) >> 0 === 8;
    const wrong: string[] = [];
    for (const key of keys) {
      for (const n of [...days, ...years]) {
        const figure = days.includes(n) ? december(n) : String(n);
        const vars = Object.fromEntries(
          [...translate("it", key).matchAll(/\{(\w+)\}/g)].map((m) => [m[1]!, figure]),
        );
        const said = say("it", key, vars);
        const apart = new RegExp(`${ARTICLE.source} ${n}(?!\\d)`, "iu").test(said);
        const joined = new RegExp(`(?:^|[^\\p{L}])(?:|al|del|dal|nel|sul)l’${n}(?!\\d)`, "iu").test(
          said,
        );
        if (vowelFirst(n) ? apart || !joined : joined || !apart) wrong.push(`${key}: ${said}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it("a number of things, and what is no number", () => {
    expect(joinNumber("it", "i", "8")).toBe("gli 8");
    expect(joinNumber("it", "Dai", "11 anni")).toBe("Dagli 11 anni");
    expect(joinNumber("it", "i", "20")).toBeNull();
    expect(joinNumber("it", "il", "Angelus")).toBeNull();
    expect(joinNumber("it", "il", "8h")).toBeNull();
    expect(joinNumber("fr", "le", "8 décembre")).toBeNull();
  });
});

describe("French", () => {
  it('"de" gives up its vowel before a name that begins with one', () => {
    const unmark = (title: string) => say("fr", "myContent.uncompleteNamed", { title });
    expect(unmark("Acte de contrition")).toBe("Retirer la marque « prié » d’Acte de contrition");
    expect(unmark("Évangile du jour")).toBe("Retirer la marque « prié » d’Évangile du jour");
    expect(unmark("Hymne à la Vierge")).toBe("Retirer la marque « prié » d’Hymne à la Vierge");
    expect(unmark("Notre Père")).toBe("Retirer la marque « prié » de Notre Père");
    // Not before "onze", a call, or an h that English breathes.
    for (const name of ["Onze prières", "Ô Sagesse", "Hail Mary"]) {
      expect(joinName("fr", "de", name)).toBeNull();
    }
  });

  it('the first is "1er" and "Ier", the second "2e" and "IIe"', () => {
    const fr = translatorFor("fr");
    const line = (text: string) => plain(lineWords(fr, text));
    expect([line("1st Pope"), line("2nd Pope"), line("266th Pope")]).toEqual([
      "1er pape",
      "2e pape",
      "266e pape",
    ]);
    expect([line("1st century"), line("2nd century"), line("13th century")]).toEqual([
      "Ier siècle",
      "IIe siècle",
      "XIIIe siècle",
    ]);
  });
});

describe("what a sentence names, it names by its own words", () => {
  const MARKS: Record<Locale, readonly [string, string]> = {
    en: ["“", "”"],
    es: ["«", "»"],
    fr: ["« ", " »"],
    it: ["«", "»"],
    de: ["„", "“"],
    pt: ["“", "”"],
    pl: ["„", "”"],
    la: ["«", "»"],
    tl: ["“", "”"],
    vi: ["“", "”"],
    ko: ["‘", "’"],
    zh: ["“", "”"],
  };
  /** [the sentence, the button, the tab or the part of the app it tells of]. */
  const NAMED: readonly [MessageKey, MessageKey][] = [
    ["downloads.empty", "downloads.download"],
    ["prayAlong.offlineNotDownloaded", "downloads.download"],
    // 1.5: the box that keeps a page is "Save" (Favorite was retired).
    ["favorites.empty", "site:common.saveItem"],
    ["myContent.prayerFromPage", "box.prayDaily"],
    ["parish.withdrawn.chooseHint", "parish.search"],
    ["parish.withdrawn.dismissHint", "tabs.myParish"],
    ["account.syncNote", "tabs.myParish"],
    ["box.setParishHint", "tabs.myParish"],
    ["box.setParishOnHint", "tabs.myParish"],
    ["onboarding.location.body", "parish.nearMe"],
    ["onboarding.location.body", "site:parishes.locate.button"],
    ["goals.completeBody", "goals.completed"],
    ["goals.finished", "goals.completed"],
    ["goals.archivedSaid", "goals.archived"],
    ["goals.archivedSaid", "site:profile.section.goals"],
    ["account.everywhere.ended", "account.logOutEverywhere"],
  ];
  /** Where a language tells of it without its name ("your parish", "the Goals page"). */
  const IN_OTHER_WORDS: readonly string[] = [
    "la account.syncNote tabs.myParish",
    "en goals.archivedSaid site:profile.section.goals",
  ];

  it.each(SUPPORTED_LOCALES)("%s: a button, a tab, a page, in quotation marks", (locale) => {
    const [open, close] = MARKS[locale];
    const missing = NAMED.filter(([sentence, name]) => {
      // "Archived (3)": the number is not part of the name.
      const called = say(locale, name).replace(/\s*[(（]\{count\}[)）]$/u, "");
      return !say(locale, sentence).includes(`${open}${called}${close}`);
    }).map(([sentence, name]) => `${locale} ${sentence} ${name}`);
    expect(missing).toEqual(IN_OTHER_WORDS.filter((x) => x.startsWith(`${locale} `)));
  });

  /**
   * What is in quotation marks and names nothing of the app: Android's own page for exact times,
   * the Church's Latin and the Masses of the Missal.
   */
  const NAMED_ELSEWHERE = /^(?:reminders\.exact\.note|apparition\.nihilObstat|mass\.note\.\w+)$/;

  it.each(SUPPORTED_LOCALES)("%s: whatever is in quotation marks is called so", (locale) => {
    const [open, close] = MARKS[locale].map((mark) => mark.trim());
    const quoted = new RegExp(`${open}([^${open}${close}]+)${close}`, "gu");
    // "Archived (3)": the number is not part of the name.
    const name = (text: string) => text.replace(/\s*[(（]\{count\}[)）]$/u, "").trim();
    const names = new Set(EVERY_KEY.map((key) => name(say(locale, key))));
    // The French mark of a prayer that was prayed. A title or a name that is put in is its own.
    names.add("prié");
    const unknown = APP_KEYS.filter((key) => !NAMED_ELSEWHERE.test(key)).flatMap((key) =>
      [...say(locale, key).matchAll(quoted)]
        .map((found) => name(found[1]!))
        .filter((called) => !/^\{\w+\}$/.test(called) && !names.has(called))
        .map((called) => `${key}: ${called}`),
    );
    expect(unknown).toEqual([]);
  });

  it.each(SUPPORTED_LOCALES.filter((l) => l !== "la"))(
    "%s: the parts of Saved by their headings (Latin declines them)",
    (locale) => {
      const prayers = say(locale, "saved.prayers");
      const readings = say(locale, "saved.readings");
      const of = (name: string, keys: readonly AppKey[]) =>
        keys.filter((key) => !say(locale, key).includes(name));
      expect(
        of(prayers, [
          "saved.prayDailyHint",
          "saved.prayDailyOnHint",
          "saved.prayDailyAdded",
          "saved.prayNovenaHint",
          "saved.prayNovenaAdded",
          "saved.removeNamed",
          "saved.said.added",
          "saved.said.removed",
          "saved.said.reminderOff",
          "saved.remindMeDetail",
        ]),
      ).toEqual([]);
      expect(
        of(readings, [
          "savedReadings.saveHint",
          "savedReadings.savedHint",
          "savedReadings.added",
          "savedReadings.removed",
          "savedReadings.removeNamed",
        ]),
      ).toEqual([]);
    },
  );

  it.each(SUPPORTED_LOCALES)("%s: the parish's box is headed as its tab is", (locale) => {
    expect(say(locale, "parish.mine")).toBe(say(locale, "tabs.myParish"));
  });

  it.each(SUPPORTED_LOCALES)("%s: the Calendar by a word of its page's title", (locale) => {
    const calendar = say(locale, "tabs.calendar");
    const title = say(locale, "site:nav.liturgicalCalendar");
    expect(title.toLowerCase()).toContain(calendar.toLowerCase());
    expect(say(locale, "calendar.churchNote")).toContain(calendar);
    // (Latin: "in Calendario".)
    expect(say(locale, "savedReadings.openHint")).toContain(calendar.replace(/um$/, ""));
  });
});

describe("one word for one thing", () => {
  /**
   * The English word, and what each language calls it wherever the English says it: a second
   * word ("conexio" beside "conexus", "Ton" beside "Audio") would be a second thing.
   */
  const THINGS: readonly [RegExp, Record<Exclude<Locale, "en">, RegExp>][] = [
    [
      /\breminders?\b/i,
      {
        es: /recordatorio/i,
        fr: /rappel/i,
        it: /promemoria/i,
        de: /Erinnerung/i,
        pt: /lembrete/i,
        pl: /przypomnie/i,
        la: /\bmonit(?!ion)/i,
        tl: /paalala/i,
        vi: /lời nhắc/i,
        ko: /알림|알려/,
        zh: /提醒/,
      },
    ],
    [
      /\bnotifications?\b/i,
      {
        es: /notificaci/i,
        fr: /notification/i,
        it: /notific/i,
        de: /Mitteilung/,
        pt: /notificaç/i,
        pl: /powiadomie/i,
        la: /\bnunti/i,
        tl: /abiso/i,
        vi: /thông báo/i,
        ko: /알림/,
        zh: /通知/,
      },
    ],
    [
      /\bmilestones?\b/i,
      {
        es: /\bhitos?\b/i,
        fr: /étape/i,
        it: /\btapp[ae]\b/i,
        de: /Meilenstein/,
        pt: /\bmarcos?\b/i,
        pl: /kamie/i,
        la: /miliari/i,
        tl: /milestone/i,
        vi: /cột mốc/i,
        ko: /이정표/,
        zh: /里程碑/,
      },
    ],
    [
      /\bguides?\b/i,
      {
        es: /guía/i,
        fr: /guide/i,
        it: /guid[ae]/i,
        de: /Anleitung/,
        pt: /guia/i,
        pl: /przewodnik/i,
        la: /enchiridi/i,
        tl: /gabay/i,
        vi: /hướng dẫn/i,
        ko: /안내/,
        zh: /指南/,
      },
    ],
    [
      /\bnovenas?\b/i,
      {
        es: /novena/i,
        fr: /neuvaine/i,
        it: /novena/i,
        de: /Novene/,
        pt: /novena/i,
        pl: /nowenn/i,
        la: /novendi/i,
        tl: /nobena/i,
        vi: /tuần cửu nhật/i,
        ko: /9일 기도/,
        zh: /九日敬礼/,
      },
    ],
    [
      /\bconnection\b/i,
      {
        es: /conexión/i,
        fr: /connexion/i,
        it: /connessione/i,
        de: /Verbindung/,
        pt: /conexão/i,
        pl: /połączeni/i,
        la: /conexu/i,
        tl: /koneksyon/i,
        vi: /kết nối/i,
        ko: /연결/,
        zh: /网络|连接|联网/,
      },
    ],
    [
      /\bdevices?\b/i,
      {
        es: /dispositivo/i,
        fr: /appareil/i,
        it: /dispositiv/i,
        de: /Gerät/,
        pt: /dispositivo/i,
        pl: /urządze/i,
        la: /instrument/i,
        tl: /device/i,
        vi: /thiết bị/i,
        ko: /기기/,
        zh: /设备/,
      },
    ],
    [
      /\baudio\b/i,
      {
        es: /audio/i,
        fr: /audio/i,
        it: /audio/i,
        de: /Audio/,
        pt: /áudio/i,
        pl: /audio/i,
        la: /\bson/i,
        tl: /audio/i,
        vi: /âm thanh/i,
        ko: /음성/,
        zh: /音频/,
      },
    ],
    [
      /\bpasswords?\b/i,
      {
        es: /contraseña/i,
        fr: /mots? de passe/i,
        it: /password/i,
        de: /Passw/,
        pt: /senha/i,
        pl: /hasł/i,
        la: /tesser/i,
        tl: /password/i,
        vi: /mật khẩu/i,
        ko: /비밀번호/,
        zh: /密码/,
      },
    ],
  ];

  it.each(SUPPORTED_LOCALES.filter((l) => l !== "en"))("%s", (locale) => {
    const other: string[] = [];
    for (const [english, words] of THINGS) {
      const keys = APP_KEYS.filter((k) => english.test(APP_DICTIONARIES.en[k]));
      expect(keys.length).toBeGreaterThan(3);
      for (const key of keys) {
        const text = say(locale, key);
        if (!words[locale as Exclude<Locale, "en">].test(text)) other.push(`${key}: ${text}`);
      }
    }
    expect(other).toEqual([]);
  });

  it("a setting is spoken of by its name: the voice, and how the app looks", () => {
    for (const locale of SUPPORTED_LOCALES) {
      const has = (key: AppKey, name: MessageKey) =>
        // (German capitals and Latin endings apart: the beginning of the word is enough.)
        say(locale, key).toLowerCase().includes(say(locale, name).toLowerCase().slice(0, 4));
      for (const key of [
        "player.voiceAndSpeed",
        "profile.audioNoteLive",
        "account.delete.onThisPhone",
      ] as const) {
        if (locale === "la") expect(say(locale, key)).toMatch(/\bvo(?:x|cem)\b/i);
        else
          expect([locale, key, has(key, "site:profile.settings.audio.voice")]).toEqual([
            locale,
            key,
            true,
          ]);
      }
      expect([
        locale,
        has("account.delete.onThisPhone", "site:profile.settings.section.appearance"),
      ]).toEqual([locale, true]);
    }
  });

  it("English and Filipino log in and log out, as their buttons say", () => {
    const signs = (["en", "tl"] as const).flatMap((locale) =>
      APP_KEYS.filter((k) => /\bsign(?:ed|ing|s)?[ -]?(?:in|out)\b/i.test(say(locale, k))).map(
        (k) => `${locale} ${k}`,
      ),
    );
    expect(signs).toEqual([]);
  });

  it('Portuguese: Via Fidei is "o", what is searched is "buscar", a device never "aparelho"', () => {
    const wrong = APP_KEYS.filter((k) =>
      /\b(?:a|da|na|à|pela) Via Fidei\b|\bsecç|\baparelho|\bpesquis|\bprocurar\b/iu.test(
        say("pt", k),
      ),
    );
    expect(wrong).toEqual([]);
  });

  it('Polish: on a tab ("na karcie"), not in one', () => {
    expect(APP_KEYS.filter((k) => /\bw karcie\b|zakład/iu.test(say("pl", k)))).toEqual([]);
  });

  it("German: a space before the dots of what is still going on", () => {
    expect(APP_KEYS.filter((k) => /\p{L}…/u.test(say("de", k)))).toEqual([]);
  });

  it('Latin: no word in two forms, and nobody "egressus" or "ingressus"', () => {
    const old =
      /conexion|admoni|monition|notification|praedilect|\bdu(?:x|ce|cis|ctus)\b|novena|gressus es|egredi|\bnatus es|iterum tempta/iu;
    expect(APP_KEYS.filter((k) => old.test(say("la", k)))).toEqual([]);
  });

  it('Vietnamese: the Church is "Giáo hội", but in the three names that have "Hội Thánh"', () => {
    const names = /(?:Tiến sĩ|Mẹ|Giáo lý) Hội Thánh/giu;
    const other = /Hội Thánh|Giáo Hội|Tông Đồ/u;
    expect(APP_KEYS.filter((k) => other.test(say("vi", k).replace(names, "")))).toEqual([]);
  });
});

describe("no long dash", () => {
  it.each(SUPPORTED_LOCALES)(
    "%s: none in the app's words, and a short one only in a range",
    (locale) => {
      const words = [
        ...Object.entries(APP_DICTIONARIES[locale]),
        ...Object.entries(ANDROID_WORDS[locale] ?? {}),
      ];
      const dashed = words.filter(([, text]) => /—|(?<![\d}])–|–(?![\d{])/u.test(text));
      expect(dashed).toEqual([]);
    },
  );

  it("nor in a line the website writes with one, in any language: the language's colon", () => {
    expect(lineWords(translatorFor("en"), "Doctor of the Church — Angelic Doctor")).toBe(
      "Doctor of the Church: Angelic Doctor",
    );
    expect(lineWords(translatorFor("en"), "Litany — invocations and responses · 12 min")).toBe(
      "Litany: invocations and responses · 12 min",
    );
    // One already in the reader's language, too.
    expect(plain(lineWords(translatorFor("fr"), "Litanie — invocations et réponses"))).toBe(
      "Litanie : invocations et réponses",
    );
    for (const locale of SUPPORTED_LOCALES) {
      const t = translatorFor(locale);
      for (const line of ["Doctor of the Church — Angelic Doctor", "Saint — Bishop of Hippo"]) {
        expect(lineWords(t, line, "saint-thomas-aquinas")).not.toMatch(/—/);
      }
    }
  });
});

describe("nothing is said of anybody that may not be true of them", () => {
  it("what was added, removed or downloaded: no word of the sentence has to agree with its name", () => {
    const keys: readonly AppKey[] = [
      "item.favorited",
      "item.unfavorited",
      "downloads.removed",
      "downloads.updated",
      "downloads.done",
      "downloads.failed",
      "favorites.removed",
      "saved.said.added",
      "saved.said.removed",
      "saved.removeBody",
      "myContent.completeNamed",
      "myContent.uncompleteNamed",
      "myContent.said.done",
      "myContent.said.undone",
      // 1.5: a sacrament added on its page, or removed.
      "sacraments.said.added",
      "sacraments.said.removed",
      "sacraments.removeQuestion",
    ];
    /** A participle or an adjective right after the name, with or without "is" or "was". */
    const agrees: Partial<Record<Locale, RegExp>> = {
      es: /Xyz»? (?:(?:est[áa]|fue|ha sido|será) )?\p{L}+(?:ad|id)[oa]\b/u,
      fr: /Xyz(?: »)? (?:(?:est|a été|sera) )?\p{L}+(?:é|ée)\b/u,
      it: /Xyz»? (?:(?:è|è stato|è stata|sarà) )?\p{L}+(?:at|it|ut|ss|rt)[oa]\b/u,
      pt: /Xyz”? (?:(?:est[áa]|foi|será) )?\p{L}+(?:ad|íd|id)[oa]\b/u,
      pl: /Xyz”? (?:(?:jest|został|zostanie) )?\p{L}+(?:ane|one|ony|ony|alne|ęte)\b/u,
      la: /Xyz»? (?:\p{L}+ )*(?:\p{L}+(?:at|it|ot|pt)(?:a|um)) est\b/u,
    };
    const wrong = Object.entries(agrees).flatMap(([locale, rule]) =>
      keys
        .map((key) => say(locale as Locale, key, { title: "Xyz" }))
        .filter((said) => rule.test(said))
        .map((said) => `${locale}: ${said}`),
    );
    expect(wrong).toEqual([]);
  });

  it("the reader is neither a man nor a woman", () => {
    const him: Partial<Record<Locale, RegExp>> = {
      es: /\b(?:conectado|desconectado|bienvenido|seguro de)\b/i,
      fr: /\b(?:vous (?:êtes|étiez|avez été|n’étiez plus|serez) (?:dé)?connecté|bienvenu|êtes né|êtes sûr)\b/iu,
      it: /\b(?:sei (?:uscito|entrato|connesso|nato|sicuro)|benvenuto(?!,? \{name\}))\b/i,
      pt: /\b(?:bem-vindo|você (?:está|foi|estava) (?:des)?conectado|nascido)\b/iu,
      pl: /(?<!\p{L})(?:\p{L}+ł(?:eś|aś)|pewien|zalogowany|wylogowany|urodzony)(?!\p{L})/iu,
      la: /\b(?:[ei]gressus|natus|certus|conexus) e(?:s|ris)\b/i,
    };
    const wrong = Object.entries(him).flatMap(([locale, rule]) =>
      APP_KEYS.filter((k) => {
        // "Ti diamo il benvenuto" is a greeting, not a word for the reader.
        const text = say(locale as Locale, k).replace(/il benvenuto/g, "");
        return rule.test(text);
      }).map((k) => `${locale} ${k}: ${say(locale as Locale, k)}`),
    );
    expect(wrong).toEqual([]);
  });

  it("a saint's card and search result: the name of the section where the word is his or hers", () => {
    const words: Record<Locale, string> = {
      en: "Saint",
      es: "Santos",
      fr: "Saints",
      it: "Santi",
      de: "Heilige",
      pt: "Santos",
      pl: "Święci",
      la: "Sancti",
      tl: "Mga Santo",
      vi: "Thánh",
      ko: "성인",
      zh: "圣人",
    };
    for (const locale of SUPPORTED_LOCALES) {
      const t = translatorFor(locale);
      expect(kindWords(t, { type: "saint", slug: "saint-teresa-of-avila" })).toBe(words[locale]);
      expect(typeWords(t, "Saint", "saint-teresa-of-avila")).toBe(words[locale]);
    }
    // Under a title that begins with the word the line is still left off, as before.
    expect(lineRepeatsTitle("Saint Agnes", kindWords(translatorFor("en"), { type: "saint" }))).toBe(
      true,
    );
    expect(
      lineRepeatsTitle("Saint Augustin", kindWords(translatorFor("fr"), { type: "saint" })),
    ).toBe(true);
    expect(lineRepeatsTitle("Santa Inés", kindWords(translatorFor("es"), { type: "saint" }))).toBe(
      false,
    );
  });

  it("a woman is a Doctor of the Church in her own word, wherever it stands", () => {
    const es = translatorFor("es");
    const de = translatorFor("de");
    const pt = translatorFor("pt");
    // By her saint's page and her Doctor's, on a card, in a search, in a line and in a link.
    expect(kindWords(es, { type: "doctor", slug: "doctor-teresa-of-avila" })).toBe(
      "Doctora de la Iglesia",
    );
    expect(typeWords(de, "Doctor of the Church", "doctor-hildegard-of-bingen")).toBe(
      "Kirchenlehrerin",
    );
    expect(
      lineWords(pt, "Doctor of the Church · Feast October 1", "saint-therese-of-lisieux"),
    ).toMatch(/^Doutora da Igreja · /);
    expect(
      plain(lineWords(es, "Doctor of the Church — Mystical Doctor", "doctor-teresa-of-avila")),
    ).toBe("Doctora de la Iglesia: Mystical Doctor");
    const link = (url: string) =>
      historyLinkWords(es, { label: "Catherine of Siena", url, asDoctor: true }).text;
    expect(link("/doctors/doctor-catherine-of-siena")).toBe(
      "Catherine of Siena, Doctora de la Iglesia",
    );
    expect(link("/doctors/doctor-thomas-aquinas")).toBe("Catherine of Siena, Doctor de la Iglesia");
    // A man in his; and where the page is not known, neither.
    expect(kindWords(es, { type: "doctor", slug: "doctor-thomas-aquinas" })).toBe(
      "Doctor de la Iglesia",
    );
    expect(phraseWords(es, "Doctor of the Church")).toBe("");
    expect(doctorWords(es)).toBe("");
    // A language with one word for both always has it.
    expect(kindWords(translatorFor("it"), { type: "doctor" })).toBe("Dottore della Chiesa");
    expect(
      sectionCardLines(
        "saints",
        { subtitle: "Doctor of the Church", slug: "saint-catherine-of-siena" },
        de,
      ),
    ).toEqual(["Kirchenlehrerin"]);
    // A fact of a page that does not say whose it is stays as the website sent it, as English.
    expect(factWords(es, { value: "Doctor of the Church", valueLang: "en" })).toEqual({
      text: "Doctor of the Church",
      lang: "en",
    });
  });
});

describe("another day is not called today", () => {
  const TODAY: Record<Locale, RegExp> = {
    en: /\btoday/i,
    es: /\bhoy\b/i,
    fr: /aujourd/i,
    it: /\boggi\b|odiern/i,
    de: /\bheut/i,
    pt: /\bhoje\b/i,
    pl: /dzisiaj|dziś|dzisiejsz/i,
    la: /hodie/i,
    tl: /ngayon/i,
    vi: /hôm nay/i,
    ko: /오늘/,
    zh: /今天|今日/,
  };

  it("no word of a day's page, whichever day it shows, says today", () => {
    const source = (file: string) =>
      fs.readFileSync(path.join(__dirname, "..", "src", file), "utf8");
    const keys = ["screens/DayView.tsx", "components/ReadingsView.tsx", "screens/dayWords.ts"]
      .flatMap((file) => [...source(file).matchAll(/"((?:site:)?[a-zA-Z]+(?:\.[\w-]+)+)"/g)])
      .map((m) => m[1] as MessageKey)
      .filter((key) => EVERY_KEY.includes(key));
    expect(keys).toEqual(
      expect.arrayContaining(["today.prayerOfTheDay", "readings.noText", "readings.sourceLink"]),
    );
    const wrong = SUPPORTED_LOCALES.flatMap((locale) =>
      [...new Set(keys)]
        .filter((key) => TODAY[locale].test(say(locale, key)))
        .map((key) => `${locale} ${key}: ${say(locale, key)}`),
    );
    expect(wrong).toEqual([]);
  });
});

describe("what an Android phone calls by another name", () => {
  const ios = Platform.OS;
  const on = (os: "ios" | "android") =>
    Object.defineProperty(Platform, "OS", { value: os, configurable: true });
  afterEach(() => on(ios as "ios"));

  it("the settings and the map have the names of the phone in the reader's hand", () => {
    const words = (locale: Locale) =>
      (["parish.openSettings", "parishes.mapsSearch", "parish.directionsHint"] as const).map(
        (key) => say(locale, key),
      );
    on("android");
    expect(words("fr")).toEqual([
      "Ouvrir les paramètres",
      "Rechercher dans Google Maps",
      "Ouvre Google Maps.",
    ]);
    expect(words("pt")).toEqual([
      "Abrir configurações",
      "Buscar no Google Maps",
      "Abre o Google Maps.",
    ]);
    expect(words("de")[1]).toBe("In Google Maps suchen");
    on("ios");
    expect(words("fr")).toEqual(["Ouvrir les réglages", "Rechercher dans Plans", "Ouvre Plans."]);
    expect(words("pt")).toEqual(["Abrir Ajustes", "Buscar no Mapas", "Abre o Mapas."]);
  });

  it("every one of them is another word of the app's, with the same places to fill", () => {
    const places = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();
    for (const [locale, words] of Object.entries(ANDROID_WORDS)) {
      for (const [key, text] of Object.entries(words)) {
        const own = APP_DICTIONARIES[locale as Locale][key as AppKey];
        expect([key, text]).not.toEqual([key, own]);
        expect(places(text)).toEqual(places(own));
        // Set in its language's punctuation like every other word.
        expect(typeset(locale as Locale, text)).toBe(
          (on("android"), translate(locale as Locale, key as AppKey)),
        );
      }
    }
  });

  it("a box's spoken name still begins with the words it draws (Voice Access)", () => {
    on("android");
    for (const locale of SUPPORTED_LOCALES) {
      const drawn = say(locale, "parishes.mapsSearch").toLocaleLowerCase(locale);
      const spoken = say(locale, "parishes.mapsSearchFor", { name: "Saint Joseph" });
      expect(spoken.toLocaleLowerCase(locale).startsWith(drawn)).toBe(true);
    }
  });

  it("where the iPhone's map or its settings have a name of their own, Android has its own word", () => {
    // Plans, Mapas, Mappe, Karten; Réglages, Ajustes (in Portuguese): none of them on Android.
    on("android");
    const wrong = SUPPORTED_LOCALES.flatMap((locale) =>
      APP_KEYS.filter((key) =>
        ({
          fr: /\bPlans\b|[Rr]églages/u,
          es: /\bMapas\b/u,
          it: /\bMappe\b/u,
          de: /\bKarten\b/u,
          pt: /\bMapas\b|\bAjustes\b/u,
        })[locale as string]?.test(say(locale, key)),
      ).map((key) => `${locale} ${key}: ${say(locale, key)}`),
    );
    expect(wrong).toEqual([]);
  });
});
