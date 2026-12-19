import { act, cleanup, fireEvent, render, screen } from "@testing-library/react-native";
import { Dimensions, Platform, StyleSheet } from "react-native";

import {
  breaksInsideWord,
  factorToFit,
  holdWords,
  laidOutBroken,
  roughWidth,
  widestWord,
} from "@/components/holds";
import { Text } from "@/components/Text";
import { SUPPORTED_LOCALES, translate, type Locale, type MessageKey } from "@/i18n";
import { APP_DICTIONARIES } from "@/i18n/app";
import { addDays } from "@/i18n/civil";
import { formatCivil } from "@/i18n/format";
import { VIETNAMESE_PAIRS } from "@/i18n/pairs.vi";
import siteEn from "@/i18n/site/en.json";
import { useSettings } from "@/store/settings";
import { type } from "@/theme/tokens";

/**
 * 1.4 (design section 5, items 5 and 6): where a line may end, language by language, and a
 * word that is never broken in a title, a fact or a control. The 1.3.1 store pictures showed
 * a Polish line ending on a one-letter word, "sexta- / feira", "marque- / a", "Thứ / Sáu" and
 * Korean words cut in two.
 */

/** A held space, a held hyphen and the joiner, as a reader of a failed test can see them. */
const seen = (text: string) =>
  text
    .replace(/\u00a0/gu, "_")
    .replace(/\u2011/gu, "=")
    .replace(/\ufeff/gu, "+");
const plain = (text: string) =>
  text
    .replace(/\u00a0/gu, " ")
    .replace(/\u2011/gu, "-")
    .replace(/\ufeff/gu, "");

const held = (locale: Locale, text: string, room = 100, os = "ios") =>
  seen(holdWords(locale, text, { room, os }).drawn);

