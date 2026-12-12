/**
 * The voice the app is read in (src/a11y/language.ts). VoiceOver reads every app with the phone's
 * voice unless it is told the language of the words: the app tells it its own, once, and whatever
 * is in another language than the app's names its own.
 */
import { act, render, screen } from "@testing-library/react-native";
import fs from "node:fs";
import path from "node:path";
import { AccessibilityInfo, Platform, View } from "react-native";
import ts from "typescript";

import { announce } from "@/a11y";
import {
  appVoice,
  linkWords,
  mainLanguage,
  phoneLanguage,
  tellLanguage,
  voiceFor,
} from "@/a11y/language";
import type { ItemDetail } from "@/api/types";
import { Card, DetailHeader, Facts, GroupedRow, ListRow, PageHero, Text } from "@/components";
import { SUPPORTED_LOCALES, translatorFor, type Locale } from "@/i18n";
import { contentLang, pageLang } from "@/i18n/content";
import { signedInForTests } from "@/onboarding/gate";
import { HistoryRow } from "@/screens/SectionParts";
import { useFavorites } from "@/store/favorites";
import { useSettings } from "@/store/settings";
import { ThemeProvider } from "@/theme";
import { ScreenReader } from "../modules/screen-reader";

import { listen, onDevice, openAt, said, settle, spoken } from "./support/app";
import { readIn } from "./support/reader";
import { all, at, parse, read, sources } from "./support/source";

/** A saint's page as the website sends it to an app in Latin: in English, as it was written. */
const IN_ENGLISH = {
  id: "s1",
  type: "saint",
  slug: "agnes",
  title: "Saint Agnes of Rome",
  url: "https://etviafidei.com/saints/agnes",
  language: { requested: "la", shown: "en", machineTranslated: false, pending: 0 },
  body: {
    facts: [
      { label: "Patrocinium", value: "Girls, engaged couples, gardeners", valueLang: "en" },
      { label: "Festum", value: "January 21", valueLang: "en" },
    ],
    sections: [
      {
        id: "biography",
        heading: "A heading nobody has translated",
        headingLang: "en",
        content: { kind: "blocks", blocks: [{ kind: "text", text: "She was born in Rome." }] },
      },
      { id: "list", content: { kind: "list", items: ["A lamb", "A palm branch"] } },
      { id: "pairs", content: { kind: "pairs", pairs: [{ label: "Buried", value: "In Rome" }] } },
      {
        id: "steps",
        content: {
          kind: "steps",
          steps: [{ order: 1, title: "Begin", body: [{ kind: "text", text: "Kneel down." }] }],
        },
      },
      {
        id: "days",
        content: {
          kind: "disclosures",
          items: [{ eyebrow: "Day 1", title: "Her courage", body: [] }],
        },
      },
    ],
    prayers: [
      {
        slug: "hail-mary",
        title: "Hail Mary",
        titleTranslated: false,
        url: "",
        shown: "la",
        variants: [],
      },
    ],
  },
  related: [
    { id: "r1", type: "prayer", slug: "to-agnes", title: "A prayer to Saint Agnes", url: "" },
  ],
} satisfies ItemDetail<Record<string, unknown>>;

jest.mock("@/api/index", () => {
  const { ApiError: Failure } = jest.requireActual("@/api/errors");
  return {
    getApiClient: () => ({
      cached: async () => null,
      get: async (url: string) => {
        if (url !== "/items/saint/agnes") throw new Failure("not_found", 404);
        return { data: IN_ENGLISH, source: "network", stale: false };
      },
      store: async () => undefined,
      keep: () => undefined,
    }),
    getAccountApi: () => ({
      agreement: async () => null,
      agreementCheck: async () => ({ doc: null, state: "absent" }),
    }),
    getSession: () => ({ signedIn: async () => false }),
    setOnSignedOut: () => undefined,
    accountErrorKey: () => "site:auth.error.generic",
  };
});

jest.setTimeout(60_000);

const speak = async (locale: Locale) => act(async () => useSettings.setState({ locale }));
const phoneIn = (tag: string | null) =>
  jest.spyOn(ScreenReader!, "phoneLanguage").mockReturnValue(tag);
