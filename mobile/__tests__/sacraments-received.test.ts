/**
 * The sacraments a member received (1.5), behind the pages: which milestones count and in what
 * order (src/sacraments/received.ts), their names and drawings, the words said when one is added
 * (src/sacraments/useSacramentWrites.ts), the size of the line under the name in Profile, and the
 * owner's medallions themselves (assets/sacrament-icons), in every language where words are
 * concerned.
 */
import fs from "node:fs";
import path from "node:path";

import { factorToFit, laidOutBroken } from "@/components/holds";
import { MAX_SCALE, SMALLEST } from "@/components/Text";
import { SUPPORTED_LOCALES, translate, translatorFor, type Locale } from "@/i18n";
import { MILESTONE_PRESETS, milestoneName, type Milestone } from "@/milestones/model";
import type { MilestoneHere } from "@/milestones/unsent";
import { medallionSize } from "@/profile/SacramentLine";
import { MEDALLION, medallionSource, SACRAMENT_ICONS } from "@/sacraments/icons";
import {
  boxWords,
  DEGREES,
  degreeOf,
  iconOf,
  ICON_KEYS,
  isOrders,
  isReceived,
  ITEM_SLUG,
  nameKey,
  ORDERS_NAME,
  ordersPreset,
  presetOf,
  receivedName,
  receivedOne,
  receivedSacraments,
  SACRAMENT_ORDER,
  sacramentOf,
  type OneOnly,
} from "@/sacraments/received";
import { sacramentPath, teachingOf } from "@/sacraments/SacramentCard";
import { CAPTION_WIDTH } from "@/sacraments/SacramentTile";
import { addedWords } from "@/sacraments/useSacramentWrites";
import { matchSacrament, SACRAMENT_CARDS, type SacramentKey } from "@/screens/sections";
import { type as typeScale } from "@/theme/tokens";
import type { Why } from "@/waiting/model";
import { fontWidths, type Measure } from "./support/fontWidths";

let made = 0;
/** A milestone as the account has it (or, with `waits`, as it stands on this phone). */
const m = (
  slug: string,
  more: Partial<Milestone> & { waits?: { is: "new"; why: Why | null } } = {},
): MilestoneHere => {
  made += 1;
  const preset = [...MILESTONE_PRESETS.sacrament].find((p) => p.slug === slug);
  return {
    id: `m${made}`,
    tier: "sacrament",
    slug,
    title: preset?.title ?? (slug === "holy-orders" ? "Holy Orders" : slug),
    description: null,
    goalId: null,
    createdAt: `2026-12-0${(made % 9) + 1}T08:00:00.000Z`,
    ...more,
  } as MilestoneHere;
};
const keysOf = (ms: MilestoneHere[]) =>
  receivedSacraments(ms).map((r) => (r.degree ? `${r.key}:${r.degree}` : r.key));
const en = translatorFor("en");

