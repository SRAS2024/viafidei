/**
 * 1.4 (lane polish): a Bible reference is written as the reader's own Bible writes it, and the
 * Rosary's mysteries are named as the reader's own Church names them. The website sends both in
 * English only. Every reference its calendars can give (fixtures/bible-references.json, made by
 * its own code) is read and said in all twelve languages.
 */
import given from "./fixtures/bible-references.json";
import { SUPPORTED_LOCALES, translatorFor, type Locale } from "@/i18n";
import { mysteryWords } from "@/i18n/content";
import { passageList, referenceWords, verseWords } from "@/i18n/scripture";
import { NARROW_NO_BREAK as NN, NO_BREAK as NB } from "@/i18n/typography";

const T = Object.fromEntries(SUPPORTED_LOCALES.map((l) => [l, translatorFor(l)])) as Record<
  Locale,
  ReturnType<typeof translatorFor>
>;
const OTHERS = SUPPORTED_LOCALES.filter((l) => l !== "en");
const said = (l: Locale, reference: string) => referenceWords(T[l], reference);

/** "1 Samuel", "Song of Songs": the books a reference names, as the website writes them. */
const BOOK = /(?!See )(?:[1-3] )?[A-Z][a-z]+(?: of Songs)?(?= (?:[A-F]:)?\d)/g;
const books = [...new Set(given.readings.flatMap((r) => r.match(BOOK) ?? []))];