const draw = (node: React.ReactElement) =>
  render(
    <ThemeProvider>
      <View>{node}</View>
    </ThemeProvider>,
  );
/** What is drawn, stop by stop (a no-break space is a space to the ear), with its language. */
const stops = (): [string, string | undefined][] =>
  readIn(screen.root).map(({ name, language }) => [name.replace(/\u00a0/g, " "), language]);

beforeEach(async () => {
  listen();
  await speak("en");
  await act(async () => {
    useFavorites.setState({ items: [] });
    signedInForTests();
  });
});
afterEach(async () => {
  await speak("en");
  jest.restoreAllMocks();
});

describe("the voice of the app", () => {
  it("is the app's language wherever the phone's is another", () => {
    const voices = SUPPORTED_LOCALES.map((l) => [l, appVoice(l, "en-US")]);
    expect(Object.fromEntries(voices)).toEqual({
      en: null,
      es: "es-ES",
      fr: "fr-FR",
      it: "it-IT",
      de: "de-DE",
      pt: "pt-BR",
      pl: "pl-PL",
      // As the Church says it: iOS has no Latin voice. And none for Filipino: the phone's reads it.
      la: "it-IT",
      tl: null,
      vi: "vi-VN",
      ko: "ko-KR",
      zh: "zh-CN",
    });
    expect(appVoice("en", "es-MX")).toBe("en-US");
  });

  it("is the one the reader has chosen for VoiceOver where the phone speaks the language", () => {
    const phones: [Locale, string][] = [
      ["en", "en-GB"],
      ["pt", "pt-PT"],
      ["es", "es-419"],
      ["zh", "zh-Hant-TW"],
      ["tl", "fil-PH"],
      ["la", "it-CH"],
    ];
    for (const [app, phone] of phones) expect([app, appVoice(app, phone)]).toEqual([app, null]);
    // Nothing is told of a phone that does not say.
    for (const l of SUPPORTED_LOCALES) expect(appVoice(l, null)).toBeNull();
  });

  it("is told as the app opens and when its language changes, with the words for links", async () => {
    const language = jest.spyOn(ScreenReader!, "setLanguage");
    const words = jest.spyOn(ScreenReader!, "setWords");
    await speak("es");
    await openAt("/profile/settings");
    expect(language).toHaveBeenLastCalledWith("es-ES");
    expect(words).toHaveBeenLastCalledWith(linkWords(translatorFor("es")));
    await speak("en");
    expect(language).toHaveBeenLastCalledWith(null);
    expect(words).toHaveBeenLastCalledWith(linkWords(translatorFor("en")));
  });

  it("on a Spanish phone is told in English, and not in Spanish", async () => {
    phoneIn("es-MX");
    const language = jest.spyOn(ScreenReader!, "setLanguage");
    await speak("es");
    await openAt("/profile/settings");
    expect(language).toHaveBeenLastCalledWith(null);
    await speak("en");
    expect(language).toHaveBeenLastCalledWith("en-US");
  });

  it("says in it what is announced, and the phone's own where nothing was told", async () => {
    const inLanguage = jest.spyOn(ScreenReader!, "announce");
    tellLanguage(translatorFor("fr"));
    announce("Objectif commencé.");
    await settle();
    expect(inLanguage.mock.calls).toEqual([["Objectif commencé.", "fr-FR"]]);
    expect(said()).toEqual(["Objectif commencé."]);
    tellLanguage(translatorFor("en"));
    announce("Goal started.");
    await spoken();
    expect(inLanguage).toHaveBeenCalledTimes(1);
    expect(said()).toEqual(["Objectif commencé.", "Goal started."]);
  });

  it("is nothing an app can tell TalkBack", () =>
    onDevice({ os: "android", width: 411 }, async () => {
      const spies = (["phoneLanguage", "setLanguage", "setWords", "announce"] as const).map((f) =>
        jest.spyOn(ScreenReader!, f),
      );
      expect(Platform.OS).toBe("android");
      tellLanguage(translatorFor("fr"));
      announce("Objectif commencé.");
      await settle();
      expect(phoneLanguage()).toBeNull();
      for (const spy of spies) expect(spy).not.toHaveBeenCalled();
      expect(jest.mocked(AccessibilityInfo.announceForAccessibility)).toHaveBeenCalledWith(
        "Objectif commencé.",
      );
    }));
});