describe("the sacraments a member received", () => {
  it("are the milestones of the sacrament kind, each once, in the Catechism's order", () => {
    const ms = [
      m("matrimony"),
      m("pilgrimage", { tier: "spiritual" }),
      m("baptism"),
      m("reconciliation"),
      m("anointing"),
      m("first-communion"),
      m("personal-1", { tier: "personal", title: "Baptism" }),
      m("confirmation"),
      m("holy-orders-deacon"),
    ];
    expect(keysOf(ms)).toEqual([
      "BAPTISM",
      "CONFIRMATION",
      "EUCHARIST",
      "RECONCILIATION",
      "ANOINTING",
      "HOLY_ORDERS:deacon",
      "MATRIMONY",
    ]);
    // A spiritual milestone with a sacrament's slug is none of them.
    expect(keysOf([m("baptism", { tier: "spiritual" })])).toEqual([]);
    expect(SACRAMENT_ORDER).toEqual([
      "BAPTISM",
      "CONFIRMATION",
      "EUCHARIST",
      "RECONCILIATION",
      "ANOINTING",
      "HOLY_ORDERS",
      "MATRIMONY",
    ]);
  });

  it("Holy Orders once, by the highest order recorded; 1.4's without one counts, and is lowest", () => {
    const generic = m("holy-orders");
    const priest = m("holy-orders-priest");
    expect(keysOf([generic])).toEqual(["HOLY_ORDERS"]);
    expect(receivedOne([generic], "HOLY_ORDERS")).toMatchObject({ degree: null });
    expect(keysOf([m("holy-orders-deacon"), priest, generic])).toEqual(["HOLY_ORDERS:priest"]);
    expect(receivedOne([generic, priest], "HOLY_ORDERS")!.milestone).toBe(priest);
    expect(keysOf([priest, m("holy-orders-bishop"), m("holy-orders-deacon")])).toEqual([
      "HOLY_ORDERS:bishop",
    ]);
    expect(degreeOf("holy-orders")).toBeNull();
    expect(degreeOf("holy-orders-bishop")).toBe("bishop");
    expect(degreeOf("holy-orders-pope")).toBeUndefined();
    expect(isOrders(m("holy-orders"))).toBe(true);
    expect(isOrders(m("holy-orders-deacon", { tier: "spiritual" }))).toBe(false);
    expect(sacramentOf(m("matrimony"))).toEqual({ key: "MATRIMONY", degree: null });
  });

  it("one on its way to the account counts; one the account refused does not, until it is sent again", () => {
    const waiting = (why: Why | null) => m("baptism", { waits: { is: "new", why } });
    // The internet (null), the Terms & Conditions, a busy or older server: it stands here, and
    // goes by itself.
    for (const why of [null, "agreement", "server", "rate_limited", "unavailable"] as const) {
      expect([why, isReceived(waiting(why))]).toEqual([why, true]);
    }
    // Refused as it is (a website from before 1.5 knows no order of Holy Orders): not received.
    for (const why of ["invalid", "changed", "missing", "completed"] as const) {
      expect([why, isReceived(waiting(why))]).toEqual([why, false]);
    }
    expect(keysOf([m("holy-orders-priest", { waits: { is: "new", why: "invalid" } })])).toEqual([]);
    // The order refused, the one before it still stands.
    expect(
      keysOf([
        m("holy-orders-bishop", { waits: { is: "new", why: "invalid" } }),
        m("holy-orders-deacon"),
      ]),
    ).toEqual(["HOLY_ORDERS:deacon"]);
  });

  it("each is recorded by the website's preset; the six by one, Holy Orders by its order", () => {
    const six: OneOnly[] = [
      "BAPTISM",
      "CONFIRMATION",
      "EUCHARIST",
      "RECONCILIATION",
      "ANOINTING",
      "MATRIMONY",
    ];
    expect(six.map((k) => presetOf(k).slug)).toEqual([
      "baptism",
      "confirmation",
      "first-communion",
      "reconciliation",
      "anointing",
      "matrimony",
    ]);
    expect(DEGREES.map((d) => [ordersPreset(d).slug, ordersPreset(d).title])).toEqual([
      ["holy-orders-deacon", "Holy Orders (Deacon)"],
      ["holy-orders-priest", "Holy Orders (Priest)"],
      ["holy-orders-bishop", "Holy Orders (Bishop)"],
    ]);
    // Each page is the website's, and the website's own matching finds it.
    for (const [key, slug] of Object.entries(ITEM_SLUG)) {
      expect([slug, matchSacrament(slug, "")]).toEqual([slug, key]);
      expect(sacramentPath({ key: key as SacramentKey })).toBe(`/items/sacrament/${slug}`);
    }
  });
});

