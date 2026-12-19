/**
 * How wide a font draws a text, from the font file itself (its cmap and hmtx tables): for tests
 * of whether a word fits a box, which no test renderer lays out. Kerning is left out; it narrows
 * the words measured here a little, so the measure errs on the wide side (CoreText draws
 * "Weihesakrament:" in Inter Regular at 15 pt 122.6 pt wide; this says 123.4).
 */
import fs from "node:fs";

/** The width of `text` drawn at `size` points; NaN where the font has no letter for it. */
export type Measure = (text: string, size: number) => number;

export function fontWidths(file: string): Measure {
  const font = fs.readFileSync(file);
  const tables = new Map<string, number>();
  for (let i = 0; i < font.readUInt16BE(4); i++) {
    const at = 12 + 16 * i;
    tables.set(font.toString("latin1", at, at + 4), font.readUInt32BE(at + 8));
  }
  const table = (tag: string): number => {
    const at = tables.get(tag);
    if (at === undefined) throw new Error(`${file} has no ${tag} table`);
    return at;
  };
  const unitsPerEm = font.readUInt16BE(table("head") + 18);
  const metrics = font.readUInt16BE(table("hhea") + 34);
  const hmtx = table("hmtx");
  const advance = (glyph: number) => font.readUInt16BE(hmtx + 4 * Math.min(glyph, metrics - 1));

  // The Unicode map: format 12 (every plane) where the font has one, else format 4.
  const cmap = table("cmap");
  let format12 = -1;
  let format4 = -1;
  for (let i = 0; i < font.readUInt16BE(cmap + 2); i++) {
    const at = cmap + font.readUInt32BE(cmap + 8 + 8 * i);
    const format = font.readUInt16BE(at);
    if (format === 12) format12 = at;
    if (format === 4 && font.readUInt16BE(cmap + 4 + 8 * i) === 3) format4 = at;
  }
  const glyphOf = (code: number): number => {
    if (format12 >= 0) {
      for (let g = 0; g < font.readUInt32BE(format12 + 12); g++) {
        const at = format12 + 16 + 12 * g;
        const first = font.readUInt32BE(at);
        if (code >= first && code <= font.readUInt32BE(at + 4)) {
          return font.readUInt32BE(at + 8) + code - first;
        }
      }
      return 0;
    }
    if (format4 < 0) throw new Error(`${file} has no Unicode map`);
    const segments = font.readUInt16BE(format4 + 6) / 2;
    const ends = format4 + 14;
    const starts = ends + 2 * segments + 2;
    const deltas = starts + 2 * segments;
    const ranges = deltas + 2 * segments;
    for (let s = 0; s < segments; s++) {
      if (code > font.readUInt16BE(ends + 2 * s)) continue;
      const start = font.readUInt16BE(starts + 2 * s);
      if (code < start) return 0;
      const delta = font.readInt16BE(deltas + 2 * s);
      const range = font.readUInt16BE(ranges + 2 * s);
      if (!range) return (code + delta) & 0xffff;
      const glyph = font.readUInt16BE(ranges + 2 * s + range + 2 * (code - start));
      return glyph ? (glyph + delta) & 0xffff : 0;
    }
    return 0;
  };

  return (text, size) => {
    let units = 0;
    for (const letter of text) {
      const glyph = glyphOf(letter.codePointAt(0)!);
      if (!glyph) return NaN;
      units += advance(glyph);
    }
    return (units * size) / unitsPerEm;
  };
}