describe("what React Native says of the links in a text", () => {
  /** Its own English sentences, read from the source of the version the app is built with. */
  const english = [
    ...fs
      .readFileSync(
        path.join(
          __dirname,
          "../node_modules/react-native/React/Fabric/Mounting/ComponentViews/Text/RCTParagraphComponentAccessibilityProvider.mm",
        ),
        "utf8",
      )
      .matchAll(/RCTLocalizedString:@"([^"]*\blinks? [^"]*)"/gi),
  ]
    .map((m) => m[1]!)
    .filter((words) => !/button/i.test(words));

  it.each(SUPPORTED_LOCALES)("%s: each sentence, its numbers where C looks for them", (locale) => {
    const words = linkWords(translatorFor(locale));
    expect(Object.keys(words).sort()).toEqual(english.sort());
    for (const [key, text] of Object.entries(words)) {
      // "%1$ld" is the first number of the English sentence, "%2$ld" the second.
      const numbers = [...text.matchAll(/%(.*?ld|.?)/g)].map((m) => m[0]).sort();
      const asked = [...key.matchAll(/%ld/g)].map((_, i) => `%${i + 1}$ld`);
      expect([text, numbers]).toEqual([text, asked]);
      if (locale !== "en") expect(text).not.toBe(key.replaceAll(/%ld/g, () => "%1$ld"));
    }
  });
});

