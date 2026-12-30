/**
 * What deleting an account erases, in words: the paragraph above the password field in
 * Settings (the apps show the same one) and the list on the public account-deletion page,
 * which is Google Play's required deletion URL. Both must name every kind of record a member
 * keeps, in the words the website and the apps use for it, in all twelve languages.
 */
import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { DICTIONARIES } from "@/lib/i18n/dictionaries";
import { SUPPORTED_LOCALES } from "@/lib/i18n/locales";

const SETTINGS = "account.delete.body";
const PUBLIC_PAGE = "account.deletion.what";

/**
 * The prayer streak as the apps' Prayers tab names it, and the saved readings as their
 * Saved screen does. `settings` is the form the first sentence's grammar asks for, where it
 * differs (Polish: "kasuje … serię modlitwy").
 */
const WORDS: Record<string, { streak: string; readings: string; settings?: string }> = {
  en: { streak: "prayer streak", readings: "saved readings" },
  es: { streak: "racha de oración", readings: "lecturas guardadas" },
  fr: { streak: "série de prières", readings: "lectures enregistrées" },
  it: { streak: "serie di preghiera", readings: "letture salvate" },
  de: { streak: "Gebetsserie", readings: "gespeicherten Lesungen" },
  pt: { streak: "sequência de oração", readings: "leituras salvas" },
  pl: { streak: "seria modlitwy", readings: "zapisane czytania", settings: "serię modlitwy" },
  la: { streak: "series orationum", readings: "lectiones servatae" },
  tl: { streak: "sunod-sunod na panalangin", readings: "naka-save na pagbasa" },
  vi: { streak: "chuỗi cầu nguyện", readings: "bài đọc đã lưu" },
  ko: { streak: "연속 기도", readings: "저장한 독서" },
  zh: { streak: "连续祈祷", readings: "已保存的读经" },
};

describe("the words that say what deleting an account erases", () => {
  it("say it in English", () => {
    expect(DICTIONARIES.en![SETTINGS]).toBe(
      "Deleting your account erases your journal, goals, milestones, prayer streak, saved content, saved readings, settings and support conversations at once, and logs you out everywhere. It cannot be undone.",
    );
    expect(DICTIONARIES.en![PUBLIC_PAGE]).toBe(
      "Your account with your name and email address, your journal entries, goals and milestones, prayer streak, saved content, saved readings, settings and profile photo, every device you are logged in on, and your Via Fidei support conversations.",
    );
  });

  it.each(SUPPORTED_LOCALES)("%s: both name the prayer streak and the saved readings", (locale) => {
    const { streak, readings, settings } = WORDS[locale]!;
    expect(DICTIONARIES[locale]![SETTINGS]).toContain(settings ?? streak);
    expect(DICTIONARIES[locale]![SETTINGS]).toContain(readings);
    expect(DICTIONARIES[locale]![PUBLIC_PAGE]).toContain(streak);
    expect(DICTIONARIES[locale]![PUBLIC_PAGE]).toContain(readings);
  });

  it.each(SUPPORTED_LOCALES)("%s: both call the milestones as their page is called", (locale) => {
    const name = DICTIONARIES[locale]!["profile.tab.milestones"]!.replace(/^Mga /, "");
    for (const text of [DICTIONARIES[locale]![SETTINGS]!, DICTIONARIES[locale]![PUBLIC_PAGE]!]) {
      expect(text.toLowerCase()).toContain(name.toLowerCase());
    }
  });

  // Saved readings were erased with the account for a whole release before either text said
  // so. A new kind of record that goes with the account fails here until it has its words.
  it("cover every record that goes with the account", () => {
    const named: Record<string, string> = {
      Profile: "settings and profile photo",
      CalendarPreference: "settings",
      JournalEntry: "journal",
      Goal: "goals",
      Milestone: "milestones",
      UserPrayerDay: "prayer streak",
      UserSavedContent: "saved content",
      UserSavedReading: "saved readings",
      Session: "every device you are logged in on",
      AppSession: "every device you are logged in on",
      KnownSignInDevice: "every device you are logged in on",
      // The log of the same sign-ins: when, by which door, on which device.
      MemberSignIn: "every device you are logged in on",
      // Links already sent by email: they stop working, and hold nothing of the member's.
      PasswordResetToken: "your account",
      EmailVerificationToken: "your account",
    };
    const schema = fs.readFileSync(path.resolve(__dirname, "../../prisma/schema.prisma"), "utf8");
    const withTheAccount = [...schema.matchAll(/^model (\w+) \{(.*?)^\}/gms)]
      .filter(([, , body]) => /^\s*\w+\s+User\s+@relation\([^)]*onDelete: Cascade/m.test(body!))
      .map(([, model]) => model!);
    expect(withTheAccount.sort()).toEqual(Object.keys(named).sort());
    const text = DICTIONARIES.en![PUBLIC_PAGE]!.toLowerCase();
    for (const [model, words] of Object.entries(named)) {
      expect(text, `${model} is named`).toContain(words);
    }
  });
});
