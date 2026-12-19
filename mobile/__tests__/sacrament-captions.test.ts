/**
 * r4 sac (iPhone F2 / Pixel F9): the captions under the medallions of Saved › Sacraments are one
 * size on one screen, and no word of them is cut, at every text size up to the largest, in every
 * language, on a phone and a tablet. Each caption kept its words whole by itself (Text's own fit),
 * so at the larger sizes one name was drawn smaller than the next. Now every tile widens together,
 * as far as the row lets one, and only a word too wide even for that draws every caption smaller
 * together (src/sacraments/captionFit.ts). Fails on 230c3158 (there is no shared fit).
 */
import path from "node:path";

import { factorToFit, laidOutBroken } from "@/components/holds";
import { SMALLEST } from "@/components/Text";
import { SUPPORTED_LOCALES, translatorFor } from "@/i18n";
import {
  CAPTION_START,
  CAPTION_WIDTH,
  captionFit,
  captionFloor,
  captionLines,
  captionSize,
  withLines,
  type CaptionFit,
  type CaptionLines,
} from "@/sacraments/captionFit";
import { DEGREES, receivedName, SACRAMENT_ORDER } from "@/sacraments/received";
import { type as typeScale } from "@/theme/tokens";
import { fontWidths, type Measure } from "./support/fontWidths";

const said = (name: string, at: CaptionFit, word: number): CaptionLines => ({ name, at, word });
const FLOOR = captionFloor(2.6);

describe("the shared fit, step by step", () => {
  it("nothing said, or the row not yet measured: as at the usual size", () => {
    expect(CAPTION_START).toEqual({ width: CAPTION_WIDTH, factor: 1 });
    expect(captionFit([], 343, FLOOR)).toEqual(CAPTION_START);
    expect(captionFit([said("Weihesakrament: Diakon", CAPTION_START, 330)], null, FLOOR)).toEqual(
      CAPTION_START,
    );
    // Every caption whole: nothing changes.
    expect(captionFit([said("Taufe", CAPTION_START, 0)], 343, FLOOR)).toEqual(CAPTION_START);
  });

  it("a broken word widens every tile together, to what the widest broken word needs", () => {
    const fit = captionFit(
      [
        said("Taufe", CAPTION_START, 0),
        said("Weihesakrament: Diakon", CAPTION_START, 300.2),
        said("Krankensalbung", CAPTION_START, 210),
      ],
      343,
      FLOOR,
    );
    expect(fit).toEqual({ width: 301, factor: 1 });
    // Laid out again at that width: whole now, it stays.
    const whole = [
      said("Taufe", CAPTION_START, 0),
      said("Weihesakrament: Diakon", CAPTION_START, 300.2),
      said("Weihesakrament: Diakon", fit, 0),
    ];
    expect(captionFit(whole, 343, FLOOR)).toEqual(fit);
  });

  it("what the lines said at another fit is not taken (each fit is laid out afresh)", () => {
    const other = { width: 200, factor: 1 };
    expect(captionFit([said("Taufe", other, 300)], 343, FLOOR)).toEqual(CAPTION_START);
  });

  it("a word the guess says fits, and did not, widens by 8 points at least", () => {
    expect(captionFit([said("Firmung", CAPTION_START, 120)], 343, FLOOR)).toEqual({
      width: CAPTION_WIDTH + 8,
      factor: 1,
    });
  });

  it("a word too wide for the row: as wide as the row, and every caption drawn smaller together", () => {
    const fit = captionFit([said("Weihesakrament: Priester", CAPTION_START, 400)], 343, FLOOR);
    expect(fit.width).toBe(343);
    expect(fit.factor).toBeCloseTo(343 / 400, 6);
    // Still too wide at that size: smaller again, by 3% at least, never under the floor.
    const again = captionFit(
      [said("Weihesakrament: Priester", CAPTION_START, 400), said("x", fit, 343.5)],
      343,
      FLOOR,
    );
    expect(again).toEqual({ width: 343, factor: fit.factor * 0.97 });
    const floored = captionFit([said("Weihesakrament: Priester", CAPTION_START, 5000)], 343, FLOOR);
    expect(floored).toEqual({ width: 343, factor: FLOOR });
    expect(
      captionFit([...[said("y", CAPTION_START, 5000)], said("y", floored, 9000)], 343, FLOOR),
    ).toEqual(floored);
  });

  it("the floor is Text's: never under 80% of the usual size as the reader sees it", () => {
    expect(captionFloor(1)).toBe(SMALLEST);
    expect(captionFloor(0.85)).toBe(SMALLEST);
    expect(captionFloor(2)).toBeCloseTo(SMALLEST / 2, 9);
    // The caption grows to 2.6 times at most (MAX_SCALE.meta).
    expect(captionFloor(3.1)).toBeCloseTo(SMALLEST / 2.6, 9);
    expect(captionSize(0.5)).toEqual({
      fontSize: typeScale.meta.size * 0.5,
      lineHeight: Math.round(typeScale.meta.size * typeScale.meta.line) * 0.5,
    });
  });

  it("what a caption's lines say; the latest for each name and fit is kept", () => {
    const lines = [
      { text: "Weihesakramen", width: 128 },
      { text: "t: Diakon", width: 80 },
    ];
    expect(laidOutBroken("Weihesakrament: Diakon", lines)).toBe(true);
    expect(captionLines("Weihesakrament: Diakon", CAPTION_START, lines)).toEqual(
      said("Weihesakrament: Diakon", CAPTION_START, 128 / factorToFit(lines)),
    );
    expect(captionLines("Taufe", CAPTION_START, [{ text: "Taufe", width: 40 }]).word).toBe(0);
    const first = said("Taufe", CAPTION_START, 10);
    const later = said("Taufe", CAPTION_START, 0);
    const elsewhere = said("Taufe", { width: 200, factor: 1 }, 5);
    expect(
      withLines(withLines([first, elsewhere], later), said("Firmung", CAPTION_START, 0)),
    ).toEqual([elsewhere, later, said("Firmung", CAPTION_START, 0)]);
  });
});