describe("where a line may end (holds.ts)", () => {
  it("Polish: a one-letter word stays with the next one", () => {
    expect(held("pl", "Dla TalkBack i dużego tekstu")).toBe("Dla TalkBack i_dużego tekstu");
    expect(held("pl", "W domu i w Kościele")).toBe("W_domu i_w_Kościele");
    expect(held("pl", "Modlitwy (z Biblii), o pokój")).toBe("Modlitwy (z_Biblii), o_pokój");
    // Longer words, and a letter at the end, hold nothing.
    expect(held("pl", "Co do wiary, na co dzień")).toBe("Co do wiary, na co dzień");
    expect(held("pl", "Rok A")).toBe("Rok A");
  });

  it("Portuguese, German, Polish, French, Tagalog: a hyphen with a short part holds", () => {
    expect(held("pt", "sexta-feira, 11 de dezembro")).toBe("sexta=feira, 11 de dezembro");
    expect(held("pt", "Terça-feira")).toBe("Terça=feira");
    expect(held("pt", "marque-a como rezada")).toBe("marque=a como rezada");
    expect(held("de", "Via-Fidei-Vereinbarung lesen")).toBe("Via=Fidei-Vereinbarung lesen");
    expect(held("de", "Ihre E-Mail-Adresse")).toBe("Ihre E=Mail-Adresse");
    expect(held("pl", "na adres e-mail")).toBe("na adres e=mail");
    expect(held("fr", "celui-ci ou Notre-Dame")).toBe("celui=ci ou Notre-Dame");
    expect(held("tl", "I-save, naka-save")).toBe("I=save, naka-save");
    // English ends a line after any hyphen, as its books do.
    expect(held("en", "a 6-digit code, Step-by-step")).toBe("a 6-digit code, Step-by-step");
    // An address keeps its own letters (an e-mail address is held whole, see below).
    expect(held("pt", "rita@por-do-sol.com ou https://a-b.org/e-mail")).toBe(
      "rita+@+por+-+do+-+sol+.+com ou https://a-b.org/e-mail",
    );
  });

  it("Vietnamese: a word of two syllables stays whole, and a month's name", () => {
    expect(held("vi", "Thứ Sáu, ngày 11 tháng 12, 2026")).toBe("Thứ_Sáu, ngày 11 tháng_12, 2026");
    expect(held("vi", "Chọn Giáo xứ của tôi")).toBe("Chọn Giáo_xứ của tôi");
    // Pairs that share a syllable hold in a chain.
    expect(held("vi", "Tuần cửu nhật")).toBe("Tuần_cửu_nhật");
    expect(held("vi", "Kinh cầu nguyện")).toBe("Kinh_cầu_nguyện");
    // Not across a mark between them.
    expect(held("vi", "Kinh cầu, nguyện gẫm")).toBe("Kinh_cầu, nguyện gẫm");
  });

  it("Vietnamese: every weekday, as the phone names it, holds", () => {
    for (let d = 0; d < 7; d++) {
      const name = formatCivil(addDays("2026-12-06", d), "vi", { weekday: "long" });
      expect(name).toContain(" ");
      expect(held("vi", name)).toBe(name.replace(" ", "_"));
    }
  });

  it("Vietnamese: the list is lower-case pairs, each once", () => {
    expect(VIETNAMESE_PAIRS.size).toBeGreaterThan(250);
    for (const pair of VIETNAMESE_PAIRS) {
      expect(pair).toMatch(/^\p{Ll}+ \p{Ll}+$/u);
      expect(pair.normalize("NFC")).toBe(pair);
    }
  });

  it("Latin: a weekday of two words holds", () => {
    const friday = formatCivil("2026-12-11", "la", { weekday: "long" });
    expect(held("la", friday)).toBe("Feria_sexta");
    expect(held("la", "Fer. VI, 11 Dec.")).toBe("Fer._VI, 11 Dec.");
  });

  it("French: a high mark stays with its word in a text that has plain spaces", () => {
    // As the Agreement writes it; the app's own words come with their marks (typography.ts).
    expect(held("fr", "Durée : 1 an ; ensuite, rien ne reste. Pourquoi ?")).toBe(
      "Durée_: 1 an_; ensuite, rien ne reste. Pourquoi_?",
    );
    expect(held("fr", "Vous dites « J’accepte » et « Je suis catholique » ;")).toBe(
      "Vous dites «_J’accepte_» et «_Je suis catholique_»_;",
    );
    expect(held("fr", "À 8:00, sur https://a.org/b :c")).toBe("À 8:00, sur https://a.org/b_:c");
    // A mark is heard as it is written: only the space beside it is another one.
    expect(holdWords("fr", "Durée : 1 an", { room: 100, os: "ios" }).marked).toBe(false);
    // The other languages write no space there, and none is held.
    expect(held("en", "a : b")).toBe("a : b");
  });

  it("a closing arrow stays with the last word in every language", () => {
    for (const l of SUPPORTED_LOCALES) expect(held(l, "Abc →")).toBe("Abc_→");
    expect(held("en", "a → b")).toBe("a → b");
  });

  it("Korean on Android: the letters of a word are joined, nothing between words is", () => {
    expect(held("ko", "큰 글자를 위해", 100, "android")).toBe("큰 글+자+를 위+해");
    expect(held("ko", "TalkBack과 12월", 100, "android")).toBe("TalkBack+과 12+월");
    // A line may still end before a bracket, and after a hyphen between two long parts.
    expect(held("ko", "성모송(라틴어)", 100, "android")).toBe("성+모+송(라+틴+어)");
    expect(held("ko", "시로-말라바르", 100, "android")).toBe("시+로=말+라+바+르");
    expect(held("ko", "이탈리아-알바니아", 100, "android")).toBe("이+탈+리+아-알+바+니+아");
    // iOS has a setting of its own for it (Text.tsx).
    expect(held("ko", "큰 글자를 위해")).toBe("큰 글자를 위해");
    expect(holdWords("ko", "큰 글자", { room: 100, os: "android" }).marked).toBe(true);
  });

  it("a group that would fill the line is let go, from its first hold on", () => {
    expect(held("pl", "i w Kościele", 12 * 0.52)).toBe("i_w_Kościele");
    expect(held("pl", "i w Kościele", 10 * 0.52)).toBe("i w_Kościele");
    expect(held("pl", "i w Kościele", 9 * 0.52)).toBe("i w Kościele");
    expect(held("pt", "sexta-feira", 5)).toBe("sexta-feira");
    expect(held("pl", "i w Kościele", 0)).toBe("i w Kościele");
    const { widest } = holdWords("pl", "Pokój z wami i w domu", { room: 100, os: "ios" });
    expect(widest).toBeCloseTo(8 * 0.52);
    expect(holdWords("pl", "Pokój wam", { room: 100, os: "ios" }).widest).toBe(0);
  });

  it("inside another Text only the spaces hold (no screen reader can be given other words)", () => {
    const at = { room: 100, os: "android", nested: true };
    expect(holdWords("pl", "w e-mailu", at)).toMatchObject({ marked: false });
    expect(seen(holdWords("pl", "w e-mailu", at).drawn)).toBe("w_e-mailu");
    expect(holdWords("ko", "글자", at).drawn).toBe("글자");
  });

  it("no word of the app's loses or gains a letter, in any language, on either system", () => {
    const keys: MessageKey[] = [
      ...(Object.keys(APP_DICTIONARIES.en) as MessageKey[]),
      ...Object.keys(siteEn).map((k) => `site:${k}` as const),
    ];
    let marked = 0;
    for (const locale of SUPPORTED_LOCALES) {
      for (const key of keys) {
        const text = translate(locale, key);
        for (const os of ["ios", "android"]) {
          for (const room of [100, 12, 0]) {
            const out = holdWords(locale, text, { room, os });
            if (plain(out.drawn) !== plain(text)) throw new Error(`${locale} ${key}: ${out.drawn}`);
            if (out.marked) marked += 1;
          }
        }
        if (locale === "pl") {
          expect(holdWords("pl", text, { room: 100, os: "ios" }).drawn).not.toMatch(
            /(?:^|\s)[aiouwz] \S/iu,
          );
        }
      }
    }
    expect(marked).toBeGreaterThan(500);
  });
});

