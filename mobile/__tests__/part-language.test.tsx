/**
 * The language of each part of an item's page (1.5 review, sac-card-lang and site-1). The website
 * says a page is in the reader's language once anything on it is translated, its title alone
 * included: in nine languages "What the Church teaches" was English on a page said to be Korean,
 * French or Polish, and VoiceOver read the English with that language's voice. The 1.5 website
 * names the language of each part (`lang` on a section, `ledeLang` for the lede); the app reads
 * each part in it, and a part an older website does not name takes the page's, as before.
 */
import { act, render, screen } from "@testing-library/react-native";
import { View } from "react-native";

import type { BodySection } from "@/api/types";
import { ItemBody, SectionBody } from "@/components";
import { type Locale } from "@/i18n";
import { pageLang, partLang } from "@/i18n/content";
import { useSettings } from "@/store/settings";
import { ThemeProvider } from "@/theme";
import { listen } from "./support/app";
import { readIn } from "./support/reader";

const speak = async (locale: Locale) => act(async () => useSettings.setState({ locale }));
const draw = (node: React.ReactElement) =>
  render(
    <ThemeProvider>
      <View>{node}</View>
    </ThemeProvider>,
  );
/** Each stop, by what is said there, with its voice (none: the app's). */
const voices = () => new Map(readIn(screen.root).map(({ name, language }) => [name, language]));

/** A part of each kind the website sends, all in English. */
const PARTS = (lang?: string): BodySection[] => [
  {
    id: "theologicalOverview",
    ...(lang ? { lang } : null),
    content: { kind: "blocks", blocks: [{ kind: "text", text: "Baptism is the basis." }] },
  },
  { id: "effects", ...(lang ? { lang } : null), content: { kind: "list", items: ["Grace"] } },
  {
    id: "facts",
    ...(lang ? { lang } : null),
    content: { kind: "pairs", pairs: [{ label: "Minister", value: "A priest" }] },
  },
  {
    id: "steps",
    ...(lang ? { lang } : null),
    content: {
      kind: "steps",
      steps: [{ order: 1, title: "Prepare", body: [{ kind: "text", text: "Ask the parish." }] }],
    },
  },
];
/** Their stops in a Korean app: a pair and a step say the app's words with theirs. */
const ENGLISH = [
  "Baptism is the basis.",
  "Grace",
  "Minister: A priest",
  "1단계: Prepare",
  "Ask the parish.",
];

beforeEach(async () => {
  listen();
  await speak("ko");
});
afterEach(async () => {
  await speak("en");
  jest.restoreAllMocks();
});

describe("the language of a part of a page", () => {
  it("is the one the website names for it, none where that is the reader's, else the page's", () => {
    // Named (1.5): English in a page said to be Korean is English.
    expect(partLang("ko", "en", undefined)).toBe("en");
    expect(partLang("la", "la", "en")).toBeUndefined();
    expect(partLang("en", "la", undefined)).toBe("la");
    // The reader's own, whatever the page says, and however it is written.
    expect(partLang("ko", "ko", "en")).toBeUndefined();
    expect(partLang("pt", "pt-BR", "en")).toBeUndefined();
    // Not named (a website before 1.5): the page's, as pageLang has it.
    const page = { language: { shown: "en" } };
    expect(partLang("ko", undefined, pageLang("ko", page))).toBe("en");
    expect(partLang("ko", "", pageLang("ko", { language: { shown: "ko" } }))).toBeUndefined();
    expect(partLang("ko", null, undefined)).toBeUndefined();
  });

  it("each kind of part the website names English is read in English, inside a Korean page", async () => {
    await draw(
      <>
        {PARTS("en").map((s) => (
          <SectionBody key={s.id} section={s} />
        ))}
      </>,
    );
    const heard = voices();
    for (const words of ENGLISH) expect([words, heard.get(words)]).toEqual([words, "en-US"]);
  });

  it("a part the website names in the reader's language is read in theirs, though the page says English", async () => {
    await draw(
      <>
        {PARTS("ko").map((s) => (
          <SectionBody key={s.id} section={s} lang="en" />
        ))}
      </>,
    );
    const heard = voices();
    for (const words of ENGLISH)
      expect([words, heard.has(words), heard.get(words)]).toEqual([words, true, undefined]);
  });

  it("from a website before 1.5, every part takes the page's language, as before: English", async () => {
    await draw(<ItemBody body={{ lede: "The first sacrament.", sections: PARTS() }} lang="en" />);
    const heard = voices();
    for (const words of [...ENGLISH, "The first sacrament."]) {
      expect([words, heard.get(words)]).toEqual([words, "en-US"]);
    }
  });

  it("from a website before 1.5, every part takes the page's language, as before: the reader's", async () => {
    await draw(<ItemBody body={{ lede: "The first sacrament.", sections: PARTS() }} />);
    const heard = voices();
    for (const words of [...ENGLISH, "The first sacrament."]) {
      expect([words, heard.has(words), heard.get(words)]).toEqual([words, true, undefined]);
    }
  });

  it("the lede is read in the language the website names for it", async () => {
    await draw(<ItemBody body={{ lede: "The first sacrament.", ledeLang: "en" }} />);
    expect(voices().get("The first sacrament.")).toBe("en-US");
  });

  it("a lede the website names no language for (null) takes the page's", async () => {
    await draw(<ItemBody body={{ lede: "The first sacrament.", ledeLang: null }} lang="en" />);
    expect(voices().get("The first sacrament.")).toBe("en-US");
  });

  it("each novena day is read in its own: the first translated, the rest still English", async () => {
    const day = (n: number, title: string, lang?: string) => ({
      eyebrow: `Day ${n}`,
      title,
      body: [{ kind: "text", text: title }],
      ...(lang ? { lang } : null),
    });
    await draw(
      <SectionBody
        section={{
          id: "days",
          lang: "ko",
          content: {
            kind: "disclosures",
            items: [
              day(1, "성령께 드리는 기도", "ko"),
              day(2, "Prayer to the Holy Spirit", "en"),
              day(3, "하느님의 자비"),
            ],
          },
        }}
        lang="en"
      />,
    );
    const heard = [...voices()];
    const voiceOf = (words: string) => heard.find(([name]) => name.includes(words));
    expect(voiceOf("성령께 드리는 기도")).toEqual([expect.any(String), undefined]);
    expect(voiceOf("Prayer to the Holy Spirit")).toEqual([expect.any(String), "en-US"]);
    // Not named (before 1.5): its part's, here the reader's.
    expect(voiceOf("하느님의 자비")).toEqual([expect.any(String), undefined]);
  });
});
