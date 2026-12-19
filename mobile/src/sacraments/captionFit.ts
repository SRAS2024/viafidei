import { factorToFit, laidOutBroken, type LaidOutLine } from "@/components/holds";
import { MAX_SCALE, SMALLEST } from "@/components/Text";
import { type } from "@/theme/tokens";
import { MEDALLION } from "./icons";

/**
 * The caption may take the medallion's width and a little more on each side: enough for the
 * longest word of a name with what clings to it, at the usual text size, Bold Text too
 * ("Weihesakrament:", 125 pt in Inter Medium), so no line begins with a name's colon or the end
 * of a word. At a larger text size every caption is widened or drawn smaller together
 * (captionFit).
 */
export const CAPTION_WIDTH = MEDALLION.large + 32;

/**
 * How every caption of Saved › Sacraments is drawn (r4 sac, iPhone F2 / Pixel F9): one width for
 * every tile and one size for every name, `factor` times the caption's usual size.
 */
export type CaptionFit = { width: number; factor: number };

/** As the captions are drawn at first, and always at the usual text size. */
export const CAPTION_START: CaptionFit = { width: CAPTION_WIDTH, factor: 1 };

/** A caption widens by at least this much at a time (a word the guess says fits, did not). */
const STEP = 8;

/** What one caption's lines said (its onTextLayout), drawn at `at`. */
export type CaptionLines = {
  /** The caption's words. */
  name: string;
  at: CaptionFit;
  /** The width its widest broken word needs, drawn at `at`; 0: no word of it was broken. */
  word: number;
};

/** Pure and tested: what a caption's lines say, drawn at `at`. */
export function captionLines(
  name: string,
  at: CaptionFit,
  lines: readonly (LaidOutLine & { width: number })[],
): CaptionLines {
  if (!laidOutBroken(name, lines)) return { name, at, word: 0 };
  // The widest line is the room the broken word had; factorToFit says how much more it needs
  // (with a hair to spare), or nothing more where the letters' guess says it fits.
  const widest = Math.max(0, ...lines.map((l) => l.width));
  return { name, at, word: widest / factorToFit(lines) };
}

const same = (a: CaptionFit, b: CaptionFit) => a.width === b.width && a.factor === b.factor;

/** Pure and tested: what the captions said, with `one` in place of what its caption said at its fit. */
export function withLines(all: readonly CaptionLines[], one: CaptionLines): CaptionLines[] {
  return [...all.filter((l) => l.name !== one.name || !same(l.at, one.at)), one];
}

/** Pure and tested: the least a caption is drawn at, for the reader's text size (Text's rule). */
export function captionFloor(scale: number): number {
  const grown = Math.min(scale, MAX_SCALE.meta ?? scale);
  return SMALLEST / Math.max(grown, 1);
}

/** The caption's size drawn at `factor`, its line with it (Text's own fit draws it so). */
export function captionSize(factor: number): { fontSize: number; lineHeight: number } {
  return {
    fontSize: type.meta.size * factor,
    lineHeight: Math.round(type.meta.size * type.meta.line) * factor,
  };
}

/**
 * Pure and tested: how every caption is drawn, from what their lines said at each fit they were
 * drawn with, from CAPTION_START on. While a word of any caption is broken, every tile is
 * widened, as far as the row (`room`, the list's width inside its margins; null: not known yet,
 * nothing changes) lets one tile be; a word too wide even for that draws every caption smaller
 * together, never under `floor` (captionFloor). Lines said at another fit are not taken: each
 * fit is laid out afresh. So the captions of one screen are one size, and no word is cut.
 */
export function captionFit(
  said: readonly CaptionLines[],
  room: number | null,
  floor: number,
): CaptionFit {
  let fit = CAPTION_START;
  if (room === null) return fit;
  // Each step widens by STEP or more, or draws 3% smaller or more: it ends.
  for (let step = 0; step < 200; step++) {
    const words = said.filter((s) => s.word > 0 && same(s.at, fit)).map((s) => s.word);
    if (!words.length) return fit;
    const need = Math.max(...words);
    const wider = Math.max(fit.width + STEP, Math.ceil(need));
    let next: CaptionFit;
    if (wider <= room) next = { width: wider, factor: fit.factor };
    else {
      const width = Math.max(fit.width, Math.floor(room));
      next = { width, factor: Math.max(floor, fit.factor * Math.min(0.97, width / need)) };
    }
    if (same(next, fit)) return fit;
    fit = next;
  }
  return fit;
}
