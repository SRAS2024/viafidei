/**
 * The marks and the words every text of the interface keeps to, in every language: what a
 * new sentence is held to before a reader meets it, whichever file it stands in. The
 * dictionaries, the members' emails, and what the pages still say in the code itself.
 *
 * - No long dash. A screen reader says it aloud or drops it, and a comma, a colon or a new
 *   sentence says the same.
 * - Each language's own quotation marks, apostrophe and spaces, and only its own.
 * - One word for logging in and one for logging out, one form of address, and one phrase for
 *   a link that opens a new tab.
 * - The name of a button inside a sentence stands in quotation marks, so that it is heard as
 *   a name.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

import ts from "typescript";
import { describe, expect, it } from "vitest";

import { translateEmail } from "@/lib/email/translations";
import { DICTIONARIES } from "@/lib/i18n/dictionaries";
import { SUPPORTED_LOCALES, type Locale } from "@/lib/i18n/locales";
import { colon, typeset } from "@/lib/i18n/typography";

type Text = readonly [where: string, text: string];

/** What the administrator alone reads is not held to the readers' words. */
const ADMIN = /^admin\./;

const dictionary = (locale: Locale): Text[] =>
  Object.entries(DICTIONARIES[locale]).filter(([key]) => !ADMIN.test(key));

const email = (locale: Locale): Text[] =>
  Object.entries(translateEmail(locale)).map(([key, text]) => [`email ${key}`, text]);

const textsOf = (locale: Locale): Text[] => [...dictionary(locale), ...email(locale)];

/** The texts, with where each stands, that a pattern finds something wrong in. */
const matching = (texts: readonly Text[], wrong: RegExp): string[] =>
  texts.filter(([, text]) => wrong.test(text)).map(([where, text]) => `${where}: ${text}`);

/** Any of these as a whole word. `\b` will not do: it takes "ê" for the end of a word. */
const words = (...patterns: string[]): RegExp =>
  new RegExp(`(?<!\\p{L})(?:${patterns.join("|")})(?!\\p{L})`, "iu");

/** Where the site writes what its readers see, besides the dictionaries. */
const READERS_CODE = [
  "src/app",
  "src/components",
  "src/lib/api-v1",
  "src/lib/calendar",
  "src/lib/content-shared",
  "src/lib/give",
  "src/lib/navigation",
  "src/lib/support",
];

/**
 * What `look` finds in those files, with the place of each: `where` picks the files to read.
 * A comment is no node of the tree, so only what the code says is looked at.
 */
function inReadersCode(
  where: (name: string, source: string) => boolean,
  look: (node: ts.Node) => string | null,
): string[] {
  const root = process.cwd();
  const files = READERS_CODE.flatMap((dir) =>
    readdirSync(join(root, dir), { recursive: true, encoding: "utf8" })
      .filter((name) => /\.tsx?$/.test(name))
      .map((name) => join(root, dir, name)),
  );
  expect(files.length).toBeGreaterThan(400);
  return files.flatMap((file) => {
    const name = relative(root, file);
    const source = readFileSync(file, "utf8");
    if (!where(name, source)) return [];
    const kind = file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
    const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, kind);
    const found: string[] = [];
    const visit = (node: ts.Node): void => {
      const text = look(node);
      if (text !== null) {
        const { line } = tree.getLineAndCharacterOfPosition(node.getStart(tree));
        found.push(`${name}:${line + 1}: ${text}`);
      }
      ts.forEachChild(node, visit);
    };
    visit(tree);
    return found;
  });
}