describe("an e-mail address", () => {
  const J = "\ufeff";
  const held = (text: string, room = 17, nested = false) =>
    holdWords("en", text, { room, os: "ios", nested });

  it("stays whole, and the screen reader is given it as written", () => {
    const { drawn, marked } = held("Write to support@averentium.com.");
    expect(drawn).toBe(`Write to support${J}@${J}averentium${J}.${J}com.`);
    expect(marked).toBe(true);
  });

  it("is left alone where it would fill the line, and inside another text", () => {
    expect(held("support@averentium.com", 8).drawn).toBe("support@averentium.com");
    expect(held("support@averentium.com", 17, true).drawn).toBe("support@averentium.com");
    expect(held("a @ b").drawn).toBe("a @ b");
  });
});

describe("what the engine's lines say (holds.ts)", () => {
  const lines = (...texts: string[]) => texts.map((text) => ({ text }));

  it("a broken word is one letter beside another; the marks of this file change nothing", () => {
    expect(breaksInsideWord(lines("글\ufeff자\ufeff", "\ufeff를"))).toBe(true);
    expect(breaksInsideWord(lines("글\ufeff자 ", "위\ufeff해"))).toBe(false);
    expect(breaksInsideWord(lines("w\u00a0", "Kościele"))).toBe(false);
    expect(breaksInsideWord(lines("성모송", "(라틴어)"))).toBe(false);
    expect(breaksInsideWord(lines("viafidei.", "com"))).toBe(false);
    expect(laidOutBroken("e-mail", lines("E\u2011MA", "IL"))).toBe(true);
    // Lines of another text, and a text cut at its last line.
    expect(laidOutBroken("Novena", lines("Rosa", "ry"))).toBe(false);
    expect(laidOutBroken("Erinnerungen und mehr", lines("Erinnerun", "gen und…"))).toBe(true);
  });

  it("how much smaller a text must be for its widest broken word", () => {
    const line = (text: string, width: number) => ({ text, width });
    expect(factorToFit([line("Mein ", 80), line("Tag", 60)])).toBe(1);
    // 360 + 120 of a word that has 360 to stand in.
    expect(factorToFit([line("Benachricht", 360), line("igung", 120)])).toBeCloseTo(0.75 * 0.97);
    // The last piece shares its line with another word of the same length.
    expect(factorToFit([line("Benachricht", 360), line("igung neu", 216)])).toBeCloseTo(
      (360 / (360 + 120)) * 0.97,
    );
    // Over three lines.
    expect(
      factorToFit([line("Benach", 300), line("richti", 300), line("gungen", 300)]),
    ).toBeCloseTo((1 / 3) * 0.97);
  });

  it("a stop the engine put on the next line is cut from its word (1.5: “Weihesakrament” / “: Diakon”)", () => {
    // The German Holy Orders caption at a text size a little over the usual one: the engine has
    // no room for "Weihesakrament:" and puts its colon at the start of the next line.
    expect(breaksInsideWord(lines("Weihesakrament", ": Diakon"))).toBe(true);
    expect(laidOutBroken("Weihesakrament: Diakon", lines("Weihesakrament", ": Diakon"))).toBe(true);
    expect(breaksInsideWord(lines("WEIHESAKRAMENT", ":"))).toBe(true);
    expect(breaksInsideWord(lines("Sakrament", ", Diakon"))).toBe(true);
    expect(breaksInsideWord(lines("(Diakon", ")"))).toBe(true);
    expect(breaksInsideWord(lines("„Weihesakrament", "“ und »Diakon"))).toBe(true);
    expect(breaksInsideWord(lines("„Weihesakrament“ und »Diakon", "«"))).toBe(true);
    // Where a line may end: after the stop, at a space, before an opening mark, after a no-break
    // space before a word (a hold let go is not a word broken), and between Chinese characters
    // (whose own rules keep a stop on its line). 1.5 polish: "Ordre\u202f" / ": Diacre" was here as
    // a line that may end; it is the French colon cut from its word (the next test).
    expect(breaksInsideWord(lines("Weihesakrament: ", "Diakon"))).toBe(false);
    expect(breaksInsideWord(lines("Weihesakrament:", " Diakon"))).toBe(false);
    expect(breaksInsideWord(lines("Ordre", " : Diacre"))).toBe(false);
    expect(breaksInsideWord(lines("성모송", "(라틴어)"))).toBe(false);
    expect(breaksInsideWord(lines("圣秩", "：执事"))).toBe(false);
    expect(breaksInsideWord(lines("…", ": Diakon"))).toBe(false);
    // So the text is drawn smaller by what the colon takes: the room "Weihesakrament" has, over
    // it and its colon (a share of the second line by its letters).
    const line = (text: string, width: number) => ({ text, width });
    expect(factorToFit([line("Weihesakrament", 126), line(": Diakon", 56)])).toBeCloseTo(
      (126 / (126 + 56 / 8)) * 0.97,
    );
  });

  it("a stop cut from its word inside the no-break space before it is cut too (1.5 polish: “Ordre\u202f” / “: Diacre”)", () => {
    // French writes a narrow no-break space before its colon (typography.ts). Where "Ordre :" has
    // no room, the engine cuts it inside that space, and the colon begins the next line.
    expect(breaksInsideWord(lines("Ordre\u202f", ": Diacre"))).toBe(true);
    expect(laidOutBroken("Ordre\u202f: Diacre", lines("Ordre\u202f", ": Diacre"))).toBe(true);
    // The cut on the other side of that space, a no-break space, several, the other marks.
    expect(breaksInsideWord(lines("Ordre", "\u202f: Diacre"))).toBe(true);
    expect(breaksInsideWord(lines("Ordre\u00a0", ": Diacre"))).toBe(true);
    expect(breaksInsideWord(lines("Ordre \u202f", ": Diacre"))).toBe(true);
    for (const mark of [":", ";", ",", ".", "!", "?", ")", "»", "”", "："]) {
      expect([mark, breaksInsideWord(lines("Amen\u202f", `${mark} Alléluia`))]).toEqual([
        mark,
        true,
      ]);
    }
    expect(breaksInsideWord(lines("«\u202fBénissez\u202f", "»"))).toBe(true);
    expect(breaksInsideWord(lines("Bonjour\u202f", "!"))).toBe(true);
    // A line may end at a plain space: the engine puts "?" on the next line there by its own rules
    // where "écrit ?" had room (a French text with plain spaces, or its holds let go: Text.tsx).
    expect(breaksInsideWord(lines("Abandonner ce que vous avez écrit ", "?"))).toBe(false);
    expect(breaksInsideWord(lines("Durée ", ": 1 an"))).toBe(false);
    expect(breaksInsideWord(lines("Ordre\u202f ", ": Diacre"))).toBe(false);
    expect(breaksInsideWord(lines("Er sagte ", "»Taufe« und mehr"))).toBe(false);
    // Nor is it a cut before a » or ” that opens the next word (a hold let go), a word or an
    // opening mark after a no-break space, a mark after an ellipsis or a Chinese character, or
    // nothing.
    expect(breaksInsideWord(lines("w\u00a0", "»Domu« Pana"))).toBe(false);
    expect(breaksInsideWord(lines("w", "\u00a0»Domu« Pana"))).toBe(false);
    expect(breaksInsideWord(lines("w\u00a0", "”Domu” Pana"))).toBe(false);
    expect(breaksInsideWord(lines("w\u00a0", "Kościele"))).toBe(false);
    expect(breaksInsideWord(lines("Paroisse\u00a0", "« Saint-Jean »"))).toBe(false);
    expect(breaksInsideWord(lines("Ordre\u202f", "(Diacre)"))).toBe(false);
    expect(breaksInsideWord(lines("…\u202f", ": Diakon"))).toBe(false);
    expect(breaksInsideWord(lines("圣秩\u00a0", "：执事"))).toBe(false);
    expect(breaksInsideWord(lines("Ordre\u202f", ""))).toBe(false);
    // Drawn smaller by what the colon takes, as for German.
    const line = (text: string, width: number) => ({ text, width });
    expect(factorToFit([line("Ordre\u202f", 84), line(": Diacre", 80)])).toBeCloseTo(
      (84 / (84 + 80 / 8)) * 0.97,
    );
    expect(factorToFit([line("Ordre", 84), line("\u202f: Diacre", 80)])).toBeLessThan(1);
  });

  it("a Korean or Chinese letter is a whole size wide, others about half", () => {
    expect(roughWidth("둘러보기")).toBe(4);
    expect(roughWidth("abcd")).toBeCloseTo(4 * 0.52);
    expect(widestWord("Via-Fidei-Vereinbarung lesen")).toBeCloseTo(12 * 0.52);
  });
});