describe("their names and drawings", () => {
  const received = (key: SacramentKey, degree: (typeof DEGREES)[number] | null = null) => ({
    key,
    degree,
  });

  it("are the Milestones page's names: First Confession, and Holy Orders with its order", () => {
    const names = [
      ...SACRAMENT_ORDER.filter((k) => k !== "HOLY_ORDERS").map((k) => received(k)),
      received("HOLY_ORDERS"),
      ...DEGREES.map((d) => received("HOLY_ORDERS", d)),
    ].map((r) => receivedName(r, en));
    expect(names).toEqual([
      "Baptism",
      "Confirmation",
      "First Holy Communion",
      "First Confession",
      "Anointing of the Sick",
      "Matrimony",
      "Holy Orders",
      "Holy Orders: Deacon",
      "Holy Orders: Priest",
      "Holy Orders: Bishop",
    ]);
    // The same words as the milestone itself shows, in every language.
    for (const locale of SUPPORTED_LOCALES) {
      const t = translatorFor(locale);
      for (const slug of [
        "reconciliation",
        "holy-orders-priest",
        "holy-orders",
        "first-communion",
      ]) {
        const one = m(slug);
        expect(receivedName(sacramentOf(one)!, t)).toBe(milestoneName(one, t));
      }
    }
  });

  it("each box draws the owner's words after its plus, in every language, never English but in English", () => {
    const six = SACRAMENT_ORDER.filter((k): k is OneOnly => k !== "HOLY_ORDERS");
    expect(six.map((k) => translate("en", boxWords(k)))).toEqual([
      "Baptism",
      "Confirmation",
      "First Holy Communion",
      "First Confession",
      "Received Anointing of the Sick",
      "Matrimony",
    ]);
    expect(translate("en", "sacrament.holyOrders")).toBe("Holy Orders");
    expect(translate("en", "sacraments.orders.change")).toBe("Change Ordination");
    const english = SUPPORTED_LOCALES.filter((l) => l !== "en").flatMap((l) =>
      [
        ...six.map(boxWords),
        "sacraments.orders.change" as const,
        "sacraments.orders.remove" as const,
        "sacraments.orders.lede" as const,
        ...DEGREES.map((d) => nameKey({ key: "HOLY_ORDERS", degree: d })),
      ]
        .filter((k) => translate(l, k) === translate("en", k))
        // French writes Confirmation as English does.
        .filter((k) => !(l === "fr" && k === "sacrament.confirmation"))
        .map((k) => `${l} ${k}`),
    );
    expect(english).toEqual([]);
    // "Received Anointing of the Sick" and "Change Ordination", as the website draws them.
    const site: Record<Locale, [string, string]> = {
      en: ["Received Anointing of the Sick", "Change Ordination"],
      es: ["Unción de los enfermos recibida", "Cambiar ordenación"],
      fr: ["Onction des malades reçue", "Modifier l’ordination"],
      it: ["Unzione degli infermi ricevuta", "Cambia ordinazione"],
      de: ["Krankensalbung empfangen", "Weihe ändern"],
      pt: ["Unção dos Enfermos recebida", "Alterar ordenação"],
      pl: ["Przyjęte namaszczenie chorych", "Zmień święcenia"],
      la: ["Unctio infirmorum recepta", "Ordinationem muta"],
      tl: ["Natanggap ang Pagpapahid ng Langis sa Maysakit", "Palitan ang Ordinasyon"],
      vi: ["Đã lãnh Xức Dầu Bệnh Nhân", "Đổi chức thánh"],
      ko: ["병자성사 받음", "서품 변경"],
      zh: ["已领受病人傅油", "更改圣秩"],
    };
    for (const locale of SUPPORTED_LOCALES) {
      expect([
        locale,
        translate(locale, "sacraments.box.anointing"),
        translate(locale, "sacraments.orders.change"),
      ]).toEqual([locale, ...site[locale]]);
    }
  });

  it("Holy Orders has one name in every language, the one each of its orders begins with", () => {
    // The box on its page, the sheet of the three orders, and 1.4's Holy Orders without its
    // order. Spanish and Polish once said "the priesthood" there, for a deacon to press.
    const own: Record<Locale, string> = {
      en: "Holy Orders",
      es: "Orden sagrado",
      fr: "Ordre",
      it: "Ordine sacro",
      de: "Weihesakrament",
      pt: "Ordem",
      pl: "Sakrament święceń",
      la: "Ordo",
      tl: "Banal na Orden",
      vi: "Truyền Chức Thánh",
      ko: "성품성사",
      zh: "圣秩",
    };
    for (const locale of SUPPORTED_LOCALES) {
      const t = translatorFor(locale);
      const name = t(ORDERS_NAME);
      expect([locale, name]).toEqual([locale, own[locale]]);
      expect([locale, receivedName(received("HOLY_ORDERS"), t)]).toEqual([locale, name]);
      for (const d of DEGREES) {
        const order = receivedName(received("HOLY_ORDERS", d), t);
        expect([locale, order.startsWith(name)]).toEqual([locale, true]);
        expect([locale, order.slice(name.length)]).toEqual([
          locale,
          expect.stringMatching(/^\s?[:：]\s?\S/u),
        ]);
      }
    }
    // The Sacraments page keeps its own title for it, as the owner asked: the same words but in
    // Spanish and Polish.
    const titled = SUPPORTED_LOCALES.filter(
      (l) => translate(l, SACRAMENT_CARDS.HOLY_ORDERS.title) !== own[l],
    ).map((l) => [l, translate(l, SACRAMENT_CARDS.HOLY_ORDERS.title)]);
    expect(titled).toEqual([
      ["es", "Orden sacerdotal"],
      ["pl", "Kapłaństwo"],
    ]);
  });

  it("each shows one of the owner's nine drawings; Holy Orders without its order, the deacon's", () => {
    expect(
      SACRAMENT_ORDER.filter((k) => k !== "HOLY_ORDERS").map((k) => iconOf(received(k))),
    ).toEqual(["baptism", "confirmation", "eucharist", "confession", "anointing", "matrimony"]);
    expect(iconOf(received("HOLY_ORDERS"))).toBe("deacon");
    expect(DEGREES.map((d) => iconOf(received("HOLY_ORDERS", d)))).toEqual([
      "deacon",
      "priest",
      "bishop",
    ]);
  });
});