const LONG_DASH = /[‒-―]/u;
/** The dash of a range between two figures ("Acts 27" to "28"), or two years to fill in. */
const RANGE = /(?<=[\d}])–(?=[\d{])/gu;

describe("long dashes", () => {
  /** A range that runs to today, for the eye: a voice is given history.era.spokenToToday. */
  const TO_TODAY = "history.era.toToday";

  it.each(SUPPORTED_LOCALES)("stand in no sentence in %s", (locale) => {
    const texts = textsOf(locale)
      .filter(([where]) => where !== TO_TODAY)
      .map(([where, text]): Text => [where, text.replace(RANGE, "")]);
    expect(matching(texts, LONG_DASH)).toEqual([]);
  });

  /** Files of it in which a long dash is no part of a sentence that a reader is shown. */
  const NOT_A_SENTENCE: readonly RegExp[] = [
    // The administrator's pages, and the server's answers and letters to the administrator.
    /^src\/app\/admin\//,
    /^src\/app\/api\//,
    // A component no page uses, and the stand-in for a date that could not be read.
    /^src\/app\/saints\/_components\/ApparitionCard\.tsx$/,
    /^src\/app\/saints\/today\/TodayDateLabel\.tsx$/,
    // The years of a life, a pontificate or an era.
    /^src\/app\/(?:popes|doctors)\/\[slug\]\/facts\.ts$/,
    /^src\/app\/history\/historyView\.ts$/,
    /^src\/lib\/content-shared\/saints\.ts$/,
    // The marks to look for in a stored text, and a passage that runs over two chapters.
    /^src\/components\/ui\/(?:PrayerLinkedText|keep-whole)\.tsx$/,
    /^src\/lib\/content-shared\/structured-content\.ts$/,
    /^src\/lib\/content-shared\/bible\/(?:citation|dra)\.ts$/,
    // The lines kept with the entries: the installed apps find a Doctor's title by the dash,
    // and the pages show the line through shownLine (src/lib/content-shared/stored-line.ts).
    /^src\/lib\/content-shared\/content-subtitle\.ts$/,
    // A publisher's own name.
    /^src\/lib\/content-shared\/sources\/catalogue\.ts$/,
    // Addresses cited from Wikipedia; tests/content/church-history-events.test.ts has the texts.
    /^src\/lib\/content-shared\/church-history\/events-\d+\.ts$/,
  ];

  it("stand in no text written in the pages, their components and what the apps are answered", () => {
    const found = inReadersCode(
      (name, source) => LONG_DASH.test(source) && !NOT_A_SENTENCE.some((skip) => skip.test(name)),
      (node) => {
        const isText =
          ts.isStringLiteralLike(node) ||
          ts.isJsxText(node) ||
          ts.isTemplateHead(node) ||
          ts.isTemplateMiddleOrTemplateTail(node);
        return isText && LONG_DASH.test(node.text.replace(RANGE, "")) ? node.text.trim() : null;
      },
    );
    expect(found).toEqual([]);
  });

  it("stand in nothing a browser says of the site where it is added to a home screen", () => {
    const manifest = JSON.parse(
      readFileSync(join(process.cwd(), "public/site.webmanifest"), "utf8"),
    ) as Record<string, unknown>;
    const texts = Object.entries(manifest).filter((entry): entry is [string, string] => {
      return typeof entry[1] === "string";
    });
    expect(texts.map(([where]) => where)).toContain("description");
    expect(matching(texts, LONG_DASH)).toEqual([]);
  });
});

describe("each language's own marks", () => {
  /** A language's quotation marks, opening and closing. */
  const QUOTES: Readonly<Record<Locale, ReadonlyArray<readonly [string, string]>>> = {
    en: [["“", "”"]],
    es: [["«", "»"]],
    fr: [["«", "»"]],
    it: [["«", "»"]],
    la: [["«", "»"]],
    de: [["„", "“"]],
    pl: [["„", "”"]],
    pt: [["“", "”"]],
    tl: [["“", "”"]],
    vi: [["“", "”"]],
    zh: [["“", "”"]],
    // A button's name in the single ones, a title in the double ones.
    ko: [
      ["‘", "’"],
      ["“", "”"],
    ],
  };

  it.each(SUPPORTED_LOCALES)("are the only quotation marks in %s, and come in pairs", (locale) => {
    const own = QUOTES[locale];
    const strangers = [...'"“”„‟«»‹‚‘'].filter((mark) => !own.flat().includes(mark));
    const wrong = textsOf(locale).filter(([, text]) => {
      const count = (mark: string) => text.split(mark).length - 1;
      return (
        strangers.some((mark) => text.includes(mark)) ||
        own.some(([open, close]) => count(open) !== count(close))
      );
    });
    expect(wrong).toEqual([]);
  });

  it("are a curly apostrophe in every language but English, which keeps the straight one", () => {
    expect(matching(textsOf("en"), /’/u)).toEqual([]);
    for (const locale of SUPPORTED_LOCALES.filter((l) => l !== "en")) {
      expect(matching(textsOf(locale), /'/u), locale).toEqual([]);
    }
  });

  it("are, in French, a space no line breaks at before : ; ! ? and inside « »", () => {
    const texts = textsOf("fr");
    expect(matching(texts, /«(?! )|(?<! )»/u)).toEqual([]);
    // A mark at the end of a word, with another space before it or none at all. A time, a
    // verse and an address ("8:00", "1:15", "https://") go on after theirs.
    expect(matching(texts, /(?:^|[^ :;!?])[:;!?]+(?=[\s)»]|$)/u)).toEqual([]);
  });

  it("are, in Chinese, full-width between Chinese words", () => {
    expect(matching(textsOf("zh"), /\p{Script=Han}[,;:!?](?:\s|\p{Script=Han}|$)/u)).toEqual([]);
  });

  it("leave no French word before a name that would lose its vowel there", () => {
    // "Sources de Acte de contrition": the words cannot know how the name begins.
    expect(
      matching(textsOf("fr"), /(?<!\p{L})(?:de|que|le|la|je|ne|se) \{(?:title|name|feast)\}/iu),
    ).toEqual([]);
  });

  it("are the colon that the code sets between two words: colon(locale), not one typed there", () => {
    // Files in which the words on both sides are English in every language: what the timeline
    // says without a translator, the description a search engine reads, the mysteries, and the
    // console's names for its lists and tickets.
    const ENGLISH = [
      "src/app/history/historyView.ts",
      "src/app/liturgy/readings/page.tsx",
      "src/components/ui/RosaryMysteries.tsx",
      "src/lib/support/list-names.ts",
    ];
    const found = inReadersCode(
      (name) =>
        !ENGLISH.includes(name) && !/^src\/(?:app\/(?:admin|api)|components\/admin)\//.test(name),
      (node) =>
        ts.isTemplateSpan(node) && /^: /.test(node.literal.text) ? node.parent.getText() : null,
    );
    expect(found).toEqual([]);
  });

  it("are put in by typeset, and nothing else is changed", () => {
    expect(typeset("fr", "L'heure : « Page {n} » ; l'audio ! Vraiment ? 8:00, Mc 1:15.")).toBe(
      "L’heure : « Page {n} » ; l’audio ! Vraiment ? 8:00, Mc 1:15.",
    );
    expect(typeset("fr", "Voir [les conditions]: https://etviafidei.com/terms")).toBe(
      "Voir [les conditions] : https://etviafidei.com/terms",
    );
    expect(typeset("it", "un po' d'acqua")).toBe("un po’ d’acqua");
    expect(typeset("tl", "iba't ibang 'titulo'")).toBe("iba’t ibang 'titulo'");
    expect(typeset("ko", "'닫기' 버튼")).toBe("‘닫기’ 버튼");
    expect(typeset("zh", "保存,然后返回")).toBe("保存，然后返回");
    expect(typeset("de", "{n} km in 5 min")).toBe("{n} km in 5 min");
    expect(typeset("en", "Don't worry: {name} says “yes”")).toBe("Don't worry: {name} says “yes”");
    // Where a page sets the colon itself, it is the one the words have.
    for (const locale of SUPPORTED_LOCALES)
      expect(`${locale}: ${typeset(locale, "字: 字")}`).toBe(`${locale}: 字${colon(locale)}字`);
    // A text that is set already is left as it is.
    for (const locale of SUPPORTED_LOCALES) {
      for (const [where, text] of textsOf(locale)) {
        expect(typeset(locale, text), `${locale} ${where}`).toBe(text);
      }
    }
  });
});

describe("one word for one thing", () => {
  /** English words that no other language needs for logging in or out. */
  const ENGLISH = ["log-?in", "log-?out", "sign[ -]?(?:in|out|up)"];
  /** What a member selects to log in and to log out, and the words that are not used for it. */
  const LOG_IN_AND_OUT: Readonly<
    Record<Locale, { in: readonly string[]; out: string; never: RegExp }>
  > = {
    en: {
      in: ["Log in"],
      out: "Log out",
      never: words("sign(?:ed|ing|s)?[ -](?:in|out|on|off|up)", "log-in", "log-out"),
    },
    es: {
      in: ["Iniciar sesión"],
      out: "Cerrar sesión",
      never: words(...ENGLISH, "(?:des)?con[eé]ct(?:ate|arse|arte)", "desconectad[oa]s?"),
    },
    // The menu's word is the noun, the button's the verb, as French sites have them.
    fr: {
      in: ["Connexion", "Se connecter"],
      out: "Se déconnecter",
      never: words(...ENGLISH, "identifiez-vous", "s’identifier"),
    },
    it: { in: ["Accedi"], out: "Esci", never: words(...ENGLISH, "disconnettiti") },
    de: {
      in: ["Anmelden"],
      out: "Abmelden",
      never: words(...ENGLISH, "(?:ein|aus)(?:zu|ge)?logg\\p{L}*"),
    },
    pt: { in: ["Entrar"], out: "Sair", never: words(...ENGLISH, "(?:des)?conecte-se") },
    pl: { in: ["Zaloguj się"], out: "Wyloguj się", never: words(...ENGLISH) },
    la: { in: ["Ingredi"], out: "Exi", never: words(...ENGLISH, "egre[ds]\\p{L}*") },
    tl: {
      in: ["Mag-log in"],
      out: "Mag-log out",
      never: words(...ENGLISH, "(?:i|mag|nag|naka)-?sign", "maglog\\p{L}*"),
    },
    vi: { in: ["Đăng nhập"], out: "Đăng xuất", never: words(...ENGLISH, "thoát") },
    ko: { in: ["로그인"], out: "로그아웃", never: /로그 (?:인|아웃)|접속|사인 ?(?:인|아웃)/ },
    zh: { in: ["登录"], out: "退出登录", never: /登入|登出|注销/ },
  };

  it.each(SUPPORTED_LOCALES)("logging in and logging out, in %s", (locale) => {
    const said = LOG_IN_AND_OUT[locale];
    const dict = DICTIONARIES[locale] as Record<string, string>;
    for (const key of ["nav.login", "auth.signIn", "auth.submitLogin"]) {
      expect(said.in, key).toContain(dict[key]);
    }
    for (const key of ["nav.logout", "auth.signOut", "agreement.logOut"]) {
      expect(dict[key], key).toBe(said.out);
    }
    expect(matching(textsOf(locale), said.never)).toEqual([]);
  });

  /** Another word, or another spelling, for a thing the site names in one way everywhere. */
  const SECOND_WORDS: Partial<Record<Locale, RegExp>> = {
    de: words("Leitf[aä]den", "Via Fidei Apps?"),
    es: words("no se han? podido"),
    fr: words("courriels?"),
    la: words(
      "dux",
      "duc(?:es|um|ibus)",
      "tabell\\p{L}*",
      "conexion\\p{L}*",
      "noven(?:a|ae|as|arum|is)",
      "iterum tempta",
    ),
    pl: words("nagrani\\p{L}*", "prędkość", "spis\\p{L}* parafii"),
    pt: words("(?:a|à|da|na|pela) Via Fidei", "ao serviço"),
    tl: words(
      "pantas",
      "sunud-sunod",
      "tahanan",
      "talaan ng mga parokya",
      "pag-aninag",
      // Beside "penitensiya" and "leksiyonaryo", as the Agreement writes them.
      "intensyon",
      "opsyonal",
      "abstinensya",
      "bersyon",
    ),
    vi: words("Lòng Thương Xót", "dâng hiến", "lần hiện ra", "(?<!Tiến sĩ )Hội Thánh"),
    ko: /달력|순례지|성무일도|미사 독서집|이 날/,
    zh: /日历|时辰礼仪|重设|神修辅导/,
  };

  it.each(Object.keys(SECOND_WORDS) as Locale[])("each thing the site names, in %s", (locale) => {
    expect(matching(textsOf(locale), SECOND_WORDS[locale]!)).toEqual([]);
  });

  it("a link that opens a new tab, in every language", () => {
    for (const locale of SUPPORTED_LOCALES) {
      const dict = DICTIONARIES[locale] as Record<string, string>;
      const said = dict["common.opensInNewTab"]!;
      for (const key of [
        "profile.journal.logInNewTab",
        "profile.journal.pdfLabel",
        "give.agreement.link",
      ]) {
        expect(dict[key], `${locale} ${key}`).toContain(said);
      }
    }
  });

  /** The other way to address a reader, in the languages that have two. */
  const OTHER_ADDRESS: Partial<Record<Locale, RegExp>> = {
    es: words("ustede?s?", "su (?:cuenta|correo|contraseña|dirección)"),
    // "Ton de la semaine" is the tone a hymn is sung in.
    fr: words("tu", "toi", "ton(?! de la semaine)", "ta", "tes"),
    // Only with a capital: "sua" is also his and hers.
    it: /(?<!\p{L})(?:Lei|Suo|Sua|Voi|Vostr[aeio])(?!\p{L})/u,
    de: words("du", "dich", "dir", "dein(?:e[mnrs]?)?", "euch", "euer"),
    pt: words("tu", "teus?", "tuas?", "vós", "voss[ao]s?"),
    // "Pan" alone is also the Lord.
    pl: /(?<!\p{L})(?:Pani|Państw[ao])(?!\p{L})/u,
    tl: words("po", "ninyo", "inyong"),
    ko: /당신/,
    zh: /你/,
  };

  it.each(Object.keys(OTHER_ADDRESS) as Locale[])("the reader, in %s", (locale) => {
    expect(matching(textsOf(locale), OTHER_ADDRESS[locale]!)).toEqual([]);
  });
});

describe("the name of a button inside a sentence", () => {
  /** How many names a text has in quotation marks. */
  const quoted = (text: string) =>
    text.match(/“[^“”]*”|«[^«»]*»|„[^“”„]*[“”]|‘[^‘’]*’/gu)?.length ?? 0;

  it("stands in quotation marks in English", () => {
    // Without them: a path through a device's settings ("Open Settings › …") and a key.
    const name = /(?!(?:Enter|Escape|Shift|Tab)(?!\p{L})|\p{Lu}\p{L}+ ›)\p{Lu}/u.source;
    const unquoted = new RegExp(`(?<!\\p{L})(?:[Ss]elect|[Cc]hoose|[Pp]ress|[Tt]ap) ${name}`, "u");
    expect("Select Verify email").toMatch(unquoted);
    expect("press Enter, choose “Ask” and choose Safari › Settings").not.toMatch(unquoted);
    expect(matching(textsOf("en"), unquoted)).toEqual([]);
  });

  it("stands in them in every language where it does in English", () => {
    for (const locale of SUPPORTED_LOCALES.filter((l) => l !== "en")) {
      const texts = new Map(textsOf(locale));
      const fewer = textsOf("en").filter(
        ([where, text]) => texts.has(where) && quoted(texts.get(where)!) < quoted(text),
      );
      expect(fewer, locale).toEqual([]);
    }
  });

  it("stands in them where the name is put in for the sentence", () => {
    for (const locale of SUPPORTED_LOCALES) {
      const bare = /(?<![“«„‘] ?)\{(?:button|action)\}/u;
      expect(matching(textsOf(locale), bare), locale).toEqual([]);
    }
  });
});

describe("what a member reads", () => {
  it("names no part of the site's own machinery", () => {
    const machinery = words("admin worker", "diagnostics?", "prisma", "cron", "sauth");
    for (const locale of SUPPORTED_LOCALES) {
      expect(matching(textsOf(locale), machinery), locale).toEqual([]);
    }
  });
});