describe("words in another language", () => {
  it("name it, and the phone's own by its own tag", () => {
    expect(voiceFor("la", "en", "en-US")).toBe("it-IT");
    expect(voiceFor("ko", "en", "en-US")).toBe("ko-KR");
    expect(voiceFor("el", "en", "en-US")).toBe("el");
    expect(voiceFor("en", "es", "en-GB")).toBe("en-GB");
    expect(voiceFor("en", "es", "es-MX")).toBe("en-US");
    expect(voiceFor("ja", "en", "ja-JP")).toBe("ja-JP");
    expect(voiceFor("en", "es", null)).toBe("en-US");
  });

  it("name nothing where they are in the app's own", () => {
    for (const l of SUPPORTED_LOCALES) expect(voiceFor(l, l, "en-US")).toBeUndefined();
    expect(voiceFor("pt-BR", "pt", "en-US")).toBeUndefined();
    expect(voiceFor("fil", "tl", "en-US")).toBeUndefined();
    expect(voiceFor(null, "es", "en-US")).toBeUndefined();
  });

  it("share a stop with the app's: it is read in the language of most of them", () => {
    const line = { text: "Virgen y mártir. Fiesta: 21 de enero" };
    expect(mainLanguage([{ text: "Saint Agnes", lang: "en" }, line])).toBeUndefined();
    expect(
      mainLanguage([{ text: "Saint Agnes", lang: "en" }, { text: "Santa" }, { text: null }]),
    ).toBe("en");
    expect(mainLanguage([])).toBeUndefined();
  });

  it("are known by what the website says of them", () => {
    expect(contentLang("en", { translated: false })).toBeUndefined();
    expect(contentLang("es", { translated: false })).toBe("en");
    expect(contentLang("es", { translated: true })).toBeUndefined();
    // Kept on the phone without a word of it: translated, but in Latin.
    expect(contentLang("es", {})).toBeUndefined();
    expect(contentLang("la", {})).toBe("en");
    // A parish's name is nobody's translation; the Church's history is written in English only.
    expect(contentLang("la", { type: "parish" })).toBeUndefined();
    expect(contentLang("es", { type: "history-event", translated: true })).toBe("en");
    expect(pageLang("la", IN_ENGLISH)).toBe("en");
    expect(pageLang("en", IN_ENGLISH)).toBeUndefined();
    expect(pageLang("es", { language: { shown: "es" } })).toBeUndefined();
    expect(pageLang("es", null)).toBeUndefined();
  });

  it("a fact, a row, a card and a heading are each read in the language they are in", async () => {
    await speak("es");
    await draw(
      <>
        <Facts
          facts={[
            { label: "Patronazgo", value: "Girls and gardeners", valueLang: "en" },
            { label: "Fiesta", value: "January 21", valueLang: "en" },
          ]}
        />
        <ListRow title="Saint Agnes of Rome" lang="en" detail="Santa" />
        <ListRow title="Saint Agnes" lang="en" detail="Virgen y mártir" onPress={() => undefined} />
        <GroupedRow title="Saint Agnes of Rome" lang="en" value="1" />
        <GroupedRow title="Santos" value="6420" onPress={() => undefined} />
        <Card title="Agnes" subtitle="Santa" excerpt="A girl of twelve." lang="en" />
        <Card title="Agnes" subtitle="Virgen y mártir" lang="en" onPress={() => undefined} />
        <Card title="Hail Mary" lang="en" trailing={<Text>Rezar</Text>} />
        <Card title="Our Father" lang="en" onPress={() => undefined} trailing={<View />} />
        <PageHero title="The Saints" titleLang="en" />
        <DetailHeader
          title="Saint Agnes (Virgin)"
          titleLang="en"
          subtitle="Patron of girls"
          subtitleLang="en"
        />
        <DetailHeader title="Santa Inés" />
        <Text lang="la">Ave Maria</Text>
      </>,
    );
    expect(stops()).toEqual([
      ["Patronazgo: Girls and gardeners", "en-US"],
      ["Fiesta: 21 de enero", undefined],
      ["Saint Agnes of Rome, Santa", "en-US"],
      ["Saint Agnes, Virgen y mártir", undefined],
      ["Saint Agnes of Rome, 1", "en-US"],
      ["Santos, 6420", undefined],
      ["Agnes. Santa. A girl of twelve.", "en-US"],
      ["Agnes. Virgen y mártir", undefined],
      ["Hail Mary", "en-US"],
      ["Rezar", undefined],
      ["Our Father", "en-US"],
      ["The Saints", "en-US"],
      ["Saint Agnes (Virgin)", "en-US"],
      ["Patron of girls", "en-US"],
      ["Santa Inés", undefined],
      ["Ave Maria", "it-IT"],
    ]);
  });

  it("an event of the Church's history is English in every language", async () => {
    await speak("fr");
    await draw(
      <HistoryRow
        e={{
          slug: "nicaea",
          type: "history-event",
          title: "First Council of Nicaea",
          year: 325,
          dateLabel: "325",
          url: "",
          lang: "en",
        }}
      />,
    );
    const [[name, language]] = stops();
    expect(name).toMatch(/^325.*First Council of Nicaea$/);
    expect(language).toBe("en-US");
  });

  it("a page the website has not translated is read in English, and the app's words are not", async () => {
    await speak("la");
    await openAt("/saints/agnes");
    const heard = stops();
    for (const english of [
      "Saint Agnes of Rome",
      "Patrocinium: Girls, engaged couples, gardeners",
      "A heading nobody has translated",
      "She was born in Rome.",
      "A lamb",
      "A palm branch",
      "Buried: In Rome",
      "Gradus 1: Begin",
      "Kneel down.",
      "Dies 1: Her courage",
      "Hail Mary",
      "A prayer to Saint Agnes",
    ]) {
      expect(heard).toContainEqual([english, "en-US"]);
    }
    // What the app says itself is in the voice the whole app was given.
    expect(heard).toContainEqual(["Festum: 21 Ianuarii", undefined]);
    expect(heard).toContainEqual([translatorFor("la")("item.related"), undefined]);
    expect(new Set(heard.map(([, language]) => language))).toEqual(new Set(["en-US", undefined]));
  });
});

/** Elements that are one stop, as they are written. */
const STOPS = new Set(["Focusable", "Pressable"]);