describe("the captions under the medallions", () => {
  // Inter, as the caption draws it (the meta role), and as iOS Bold Text draws it (Text.tsx).
  const FONTS = path.join(__dirname, "..", "assets", "fonts");
  const faces = [
    ["Inter-Regular", fontWidths(path.join(FONTS, "Inter-Regular.ttf"))],
    ["Inter-Medium", fontWidths(path.join(FONTS, "Inter-Medium.ttf"))],
  ] as const;
  /** Inter has no Korean or Chinese letters: the phone draws them in its own, a size wide. */
  const IN_INTER = SUPPORTED_LOCALES.filter((l) => l !== "ko" && l !== "zh");
  /**
   * What a line may not end inside: a word, with the stops that cling to it (no line begins with
   * a colon: "Ordre : Diacre" holds "Ordre :").
   */
  const unbroken = (name: string): string[] =>
    name
      .split(/[^\S\u00a0\u202f]+/u)
      .reduce<string[]>(
        (units, word) =>
          /^[:;!?»)\]]/u.test(word) && units.length
            ? [...units.slice(0, -1), `${units.at(-1)} ${word}`]
            : [...units, word],
        [],
      );
  const NAMES = [
    ...SACRAMENT_ORDER.map((key) => ({ key, degree: null })),
    ...DEGREES.map((degree) => ({ key: "HOLY_ORDERS" as const, degree })),
  ];

  it("hold every word of every name whole at the usual text size, Bold Text too: no line begins with a colon", () => {
    expect(unbroken("Ordre : Diacre")).toEqual(["Ordre :", "Diacre"]);
    const size = typeScale.meta.size;
    const tooWide: string[] = [];
    for (const locale of IN_INTER) {
      const t = translatorFor(locale);
      for (const name of NAMES.map((r) => receivedName(r, t))) {
        for (const unit of unbroken(name)) {
          for (const [face, width] of faces) {
            const drawn = width(unit, size);
            expect([unit, face, Number.isNaN(drawn)]).toEqual([unit, face, false]);
            if (drawn > CAPTION_WIDTH)
              tooWide.push(`${locale} ${face} “${unit}” ${drawn.toFixed(1)}`);
          }
        }
      }
    }
    expect(tooWide).toEqual([]);
    // Korean and Chinese letters are as wide as the type is high.
    for (const locale of ["ko", "zh"] as const) {
      const t = translatorFor(locale);
      for (const name of NAMES.map((r) => receivedName(r, t))) {
        for (const unit of unbroken(name)) {
          expect([unit, [...unit].length * size <= CAPTION_WIDTH]).toEqual([unit, true]);
        }
      }
    }
  });

  it("the German orders are what the caption had no room for: “Weihesakrament:” is wider than the medallion and its old margin", () => {
    const [, regular] = faces[0];
    const [, medium] = faces[1];
    expect(regular("Weihesakrament:", typeScale.meta.size)).toBeGreaterThan(120);
    expect(medium("Weihesakrament", typeScale.meta.size)).toBeGreaterThan(120);
    expect(CAPTION_WIDTH).toBeGreaterThanOrEqual(medium("Weihesakrament:", typeScale.meta.size));
  });

  it("at every larger text size a colon the engine put on the next line goes back to its word: the caption is drawn a little smaller (Text)", () => {
    // Each letter's width, once (the font files are read letter by letter).
    const quick = (measure: Measure): Measure => {
      const widths = new Map<string, number>();
      return (text, size) => {
        let units = 0;
        for (const letter of text) {
          if (!widths.has(letter)) widths.set(letter, measure(letter, 1));
          units += widths.get(letter)!;
        }
        return units * size;
      };
    };
    /**
     * The engine's lines, as near as the font's widths tell: a line ends at a space (not a
     * no-break one), and a word with no room even on a line of its own is cut where the line is
     * full; the space a line ends at is reported with it, and not measured.
     */
    const layOut = (text: string, size: number, width: Measure) => {
      const lines: { text: string; width: number }[] = [];
      const put = (line: string) => lines.push({ text: line, width: width(line.trimEnd(), size) });
      let line = "";
      for (const word of text.split(/(?<=[^\S\u00a0\u202f])/u)) {
        if (width((line + word).trimEnd(), size) <= CAPTION_WIDTH) {
          line += word;
          continue;
        }
        if (line) put(line);
        line = word;
        while (width(line.trimEnd(), size) > CAPTION_WIDTH) {
          const letters = [...line];
          let fits = letters.length - 1;
          while (fits > 1 && width(letters.slice(0, fits).join(""), size) > CAPTION_WIDTH) fits--;
          put(letters.slice(0, fits).join(""));
          line = letters.slice(fits).join("");
        }
      }
      if (line) put(line);
      return lines;
    };
    const size = typeScale.meta.size;
    const largest = MAX_SCALE.meta!;
    /**
     * As the caption's Text does with the lines it reads: drawn smaller while they cut a word,
     * never under SMALLEST.
     */
    const settled = (name: string, grown: number, width: Measure) => {
      let factor = 1;
      let lines = layOut(name, size * grown, width);
      for (let tries = 0; tries < 10 && laidOutBroken(name, lines); tries++) {
        const next = factor * factorToFit(lines);
        if (next * Math.max(grown, 1) < SMALLEST) break;
        factor = next;
        lines = layOut(name, size * factor * grown, width);
      }
      return lines;
    };
    const words = (text: string) => text.split(/[^\S\u00a0\u202f]+/u).filter(Boolean);
    const cut: string[] = [];
    let germanColon = 0;
    for (const [face, measure] of faces) {
      const width = quick(measure);
      for (const locale of IN_INTER) {
        const t = translatorFor(locale);
        for (const name of NAMES.map((r) => receivedName(r, t))) {
          for (let step = 100; step <= Math.round(largest * 100); step++) {
            const grown = step / 100;
            // Before the Text sees it, the German orders' colon is on the next line here.
            if (locale === "de" && /^:/u.test(layOut(name, size * grown, width)[1]?.text ?? "")) {
              germanColon++;
            }
            const lines = settled(name, grown, width);
            // Every line ends at a space, so its words are the name's, whole and in order.
            if (words(lines.map((l) => l.text).join(" ")).join(" ") !== words(name).join(" ")) {
              cut.push(`${locale} ${face} ${grown}: ${lines.map((l) => l.text).join(" / ")}`);
            }
          }
        }
      }
    }
    expect(germanColon).toBeGreaterThan(0);
    expect(cut).toEqual([]);
  });
});

