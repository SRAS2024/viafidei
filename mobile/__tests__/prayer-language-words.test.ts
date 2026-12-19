/**
 * 1.5: what Pray along says of the prayer's language (src/audio/words.ts languageNoteWords), in
 * each of the app's twelve languages: its own words in every one, the languages named as the
 * chips name them, written small inside a sentence where the language writes them small, the
 * language's own joining (Korean's particle), and nothing left unfilled.
 */
import type { LanguageNoteKind } from "@/audio";
import { languageNoteWords, prayAlongWords, prayerLanguageName } from "@/audio/words";
import { translatorFor } from "@/i18n";
import { SUPPORTED_LOCALES, type Locale } from "@/i18n/locales";

const KINDS: LanguageNoteKind[] = ["wait", "now", "none", "offline", "noAnswer"];
const latinFor = (locale: Locale, kind: LanguageNoteKind) =>
  languageNoteWords(translatorFor(locale), { kind, language: "la", current: locale });

describe("the prayer's language, in words", () => {
  it("English", () => {
    const t = translatorFor("en");
    const note = (kind: LanguageNoteKind) =>
      languageNoteWords(t, { kind, language: "la", current: "en" });
    expect(note("wait")).toBe(
      "The Latin audio is being prepared. Until it is ready, the prayer goes on in English.",
    );
    expect(note("now")).toBe("The prayer now goes on in Latin.");
    expect(note("none")).toBe(
      "This prayer cannot be prayed aloud in Latin right now, so it goes on in English.",
    );
    expect(note("offline")).toBe(
      "You're offline, and this prayer's Latin audio is not downloaded, so it plays in English.",
    );
    // Online, no answer came in two minutes: never "offline" (1.5 review, PA-4).
    expect(note("noAnswer")).toBe(
      "No answer came back for this prayer's Latin audio, so it goes on in English.",
    );
    expect(languageNoteWords(t, { kind: "now", language: "el", current: "la" })).toBe(
      "The prayer now goes on in Greek.",
    );
  });

  it.each(SUPPORTED_LOCALES.filter((l) => l !== "en"))(
    "%s has its own words for each, and fills them all in",
    (locale) => {
      for (const kind of KINDS) {
        const words = latinFor(locale, kind);
        expect(words).not.toMatch(/[{}]/);
        expect(words).not.toBe(latinFor("en", kind));
        expect(words).not.toContain("prayAlong.");
      }
    },
  );

  it.each<[Locale, string, string]>([
    ["es", "Se está preparando el audio en latín.", "continúa en español."],
    ["fr", "L’audio en latin est en préparation.", "continue en français."],
    ["it", "L’audio in latino è in preparazione.", "continua in italiano."],
    ["de", "Das Audio auf Latein wird vorbereitet.", "geht das Gebet auf Deutsch weiter."],
    ["pt", "O áudio em latim está sendo preparado.", "continua em português."],
    ["pl", "Trwa przygotowywanie audio w języku: łacina.", "w języku: polski."],
    ["la", "Sonus lingua Latina paratur;", "lingua Latina pergit."],
    ["tl", "Inihahanda ang audio sa wikang Latin.", "sa wikang Filipino."],
    ["vi", "Đang chuẩn bị âm thanh bằng tiếng Latinh.", "tiếp tục bằng tiếng Việt."],
    ["ko", "라틴어 음성을 준비하는 중입니다.", "한국어로 계속 기도합니다."],
    ["zh", "正在准备拉丁语音频。", "将继续用中文祈祷。"],
  ])("%s names the languages as its own sentences do", (locale, begins, ends) => {
    const words = latinFor(locale, "wait");
    expect(words.startsWith(begins)).toBe(true);
    expect(words.endsWith(ends)).toBe(true);
  });

  it("Korean joins the right particle to each name", () => {
    const t = translatorFor("ko");
    // 라틴어 ends in a vowel: 로; 독일어 too; a name that ends in a consonant takes 으로.
    expect(languageNoteWords(t, { kind: "now", language: "la", current: "ko" })).toBe(
      "이제 라틴어로 계속 기도합니다.",
    );
    expect(languageNoteWords(t, { kind: "none", language: "el", current: "ko" })).toContain(
      "그리스어로 소리 내어",
    );
    expect(languageNoteWords(t, { kind: "noAnswer", language: "la", current: "ko" })).toBe(
      "이 기도의 라틴어 음성에 대한 응답을 받지 못해 한국어로 계속 기도합니다.",
    );
  });

  it("pressed while online with no answer in two minutes: no answer came, never offline (1.5 polish)", () => {
    const t = translatorFor("en");
    expect(prayAlongWords(t, { state: "error", error: "noAnswer" })).toBe(
      "No answer came back for this prayer's audio. Please try again in a little while.",
    );
    // Offline, the offline words as before.
    expect(prayAlongWords(t, { state: "error", error: "offline" })).toMatch(/^You're offline/);
    for (const locale of SUPPORTED_LOCALES) {
      const words = prayAlongWords(translatorFor(locale), { state: "error", error: "noAnswer" });
      expect(words).not.toMatch(/[{}]|prayAlong\./);
      if (locale !== "en") {
        expect(words).not.toBe(prayAlongWords(t, { state: "error", error: "noAnswer" }));
      }
    }
    expect(prayAlongWords(translatorFor("zh"), { state: "error", error: "noAnswer" })).toBe(
      "没有收到此祈祷音频的回应。请稍后再试。",
    );
  });

  it("a language's own name, as the chips name it, or as it names itself", () => {
    expect(prayerLanguageName(translatorFor("en"), "la")).toBe("Latin");
    expect(prayerLanguageName(translatorFor("es"), "el")).toBe("Griego");
    // The reader's own language, when no other is named.
    expect(prayerLanguageName(translatorFor("de"), null)).toBe("Deutsch");
    // Not among the chips: as the language names itself (the app's list of languages).
    expect(prayerLanguageName(translatorFor("tl"), null)).toBe("Filipino");
    expect(prayerLanguageName(translatorFor("ko"), "ko")).toBe("한국어");
    expect(prayerLanguageName(translatorFor("en"), "vi")).toBe("Tiếng Việt");
    // A code no one knows is said as it is, never as a key.
    expect(prayerLanguageName(translatorFor("en"), "xx")).toBe("xx");
  });
});