describe("a Text's lines (Text.tsx)", () => {
  const os0 = Platform.OS;
  const window0 = Dimensions.get("window");
  const screen0 = Dimensions.get("screen");
  const setOS = (os: typeof Platform.OS) =>
    Object.defineProperty(Platform, "OS", { value: os, configurable: true });
  const textSize = (fontScale: number, width = 402) => {
    const window = { width, height: 874, scale: 3, fontScale };
    Dimensions.set({ window, screen: window });
  };
  const read = (locale: Locale) => useSettings.getState().setLocale(locale);
  const styleOf = (el: { props: { style?: unknown } }) =>
    StyleSheet.flatten(el.props.style as never) as { fontSize: number; lineHeight: number };
  const laidOut = (...lines: [string, number][]) => ({
    nativeEvent: { lines: lines.map(([text, width]) => ({ text, width })) },
  });
  const words = () => screen.getByTestId("t");

  beforeEach(() => textSize(1));
  afterEach(async () => {
    await cleanup();
    setOS(os0);
    read("en");
    Dimensions.set({ window: window0, screen: screen0 });
  });

  it("draws the reader's language as its books do, and a prayer exactly as it is written", async () => {
    read("pl");
    const { rerender } = await render(<Text testID="t">Pokój z wami</Text>);
    expect(seen(words().props.children)).toBe("Pokój z_wami");
    // A plain no-break space needs no other words for the screen reader.
    expect(words().props.accessibilityLabel).toBeUndefined();
    await rerender(
      <Text testID="t" variant="prayer">
        Pokój z wami
      </Text>,
    );
    expect(words().props.children).toBe("Pokój z wami");
    // Another language's text keeps its own rules.
    await rerender(
      <Text testID="t" lang="en">
        Z is a letter
      </Text>,
    );
    expect(words().props.children).toBe("Z is a letter");
  });

  it("a held hyphen is drawn only: the screen reader is given the words as written", async () => {
    read("pt");
    const { rerender } = await render(<Text testID="t">Sexta-feira</Text>);
    expect(seen(words().props.children)).toBe("Sexta=feira");
    expect(words().props.accessibilityLabel).toBe("Sexta-feira");
    await rerender(
      <Text testID="t" accessibilityLabel="Hoje, sexta-feira">
        Sexta-feira
      </Text>,
    );
    expect(words().props.accessibilityLabel).toBe("Hoje, sexta-feira");
  });

  it("Korean: the system's own setting on iOS, the joiners and the words as written on Android", async () => {
    read("ko");
    const { rerender } = await render(<Text testID="t">큰 글자를 위해</Text>);
    expect(words().props.lineBreakStrategyIOS).toBe("hangul-word");
    expect(words().props.children).toBe("큰 글자를 위해");
    expect(words().props.accessibilityLabel).toBeUndefined();
    // A title that balances its lines keeps that as well.
    await rerender(
      <Text testID="t" lineBreakStrategyIOS="push-out">
        큰 글자를 위해
      </Text>,
    );
    expect(words().props.lineBreakStrategyIOS).toBe("standard");
    setOS("android");
    await rerender(
      <Text testID="t" key="android">
        큰 글자를 위해
      </Text>,
    );
    expect(seen(words().props.children)).toBe("큰 글+자+를 위+해");
    expect(words().props.accessibilityLabel).toBe("큰 글자를 위해");
  });

  it("no other language changes the iOS setting a title asks for", async () => {
    await render(
      <Text testID="t" lineBreakStrategyIOS="push-out">
        Today
      </Text>,
    );
    expect(words().props.lineBreakStrategyIOS).toBe("push-out");
  });

  it("a held group that is wider than its box is let go (its own lines show it)", async () => {
    read("pl");
    textSize(2);
    await render(
      <Text testID="t" variant="factValue">
        Modlitwa w Kościele
      </Text>,
    );
    expect(seen(words().props.children)).toBe("Modlitwa w_Kościele");
    await fireEvent(
      words(),
      "textLayout",
      laidOut(["Modlitwa ", 150], ["w\u00a0Kościel", 160], ["e", 18]),
    );
    expect(words().props.children).toBe("Modlitwa w Kościele");
  });

  it("a title is drawn just small enough for its widest word, and takes its size back", async () => {
    read("de");
    textSize(3.571);
    await render(
      <Text testID="t" variant="pageTitle">
        Erinnerungen und Benachrichtigungen
      </Text>,
    );
    expect(styleOf(words()).fontSize).toBe(type.pageTitle.size);
    const broken = laidOut(
      ["Erinnerungen ", 340],
      ["und ", 110],
      ["Benachrichtig", 360],
      ["ungen", 140],
    );
    await fireEvent(words(), "textLayout", broken);
    const smaller = styleOf(words());
    expect(smaller.fontSize).toBeCloseTo(type.pageTitle.size * (360 / 500) * 0.97);
    expect(smaller.lineHeight).toBeLessThan(type.pageTitle.size * type.pageTitle.line);
    expect(words().props.maxFontSizeMultiplier).toBe(2);
    // Still broken (the parts were only weighed): a little smaller again.
    await fireEvent(
      words(),
      "textLayout",
      laidOut(["Erinnerungen und ", 350], ["Benachrichtigunge", 360], ["n", 20]),
    );
    expect(styleOf(words()).fontSize).toBeLessThan(smaller.fontSize);
    // Whole: it stays.
    const settled = styleOf(words()).fontSize;
    await fireEvent(
      words(),
      "textLayout",
      laidOut(["Erinnerungen und ", 350], ["Benachrichtigungen", 350]),
    );
    expect(styleOf(words()).fontSize).toBe(settled);
    // A wider window (the iPhone turned, an iPad's wider column) starts again from the reader's
    // size, and so does a smaller text size.
    await act(async () => textSize(3.571, 874));
    expect(styleOf(words()).fontSize).toBe(type.pageTitle.size);
    await act(async () => textSize(1.2));
    expect(styleOf(words()).fontSize).toBe(type.pageTitle.size);
  });

  it("a name whose colon went to the next line is drawn just small enough to keep it (1.5: the German Holy Orders caption)", async () => {
    // Between the usual text size and the next (1.12 on an iPhone, 1.15 on Android):
    // "Weihesakrament:" has no room in the caption, but "Weihesakrament" has.
    read("de");
    textSize(1.05);
    await render(
      <Text testID="t" variant="meta" style={{ textAlign: "center" }}>
        Weihesakrament: Diakon
      </Text>,
    );
    expect(styleOf(words()).fontSize).toBe(type.meta.size);
    await fireEvent(words(), "textLayout", laidOut(["Weihesakrament", 126], [": Diakon", 56]));
    const smaller = styleOf(words()).fontSize;
    expect(smaller).toBeCloseTo(type.meta.size * (126 / (126 + 56 / 8)) * 0.97);
    // The colon with its word: it stays so.
    await fireEvent(words(), "textLayout", laidOut(["Weihesakrament: ", 122], ["Diakon", 52]));
    expect(styleOf(words()).fontSize).toBe(smaller);
    // At the usual size it fits as it is: its lines are not even read.
    await act(async () => textSize(1));
    expect(styleOf(words()).fontSize).toBe(type.meta.size);
    expect(words().props.onTextLayout).toBeUndefined();
  });

  it("so is a French name whose colon was cut from it inside its narrow no-break space (1.5 polish)", async () => {
    read("fr");
    textSize(2);
    await render(
      <Text testID="t" variant="meta" style={{ textAlign: "center" }}>
        {"Ordre\u202f: Diacre"}
      </Text>,
    );
    expect(styleOf(words()).fontSize).toBe(type.meta.size);
    await fireEvent(words(), "textLayout", laidOut(["Ordre\u202f", 84], [": Diacre", 80]));
    const smaller = styleOf(words()).fontSize;
    expect(smaller).toBeCloseTo(type.meta.size * (84 / (84 + 80 / 8)) * 0.97);
    // The colon with its word: it stays so.
    await fireEvent(words(), "textLayout", laidOut(["Ordre\u202f: ", 82], ["Diacre", 70]));
    expect(styleOf(words()).fontSize).toBe(smaller);
  });

  it("reading text keeps the reader's size, whatever its words; so does a prayer", async () => {
    read("de");
    textSize(3.571);
    for (const variant of ["body", "note", "prayer"] as const) {
      const r = await render(
        <Text testID="t" variant={variant}>
          Barmherzigkeitsrosenkranz
        </Text>,
      );
      expect(words().props.onTextLayout).toBeUndefined();
      await r.unmount();
    }
  });

  it("never under four fifths of its usual size: such a word is the engine's to break", async () => {
    textSize(1);
    await render(
      <Text testID="t" variant="pageTitle">
        Donaudampfschifffahrtsgesellschaft
      </Text>,
    );
    await fireEvent(
      words(),
      "textLayout",
      laidOut(["Donaudampfschif", 340], ["ffahrtsgesellschaft", 340]),
    );
    expect(styleOf(words()).fontSize).toBe(type.pageTitle.size);
  });

  it("short words are drawn as ever: their lines are not even read", async () => {
    await render(
      <Text testID="t" variant="rowTitle">
        Prayers
      </Text>,
    );
    expect(words().props.onTextLayout).toBeUndefined();
  });

  it("a control that reads its own lines settles its own words", async () => {
    read("de");
    textSize(3.571);
    const own = jest.fn();
    await render(
      <Text testID="t" variant="button" onTextLayout={own}>
        Herunterladen
      </Text>,
    );
    await fireEvent(words(), "textLayout", laidOut(["Herunterla", 300], ["den", 90]));
    expect(own).toHaveBeenCalledTimes(1);
    expect(styleOf(words()).fontSize).toBe(type.button.size);
  });

  it("words around another Text hold their spaces, and the Text inside keeps its place", async () => {
    read("pl");
    await render(
      <Text testID="t">
        {"Czytaj w "}
        <Text testID="in">regulaminie i w e-mailu</Text>
        {" i tutaj"}
      </Text>,
    );
    expect(screen.getByText("Czytaj w regulaminie i w e-mailu i tutaj")).toBeTruthy();
    expect(seen(screen.getByTestId("in").props.children)).toBe("regulaminie i_w_e-mailu");
    expect(screen.getByTestId("in").props.accessibilityLabel).toBeUndefined();
  });
});