describe("a reading's place in Scripture", () => {
  it("the website's own references cover nearly the whole Bible and every way of writing one", () => {
    expect(given.readings.length).toBeGreaterThan(300);
    expect(books.length).toBeGreaterThan(65);
    for (const sign of [" and ", "—", "; ", "See ", "C:"]) {
      expect(given.readings.some((r) => r.includes(sign))).toBe(true);
    }
  });

  it("every one is read in every language, and nothing of it is left in English", () => {
    const figures = (text: string) => text.match(/\d+/g)?.join();
    for (const locale of OTHERS) {
      // "1 Samuel 1:1" without its figures: the book as the language names it.
      const own = new Map(
        books.map((b) => [b, said(locale, `${b} 1:1`).text.replace(/ 1\D+1$/u, "")]),
      );
      for (const reference of given.readings) {
        const words = said(locale, reference);
        expect([locale, reference, words.lang]).toEqual([locale, reference, undefined]);
        const named = reference.match(BOOK) ?? [];
        const rest = named.reduce((text, b) => {
          expect([reference, text.includes(own.get(b)!)]).toEqual([reference, true]);
          return text.replace(own.get(b)!, "");
        }, words.text);
        // Its chapters and verses are all there, in their order.
        expect([reference, figures(rest)]).toEqual([
          reference,
          figures(reference.replace(BOOK, "")),
        ]);
        expect(words.text).not.toMatch(/^See |(?<!\p{L})and(?!\p{L})|[{}]|undefined/u);
      }
      // No two books are called the same.
      expect([locale, new Set(own.values()).size]).toEqual([locale, books.length]);
    }
  });

  it("each language writes it as its own lectionary does", () => {
    const cited = [
      "Isaiah 26:1-6",
      "Matthew 7:21, 24-27",
      "See John 6:63c and 68c",
      "Philippians 3:17—4:1",
    ];
    const all = (l: Locale) => cited.map((r) => said(l, r).text);
    expect(all("en")).toEqual(cited);
    expect(all("es")).toEqual([
      "Isaías 26,1-6",
      "Mateo 7,21.24-27",
      "Véase Juan 6,63c.68c",
      "Filipenses 3,17–4,1",
    ]);
    expect(all("fr")).toEqual([
      `Isaïe 26,${NB}1-6`,
      `Matthieu 7,${NB}21.24-27`,
      `Voir Jean 6,${NB}63c.68c`,
      `Philippiens 3,${NB}17${NB}–${NB}4,${NB}1`,
    ]);
    expect(all("it")).toEqual([
      "Isaia 26,1-6",
      "Matteo 7,21.24-27",
      "Vedi Giovanni 6,63c.68c",
      "Filippesi 3,17–4,1",
    ]);
    expect(all("de")).toEqual([
      "Jesaja 26,1-6",
      "Matthäus 7,21.24-27",
      "Siehe Johannes 6,63c.68c",
      "Philipper 3,17–4,1",
    ]);
    expect(all("pt")).toEqual([
      "Isaías 26,1-6",
      "Mateus 7,21.24-27",
      "Veja João 6,63c.68c",
      "Filipenses 3,17–4,1",
    ]);
    expect(all("pl")).toEqual([
      `Księga Izajasza 26,${NB}1-6`,
      `Ewangelia św. Mateusza 7,${NB}21.24-27`,
      `Zobacz: Ewangelia św. Jana 6,${NB}63c.68c`,
      `List do Filipian 3,${NB}17${NB}–${NB}4,${NB}1`,
    ]);
    expect(all("la")).toEqual([
      `Isaias 26,${NB}1-6`,
      `Matthaeus 7,${NB}21.24-27`,
      `Vide: Ioannes 6,${NB}63c.68c`,
      `Ad Philippenses 3,${NB}17${NB}–${NB}4,${NB}1`,
    ]);
    expect(all("tl")).toEqual([
      "Isaias 26:1-6",
      "Mateo 7:21, 24-27",
      "Tingnan ang Juan 6:63c at 68c",
      "Filipos 3:17—4:1",
    ]);
    expect(all("vi")).toEqual([
      "Isaia 26,1-6",
      "Mátthêu 7,21.24-27",
      "Xem Gioan 6,63c.68c",
      "Philípphê 3,17–4,1",
    ]);
    expect(all("ko")).toEqual([
      "이사야서 26,1-6",
      "마태오 복음서 7,21.24-27",
      "요한 복음서 6,63ㄷ.68ㄷ 참조",
      "필리피서 3,17—4,1",
    ]);
    expect(all("zh")).toEqual([
      "依撒意亚 26:1-6",
      "玛窦福音 7:21、24-27",
      "参阅若望福音 6:63c、68c",
      "斐理伯书 3:17—4:1",
    ]);
  });

  it("two passages, a book with a number, a letter for a chapter, a book of one chapter", () => {
    // The figure of "1 Samuel" never ends a line.
    expect(said("es", "1 Samuel 3:9; John 6:68c").text).toBe(`1${NB}Samuel 3,9; Juan 6,68c`);
    expect(said("fr", "1 Chronicles 15:3-4, 15-16; 16:1-2").text).toBe(
      `1${NB}Chroniques 15,${NB}3-4.15-16${NN}; 16,${NB}1-2`,
    );
    expect(said("zh", "1 Samuel 3:9; John 6:68c").text).toBe("撒慕尔纪上 3:9；若望福音 6:68c");
    expect(said("it", "Esther C:12, 14-16, 23-25").text).toBe("Ester C,12.14-16.23-25");
    expect(said("de", "2 John 4-9").text).toBe(`2${NB}Johannes 4-9`);
    expect(said("ko", "Psalm 98:1, 2-3ab, 3cd-4").text).toBe("시편 98,1.2-3ㄱㄴ.3ㄷㄹ-4");
    expect(said("pt", "Revelation 12:1; Judith 13:18–20").text).toBe(
      "Apocalipse 12,1; Judite 13,18–20",
    );
    expect(said("vi", "Psalm 23").text).toBe("Thánh vịnh 23");
  });

  it("what the app cannot read in full stays as it was sent, and is said in English", () => {
    for (const odd of [
      "Enoch 1:9",
      "Matthew 7:21 or Luke 6:46",
      "cf. Mt 4:23",
      "15:3-4",
      "Matthew chapter 7",
      "Psalm 147:1-4 (Vulgate numbering)",
      "",
    ]) {
      expect([odd, said("es", odd)]).toEqual([odd, { text: odd, lang: "en" }]);
      expect(said("en", odd)).toEqual({ text: odd });
    }
  });

  it("the Douay-Rheims' own names are the same books: its 2 Kings is 2 Samuel", () => {
    expect(given.douay.length).toBeGreaterThan(60);
    for (const locale of OTHERS) {
      for (const place of given.douay) {
        const words = referenceWords(T[locale], place, { douay: true });
        expect([locale, place, words.lang]).toEqual([locale, place, undefined]);
      }
    }
    const place = "2 Kings 18:9-10, 14, 24-25, 30—19:2";
    expect(referenceWords(T.es, place, { douay: true }).text).toBe(
      `2${NB}Samuel 18,9-10.14.24-25.30–19,2`,
    );
    expect(referenceWords(T.es, "2 Kings 5:1-15a").text).toBe(`2${NB}Reyes 5,1-15a`);
    expect(referenceWords(T.pl, "Osee 2:14-15, 19-20", { douay: true }).text).toBe(
      `Księga Ozeasza 2,${NB}14-15.19-20`,
    );
  });

  it("figures alone, and a list of passages", () => {
    expect(verseWords("en", "42:4-5")).toBe("42:4-5");
    expect(verseWords("de", "42:4-5")).toBe("42,4-5");
    expect(passageList("en", ["63:19", "64:1"])).toBe("63:19; 64:1");
    expect(passageList("it", ["63,19", "64,1"])).toBe("63,19; 64,1");
    expect(passageList("zh", ["63:19", "64:1"])).toBe("63:19；64:1");
  });
});