describe("every file of the app", () => {
  const files = sources(/\.tsx?$/);
  type Opened = ts.JsxOpeningElement | ts.JsxSelfClosingElement;
  const isOpened = (n: ts.Node): n is Opened =>
    ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n);
  const prop = (n: Opened, name: string): string | undefined => {
    for (const p of n.attributes.properties) {
      if (ts.isJsxAttribute(p) && p.name.getText() === name) {
        return p.initializer?.getText() ?? "true";
      }
    }
    return undefined;
  };

  it("hands iOS a language only as the voice of it", () => {
    const given = files.flatMap((file) =>
      all(
        parse(file),
        (n): n is ts.JsxAttribute | ts.PropertyAssignment =>
          (ts.isJsxAttribute(n) || ts.isPropertyAssignment(n)) &&
          n.name.getText() === "accessibilityLanguage",
      ).map((n) => ({ where: at(n), value: n.initializer?.getText() ?? "" })),
    );
    expect(given.length).toBeGreaterThan(25);
    const voiced = /^\{?(?:voice|voiceFor)\(|^\{language\}$/;
    expect(given.filter((g) => !voiced.test(g.value))).toEqual([]);
  });

  it("gives a stop the language of the words in it: iOS asks nobody else", () => {
    const silent = files
      .filter((file) => file.endsWith(".tsx"))
      .flatMap((file) =>
        all(parse(file), isOpened)
          .filter((n) => prop(n, "lang") !== undefined && n.tagName.getText() !== "html")
          .flatMap((n) => {
            for (let up: ts.Node = n.parent; up; up = up.parent) {
              const open = ts.isJsxElement(up) ? up.openingElement : null;
              if (!open || open === n) continue;
              const alone = prop(open, "accessible");
              if (!STOPS.has(open.tagName.getText()) && (!alone || alone === "{false}")) continue;
              return prop(open, "accessibilityLanguage") ? [] : [`${at(n)} in ${at(open)}`];
            }
            return [];
          }),
      );
    expect(silent).toEqual([]);
  });

  it("leaves what the phone is told to one place", () => {
    const others = files.filter((f) => !f.endsWith("a11y/language.ts"));
    expect(others.filter((f) => /modules\/screen-reader/.test(read(f)))).toEqual([]);
    expect(others.filter((f) => /\b(?:tellLanguage|sayInLanguage)\b/.test(read(f))).sort()).toEqual(
      ["src/a11y/useLanguage.ts", "src/a11y/voice.ts"],
    );
  });
});

describe("the native side (modules/screen-reader, iOS only)", () => {
  const ROOT = path.join(__dirname, "..", "modules");
  const of = (file: string) => fs.readFileSync(path.join(ROOT, file), "utf8");

  it("has the functions the app calls, by the same names", () => {
    const swift = [
      ...of("screen-reader/ios/ScreenReaderModule.swift").matchAll(/Function\("(\w+)"/g),
    ];
    const called = [...of("screen-reader/index.ts").matchAll(/^ {2}(\w+)\(/gm)];
    expect(swift.map((m) => m[1]).sort()).toEqual(called.map((m) => m[1]).sort());
    expect(Object.keys(ScreenReader!).sort()).toEqual(called.map((m) => m[1]).sort());
    expect(of("screen-reader/ios/ScreenReaderModule.swift")).toContain('Name("ScreenReader")');
    expect(of("screen-reader/index.ts")).toContain('("ScreenReader")');
    expect(JSON.parse(of("screen-reader/expo-module.config.json"))).toEqual({
      platforms: ["apple"],
      apple: { modules: ["ScreenReaderModule"] },
    });
  });

  it("the wheel's own announcements take the app's language from there", () => {
    const wheel = of("month-year-wheel/ios/MonthYearWheel.swift");
    expect(wheel).toContain("UIApplication.shared.accessibilityLanguage");
    expect(wheel).toContain(".accessibilitySpeechLanguage");
    expect(of("screen-reader/ios/ScreenReader.swift")).toContain(
      "UIApplication.shared.accessibilityLanguage = tag",
    );
  });
});