describe("what is said", () => {
  const baptism = presetOf("BAPTISM");
  const priest = ordersPreset("priest");

  it("once one is added, and once the order of Holy Orders changes; one kept here says so too", () => {
    expect(addedWords(en, baptism, {})).toBe("Added to your sacraments: Baptism.");
    expect(addedWords(en, priest, {})).toBe("Added to your sacraments: Holy Orders: Priest.");
    expect(addedWords(en, priest, {}, true)).toBe("Ordination changed: Priest.");
    expect(addedWords(en, baptism, { waits: { is: "new", why: null } }, false, true)).toBe(
      `Added to your sacraments: Baptism. ${translate("en", "waits.saved")}`,
    );
    // Round 4, round 2: the phone online, it goes once Via Fidei answers again.
    expect(addedWords(en, baptism, { waits: { is: "new", why: null } }, false, false)).toBe(
      `Added to your sacraments: Baptism. ${translate("en", "noAnswer.waits.saved")}`,
    );
    expect(translate("en", "sacraments.said.removed", { title: "Baptism" })).toBe(
      "Removed from your sacraments: Baptism.",
    );
    expect(translate("en", "sacraments.removeQuestion", { title: "Baptism" })).toBe(
      "Remove “Baptism” from your sacraments?",
    );
  });

  it("in every language, with the name and the order in their place", () => {
    for (const locale of SUPPORTED_LOCALES) {
      const t = translatorFor(locale);
      const added = addedWords(t, baptism, {});
      expect(added).toContain(translate(locale, "sacrament.baptism"));
      expect(added).not.toMatch(/[{}]/);
      const changed = addedWords(t, priest, {}, true);
      expect(changed).toContain(translate(locale, "site:label.role.priest"));
      expect(changed).not.toMatch(/[{}]/);
      for (const key of [
        "sacraments.said.removed",
        "sacraments.removeQuestion",
        "profile.sacraments.spoken",
      ] as const) {
        const said = translate(locale, key, { title: "Xyz", list: "Xyz" });
        expect([locale, key, said.includes("Xyz")]).toEqual([locale, key, true]);
      }
    }
  });
});