describe("the mysteries of the Rosary", () => {
  const SETS = ["joyful", "luminous", "sorrowful", "glorious"];
  const agony = {
    number: 1,
    name: "The Agony in the Garden",
    scripture: "Luke 22:39–46",
    fruit: "Sorrow for Sin",
  };

  it("in every language each has its own name, as that language's Church announces it", () => {
    for (const locale of OTHERS) {
      const names = SETS.flatMap((key) =>
        [1, 2, 3, 4, 5].map(
          (number) => mysteryWords(T[locale], { key }, { number, name: "In English" }).name,
        ),
      );
      expect(names.every((n) => n.lang === undefined && n.text !== "In English")).toBe(true);
      expect([locale, new Set(names.map((n) => n.text)).size]).toEqual([locale, 20]);
    }
    const name = (l: Locale) => mysteryWords(T[l], { key: "sorrowful" }, agony).name.text;
    expect(OTHERS.map(name)).toEqual([
      "La Oración de Jesús en el Huerto",
      "L’agonie de Jésus au Jardin des Oliviers",
      "Gesù nell’orto degli ulivi",
      "Jesus, der für uns Blut geschwitzt hat",
      "A Agonia de Jesus no Horto das Oliveiras",
      "Modlitwa Pana Jezusa w Ogrójcu",
      "Agonia in Horto",
      "Ang Pananalangin ni Hesus sa Halamanan ng Getsemani",
      "Đức Chúa Giêsu lo buồn đổ mồ hôi máu",
      "예수님께서 우리를 위하여 피땀 흘리심",
      "耶稣山园祈祷",
    ]);
  });

  it("its passage and its fruit are the reader's too: no English word inside the line", () => {
    const es = mysteryWords(T.es, { key: "sorrowful" }, agony);
    expect(es.scripture).toEqual({ text: "Lucas 22,39–46" });
    expect(es.fruit).toBe("Fruto: el dolor de los pecados");
    const fr = mysteryWords(T.fr, { key: "sorrowful" }, agony);
    expect(fr.fruit).toBe(`Fruit${NN}: le regret de nos péchés`);
    expect(mysteryWords(T.ko, { key: "sorrowful" }, agony).fruit).toBe("열매: 죄에 대한 통회");
  });

  it("English readers see the website's words; a page it has translated keeps its own", () => {
    expect(mysteryWords(T.en, { key: "sorrowful" }, agony)).toEqual({
      name: { text: "The Agony in the Garden" },
      scripture: { text: "Luke 22:39–46" },
      fruit: "Fruit: Sorrow for Sin",
    });
    const theirs = { number: 1, name: "Jesús ora en el huerto", scripture: "Lucas 22,39-46" };
    expect(mysteryWords(T.es, { key: "sorrowful" }, theirs, "es")).toEqual({
      name: { text: theirs.name },
      scripture: { text: theirs.scripture },
      fruit: null,
    });
    expect(mysteryWords(T.pt, { key: "sorrowful" }, theirs, "es").name).toEqual({
      text: theirs.name,
      lang: "es",
    });
  });

  it("a set, a mystery or a fruit the app does not know keeps the website's English", () => {
    const other = mysteryWords(T.de, { key: "other" }, { number: 1, name: "The First Sorrow" });
    expect(other).toEqual({
      name: { text: "The First Sorrow", lang: "en" },
      scripture: null,
      fruit: null,
    });
    expect(mysteryWords(T.de, { key: "joyful" }, { number: 6, name: "A Sixth" }).name).toEqual({
      text: "A Sixth",
      lang: "en",
    });
    expect(
      mysteryWords(T.de, { key: "joyful" }, { number: 1, name: "x", fruit: "Silence" }).fruit,
    ).toBe("Frucht: Silence");
  });
});