describe("every language, every text size, a phone and a tablet", () => {
  const FONTS = path.join(__dirname, "..", "assets", "fonts");
  /** Each letter's width, once (the font files are read letter by letter). */
  const quick = (measure: Measure): Measure => {
    const widths = new Map<string, number>();
    return (text, size) => {
      let units = 0;
      for (const letter of text) {
        if (!widths.has(letter)) {
          // Inter has no Korean or Chinese letters: the phone draws them in its own, a size wide.
          const own = measure(letter, 1);
          widths.set(letter, Number.isNaN(own) ? 1 : own);
        }
        units += widths.get(letter)!;
      }
      return units * size;
    };
  };
  // Inter, as the caption draws it (the meta role), and as iOS Bold Text draws it.
  const faces = [
    ["Inter-Regular", quick(fontWidths(path.join(FONTS, "Inter-Regular.ttf")))],
    ["Inter-Medium", quick(fontWidths(path.join(FONTS, "Inter-Medium.ttf")))],
  ] as const;
  /** Chinese letters: a line may end between any two (holds.ts). */
  const IDEOGRAPH = /[\p{Script=Han}]/u;
  /**
   * The engine's lines, as near as the font's widths tell: a line ends at a space (not a no-break
   * one) or between two Chinese letters, and a word with no room even on a line of its own is cut
   * where the line is full; the space a line ends at is reported with it, and not measured.
   */
  const layOut = (text: string, size: number, width: Measure, box: number) => {
    const lines: { text: string; width: number }[] = [];
    const put = (line: string) => lines.push({ text: line, width: width(line.trimEnd(), size) });
    const parts = text
      .split(/(?<=[^\S\u00a0\u202f])/u)
      .flatMap((word) => (IDEOGRAPH.test(word) ? [...word] : [word]));
    let line = "";
    for (const word of parts) {
      if (width((line + word).trimEnd(), size) <= box) {
        line += word;
        continue;
      }
      if (line) put(line);
      line = word;
      while (width(line.trimEnd(), size) > box) {
        const letters = [...line];
        let fits = letters.length - 1;
        while (fits > 1 && width(letters.slice(0, fits).join(""), size) > box) fits--;
        put(letters.slice(0, fits).join(""));
        line = letters.slice(fits).join("");
      }
    }
    if (line) put(line);
    return lines;
  };
  const NAMES = [
    ...SACRAMENT_ORDER.map((key) => ({ key, degree: null })),
    ...DEGREES.map((degree) => ({ key: "HOLY_ORDERS" as const, degree })),
  ];
  /** The row inside its margins: a small phone, a large one, a tablet. */
  const ROOMS = [320 - 32, 393 - 32, 768 - 32];
  const size = typeScale.meta.size;

  /** As the page does: every caption laid out at the fit, until the fit no longer changes. */
  function settle(names: string[], scale: number, room: number, measure: Measure) {
    const grown = Math.min(scale, 2.6);
    let all: CaptionLines[] = [];
    let fit = CAPTION_START;
    for (let round = 0; round < 100; round++) {
      for (const name of names) {
        const lines = layOut(name, size * fit.factor * grown, measure, fit.width);
        all = withLines(all, captionLines(name, fit, lines));
      }
      const next = captionFit(all, room, captionFloor(scale));
      if (next.width === fit.width && next.factor === fit.factor) return { fit, rounds: round };
      fit = next;
    }
    throw new Error(`no end: ${names.join(", ")} at ${scale}`);
  }

  it("at the usual text size nothing changes: the tiles and their names are as they were", () => {
    for (const locale of SUPPORTED_LOCALES) {
      const t = translatorFor(locale);
      const names = NAMES.map((r) => receivedName(r, t));
      for (const [face, measure] of faces) {
        for (const room of ROOMS) {
          expect([locale, face, settle(names, 1, room, measure).fit]).toEqual([
            locale,
            face,
            CAPTION_START,
          ]);
        }
      }
    }
  });

  it("at every larger size, up to the largest: one width and one size for all, no word cut, within the row", () => {
    const cut: string[] = [];
    const wider: string[] = [];
    let widened = 0;
    let smaller = 0;
    let slowest = 0;
    for (const locale of SUPPORTED_LOCALES) {
      const t = translatorFor(locale);
      const names = NAMES.map((r) => receivedName(r, t));
      for (const [face, measure] of faces) {
        for (const room of ROOMS) {
          for (let step = 100; step <= 310; step += 5) {
            const scale = step / 100;
            const { fit, rounds } = settle(names, scale, room, measure);
            slowest = Math.max(slowest, rounds);
            if (fit.width > CAPTION_WIDTH) widened++;
            if (fit.factor < 1) smaller++;
            if (fit.width > Math.max(room, CAPTION_WIDTH)) wider.push(`${locale} ${scale} ${room}`);
            const grown = Math.min(scale, 2.6);
            for (const name of names) {
              const lines = layOut(name, size * fit.factor * grown, measure, fit.width);
              if (laidOutBroken(name, lines)) {
                cut.push(
                  `${locale} ${face} ${scale} ${room}: ${lines.map((l) => l.text).join(" / ")}`,
                );
              }
            }
          }
        }
      }
    }
    expect(cut).toEqual([]);
    expect(wider).toEqual([]);
    // The German orders and others widen the tiles; only the smallest phone draws them smaller.
    expect(widened).toBeGreaterThan(0);
    expect(smaller).toBeGreaterThan(0);
    // A few layouts at most, as the page settles.
    expect(slowest).toBeLessThanOrEqual(12);
  });
});