describe("the owner's medallions", () => {
  const DIR = path.join(__dirname, "..", "assets", "sacrament-icons");
  /** A PNG's width and height, from its header. */
  const sizeOf = (file: string) => {
    const bytes = fs.readFileSync(path.join(DIR, file));
    expect(bytes.subarray(1, 4).toString("latin1")).toBe("PNG");
    return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
  };

  it("all nine, 96 pt and 24 pt, at 1x, 2x and 3x, small enough to ship", () => {
    let total = 0;
    for (const icon of ICON_KEYS) {
      for (const [suffix, points] of [
        ["", MEDALLION.large],
        ["-small", MEDALLION.small],
      ] as const) {
        for (const density of [1, 2, 3]) {
          const file = `${icon}${suffix}${density === 1 ? "" : `@${density}x`}.png`;
          expect([file, ...sizeOf(file)]).toEqual([file, points * density, points * density]);
          total += fs.statSync(path.join(DIR, file)).size;
        }
      }
    }
    // The seven paintings they replace were 2.6 MB.
    expect(total).toBeLessThan(450_000);
    expect(Object.keys(SACRAMENT_ICONS)).toEqual([...ICON_KEYS]);
    for (const icon of ICON_KEYS) {
      expect(SACRAMENT_ICONS[icon].large).toBeTruthy();
      expect(SACRAMENT_ICONS[icon].small).toBeTruthy();
    }
    // The paintings are gone from the app.
    expect(fs.existsSync(path.join(__dirname, "..", "assets", "sacraments"))).toBe(false);
  });

  it("the line in Profile is the flame's size, and grows with the text up to twice", () => {
    expect(medallionSize(1)).toBe(24);
    expect(medallionSize(0.85)).toBe(24);
    expect(medallionSize(1.5)).toBe(36);
    expect(medallionSize(2)).toBe(48);
    expect(medallionSize(3.12)).toBe(48);
    // The small files up to 30 pt, the large ones drawn smaller above that (never blurred).
    expect(medallionSource("priest", 24)).toBe(SACRAMENT_ICONS.priest.small);
    expect(medallionSource("priest", 30)).toBe(SACRAMENT_ICONS.priest.small);
    expect(medallionSource("priest", 36)).toBe(SACRAMENT_ICONS.priest.large);
    expect(medallionSource("priest", 96)).toBe(SACRAMENT_ICONS.priest.large);
  });
});

describe("the card's description", () => {
  it("is the page's What the Church teaches, else its first part", () => {
    const teaching = {
      id: "theologicalOverview",
      heading: "What the Church teaches",
      content: { kind: "blocks" as const, blocks: [{ kind: "text", text: "Baptism is…" }] },
    };
    const other = { id: "effects", content: { kind: "list" as const, items: ["Grace"] } };
    expect(teachingOf({ sections: [other, teaching] })).toBe(teaching);
    expect(teachingOf({ sections: [other] })).toBe(other);
    expect(teachingOf({ sections: [] })).toBeNull();
    expect(teachingOf(undefined)).toBeNull();
  });
});
