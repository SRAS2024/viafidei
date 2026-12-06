import type { Palette } from "@/theme/tokens";

/**
 * The Augustine Journal's cathedral (the owner's own drawing: theaugustinejournal
 * views/pages/home.ejs lines 11–153, copied verbatim to assets/art/augustine-cathedral.svg),
 * transcribed as data. The geometry is the source's exactly: the same coordinates, stroke
 * widths, caps, joins and corner radii, in the same order. Every stroke in the source is
 * `currentColor` with its own opacity (`o`); DESIGN-1.1 §3.4 maps them to Via Fidei's palette.
 * __tests__/cathedral.test.ts holds this transcription to the SVG and the colours to the table.
 */
export type CathedralRole = "line" | "cross";

export type CathedralElement = {
  el: "line" | "rect" | "path" | "circle" | "ellipse" | "g";
  /** "cross" for the finials and the doorway's cross (drawn in the accent blue). */
  role?: CathedralRole;
  /** The source opacity (1 where the source gives none). */
  o: number;
  /** The source attributes (camelCase); a fill is given only where the source fills. */
  a: Record<string, string | number>;
  children?: CathedralElement[];
};

/**
 * The source's viewBox is 0 0 260 140 and its central finial reaches y = −2 (the Journal lets
 * it overflow); here the box starts at −4 so the whole cross is inside the drawing.
 */
export const CATHEDRAL_VIEWBOX = "0 -4 260 144";

/** The drawing's proportions (its box, 260 x 144). */
export const CATHEDRAL_ASPECT = 144 / 260;

// One element per line, in the source's order (the test compares them one by one).
// prettier-ignore
export const CATHEDRAL: readonly CathedralElement[] = [
  { el: "line", role: "line", o: 0.13, a: { x1: 20, y1: 130, x2: 240, y2: 130, strokeWidth: 0.5, strokeLinecap: "round" } },
  { el: "ellipse", role: "line", o: 0.04, a: { cx: 130, cy: 131, rx: 90, ry: 1.5, fill: "currentColor" } },
  { el: "rect", role: "line", o: 0.2, a: { x: 58, y: 68, width: 144, height: 62, rx: 0.5, strokeWidth: 0.7 } },
  { el: "rect", role: "line", o: 0.26, a: { x: 82, y: 42, width: 96, height: 88, rx: 0.5, strokeWidth: 0.8 } },
  { el: "line", role: "line", o: 0.08, a: { x1: 84, y1: 44, x2: 84, y2: 130, strokeWidth: 0.25 } },
  { el: "line", role: "line", o: 0.08, a: { x1: 176, y1: 44, x2: 176, y2: 130, strokeWidth: 0.25 } },
  { el: "path", role: "line", o: 0.3, a: { d: "M78 44 L130 8 L182 44", strokeWidth: 0.8, strokeLinecap: "round", strokeLinejoin: "round" } },
  { el: "path", role: "line", o: 0.12, a: { d: "M85 44 L130 13 L175 44", strokeWidth: 0.35, strokeLinecap: "round", strokeLinejoin: "round" } },
  { el: "path", role: "line", o: 0.09, a: { d: "M100 44 Q130 22 160 44", strokeWidth: 0.3, strokeLinecap: "round" } },
  { el: "line", role: "cross", o: 0.4, a: { x1: 130, y1: -2, x2: 130, y2: 8, strokeWidth: 0.9, strokeLinecap: "round" } },
  { el: "line", role: "cross", o: 0.4, a: { x1: 125.5, y1: 2.5, x2: 134.5, y2: 2.5, strokeWidth: 0.9, strokeLinecap: "round" } },
  { el: "circle", role: "line", o: 0.2, a: { cx: 130, cy: 8, r: 1.2, strokeWidth: 0.4 } },
  { el: "rect", role: "line", o: 0.24, a: { x: 46, y: 36, width: 28, height: 94, rx: 0.5, strokeWidth: 0.7 } },
  { el: "line", role: "line", o: 0.08, a: { x1: 50, y1: 38, x2: 50, y2: 130, strokeWidth: 0.25 } },
  { el: "line", role: "line", o: 0.08, a: { x1: 70, y1: 38, x2: 70, y2: 130, strokeWidth: 0.25 } },
  { el: "line", role: "line", o: 0.18, a: { x1: 44, y1: 38, x2: 76, y2: 38, strokeWidth: 0.5 } },
  { el: "path", role: "line", o: 0.28, a: { d: "M44 38 L60 12 L76 38", strokeWidth: 0.7, strokeLinecap: "round", strokeLinejoin: "round" } },
  { el: "path", role: "line", o: 0.1, a: { d: "M48 38 L60 16 L72 38", strokeWidth: 0.3, strokeLinecap: "round", strokeLinejoin: "round" } },
  { el: "line", role: "cross", o: 0.32, a: { x1: 60, y1: 5, x2: 60, y2: 12, strokeWidth: 0.6, strokeLinecap: "round" } },
  { el: "line", role: "cross", o: 0.32, a: { x1: 57, y1: 8, x2: 63, y2: 8, strokeWidth: 0.6, strokeLinecap: "round" } },
  { el: "path", role: "line", o: 0.2, a: { d: "M52 42 Q52 38 56 37 Q60 36 60 37 Q60 36 64 37 Q68 38 68 42", strokeWidth: 0.5, strokeLinecap: "round" } },
  { el: "line", role: "line", o: 0.18, a: { x1: 52, y1: 42, x2: 52, y2: 52, strokeWidth: 0.4, strokeLinecap: "round" } },
  { el: "line", role: "line", o: 0.18, a: { x1: 68, y1: 42, x2: 68, y2: 52, strokeWidth: 0.4, strokeLinecap: "round" } },
  { el: "line", role: "line", o: 0.16, a: { x1: 50, y1: 52, x2: 70, y2: 52, strokeWidth: 0.45, strokeLinecap: "round" } },
  { el: "line", role: "line", o: 0.1, a: { x1: 60, y1: 37, x2: 60, y2: 52, strokeWidth: 0.3, strokeLinecap: "round" } },
  { el: "path", role: "line", o: 0.14, a: { d: "M52 60 Q52 56 56 55 Q60 56 60 60 L60 72 L52 72 Z", strokeWidth: 0.4 } },
  { el: "path", role: "line", o: 0.14, a: { d: "M60 60 Q60 56 64 55 Q68 56 68 60 L68 72 L60 72 Z", strokeWidth: 0.4 } },
  { el: "path", role: "line", o: 0.12, a: { d: "M52 82 Q52 78 56 77 Q60 78 60 82 L60 92 L52 92 Z", strokeWidth: 0.35 } },
  { el: "path", role: "line", o: 0.12, a: { d: "M60 82 Q60 78 64 77 Q68 78 68 82 L68 92 L60 92 Z", strokeWidth: 0.35 } },
  { el: "rect", role: "line", o: 0.24, a: { x: 186, y: 36, width: 28, height: 94, rx: 0.5, strokeWidth: 0.7 } },
  { el: "line", role: "line", o: 0.08, a: { x1: 190, y1: 38, x2: 190, y2: 130, strokeWidth: 0.25 } },
  { el: "line", role: "line", o: 0.08, a: { x1: 210, y1: 38, x2: 210, y2: 130, strokeWidth: 0.25 } },
  { el: "line", role: "line", o: 0.18, a: { x1: 184, y1: 38, x2: 216, y2: 38, strokeWidth: 0.5 } },
  { el: "path", role: "line", o: 0.28, a: { d: "M184 38 L200 12 L216 38", strokeWidth: 0.7, strokeLinecap: "round", strokeLinejoin: "round" } },
  { el: "path", role: "line", o: 0.1, a: { d: "M188 38 L200 16 L212 38", strokeWidth: 0.3, strokeLinecap: "round", strokeLinejoin: "round" } },
  { el: "line", role: "cross", o: 0.32, a: { x1: 200, y1: 5, x2: 200, y2: 12, strokeWidth: 0.6, strokeLinecap: "round" } },
  { el: "line", role: "cross", o: 0.32, a: { x1: 197, y1: 8, x2: 203, y2: 8, strokeWidth: 0.6, strokeLinecap: "round" } },
  { el: "path", role: "line", o: 0.2, a: { d: "M192 42 Q192 38 196 37 Q200 36 200 37 Q200 36 204 37 Q208 38 208 42", strokeWidth: 0.5, strokeLinecap: "round" } },
  { el: "line", role: "line", o: 0.18, a: { x1: 192, y1: 42, x2: 192, y2: 52, strokeWidth: 0.4, strokeLinecap: "round" } },
  { el: "line", role: "line", o: 0.18, a: { x1: 208, y1: 42, x2: 208, y2: 52, strokeWidth: 0.4, strokeLinecap: "round" } },
  { el: "line", role: "line", o: 0.16, a: { x1: 190, y1: 52, x2: 210, y2: 52, strokeWidth: 0.45, strokeLinecap: "round" } },
  { el: "line", role: "line", o: 0.1, a: { x1: 200, y1: 37, x2: 200, y2: 52, strokeWidth: 0.3, strokeLinecap: "round" } },
  { el: "path", role: "line", o: 0.14, a: { d: "M192 60 Q192 56 196 55 Q200 56 200 60 L200 72 L192 72 Z", strokeWidth: 0.4 } },
  { el: "path", role: "line", o: 0.14, a: { d: "M200 60 Q200 56 204 55 Q208 56 208 60 L208 72 L200 72 Z", strokeWidth: 0.4 } },
  { el: "path", role: "line", o: 0.12, a: { d: "M192 82 Q192 78 196 77 Q200 78 200 82 L200 92 L192 92 Z", strokeWidth: 0.35 } },
  { el: "path", role: "line", o: 0.12, a: { d: "M200 82 Q200 78 204 77 Q208 78 208 82 L208 92 L200 92 Z", strokeWidth: 0.35 } },
  { el: "circle", role: "line", o: 0.24, a: { cx: 130, cy: 55, r: 10, strokeWidth: 0.6 } },
  { el: "circle", role: "line", o: 0.16, a: { cx: 130, cy: 55, r: 7, strokeWidth: 0.4 } },
  { el: "circle", role: "line", o: 0.14, a: { cx: 130, cy: 55, r: 3.5, strokeWidth: 0.35 } },
  { el: "circle", role: "line", o: 0.1, a: { cx: 130, cy: 55, r: 0.8, fill: "currentColor" } },
  { el: "line", role: "line", o: 0.12, a: { x1: 130, y1: 45, x2: 130, y2: 65, strokeWidth: 0.3 } },
  { el: "line", role: "line", o: 0.12, a: { x1: 120, y1: 55, x2: 140, y2: 55, strokeWidth: 0.3 } },
  { el: "line", role: "line", o: 0.09, a: { x1: 122.9, y1: 47.9, x2: 137.1, y2: 62.1, strokeWidth: 0.25 } },
  { el: "line", role: "line", o: 0.09, a: { x1: 137.1, y1: 47.9, x2: 122.9, y2: 62.1, strokeWidth: 0.25 } },
  { el: "line", role: "line", o: 0.07, a: { x1: 124, y1: 46.5, x2: 130, y2: 48.5, strokeWidth: 0.2 } },
  { el: "line", role: "line", o: 0.07, a: { x1: 136, y1: 46.5, x2: 130, y2: 48.5, strokeWidth: 0.2 } },
  { el: "line", role: "line", o: 0.07, a: { x1: 124, y1: 63.5, x2: 130, y2: 61.5, strokeWidth: 0.2 } },
  { el: "line", role: "line", o: 0.07, a: { x1: 136, y1: 63.5, x2: 130, y2: 61.5, strokeWidth: 0.2 } },
  { el: "path", role: "line", o: 0.28, a: { d: "M118 130 L118 98 Q118 85 130 80 Q142 85 142 98 L142 130", strokeWidth: 0.8, strokeLinecap: "round" } },
  { el: "path", role: "line", o: 0.12, a: { d: "M121 130 L121 100 Q121 88 130 84 Q139 88 139 100 L139 130", strokeWidth: 0.35, strokeLinecap: "round" } },
  { el: "line", role: "line", o: 0.1, a: { x1: 130, y1: 130, x2: 130, y2: 84, strokeWidth: 0.25 } },
  { el: "path", role: "line", o: 0.1, a: { d: "M116 98 Q116 83 130 77 Q144 83 144 98", strokeWidth: 0.3, strokeLinecap: "round" } },
  { el: "line", role: "cross", o: 0.12, a: { x1: 130, y1: 78, x2: 130, y2: 82, strokeWidth: 0.3, strokeLinecap: "round" } },
  { el: "line", role: "cross", o: 0.12, a: { x1: 128.5, y1: 80, x2: 131.5, y2: 80, strokeWidth: 0.3, strokeLinecap: "round" } },
  { el: "path", role: "line", o: 0.18, a: { d: "M90 130 L90 110 Q90 103 97 100 Q104 103 104 110 L104 130", strokeWidth: 0.5, strokeLinecap: "round" } },
  { el: "path", role: "line", o: 0.08, a: { d: "M92 130 L92 111 Q92 105 97 103 Q102 105 102 111 L102 130", strokeWidth: 0.25 } },
  { el: "path", role: "line", o: 0.18, a: { d: "M156 130 L156 110 Q156 103 163 100 Q170 103 170 110 L170 130", strokeWidth: 0.5, strokeLinecap: "round" } },
  { el: "path", role: "line", o: 0.08, a: { d: "M158 130 L158 111 Q158 105 163 103 Q168 105 168 111 L168 130", strokeWidth: 0.25 } },
  { el: "path", role: "line", o: 0.16, a: { d: "M96 70 Q96 64 103 62 Q110 64 110 70 L110 88 L96 88 Z", strokeWidth: 0.45 } },
  { el: "path", role: "line", o: 0.07, a: { d: "M98 72 Q98 67 103 65 Q108 67 108 72 L108 86 L98 86 Z", strokeWidth: 0.2 } },
  { el: "path", role: "line", o: 0.16, a: { d: "M150 70 Q150 64 157 62 Q164 64 164 70 L164 88 L150 88 Z", strokeWidth: 0.45 } },
  { el: "path", role: "line", o: 0.07, a: { d: "M152 72 Q152 67 157 65 Q162 67 162 72 L162 86 L152 86 Z", strokeWidth: 0.2 } },
  { el: "line", role: "line", o: 0.15, a: { x1: 78, y1: 44, x2: 182, y2: 44, strokeWidth: 0.45 } },
  { el: "line", role: "line", o: 0.1, a: { x1: 58, y1: 68, x2: 82, y2: 68, strokeWidth: 0.3 } },
  { el: "line", role: "line", o: 0.1, a: { x1: 178, y1: 68, x2: 202, y2: 68, strokeWidth: 0.3 } },
  { el: "line", role: "line", o: 0.1, a: { x1: 82, y1: 96, x2: 178, y2: 96, strokeWidth: 0.3 } },
  { el: "line", role: "line", o: 0.1, a: { x1: 46, y1: 80, x2: 34, y2: 130, strokeWidth: 0.4 } },
  { el: "line", role: "line", o: 0.08, a: { x1: 46, y1: 80, x2: 38, y2: 80, strokeWidth: 0.35 } },
  { el: "line", role: "line", o: 0.1, a: { x1: 34, y1: 120, x2: 34, y2: 130, strokeWidth: 0.4 } },
  { el: "line", role: "line", o: 0.1, a: { x1: 214, y1: 80, x2: 226, y2: 130, strokeWidth: 0.4 } },
  { el: "line", role: "line", o: 0.08, a: { x1: 214, y1: 80, x2: 222, y2: 80, strokeWidth: 0.35 } },
  { el: "line", role: "line", o: 0.1, a: { x1: 226, y1: 120, x2: 226, y2: 130, strokeWidth: 0.4 } },
  { el: "line", role: "line", o: 0.15, a: { x1: 82, y1: 42, x2: 78, y2: 44, strokeWidth: 0.4 } },
  { el: "line", role: "line", o: 0.15, a: { x1: 178, y1: 42, x2: 182, y2: 44, strokeWidth: 0.4 } },
  { el: "line", role: "line", o: 0.09, a: { x1: 58, y1: 68, x2: 82, y2: 44, strokeWidth: 0.3 } },
  { el: "line", role: "line", o: 0.09, a: { x1: 202, y1: 68, x2: 178, y2: 44, strokeWidth: 0.3 } },
  { el: "line", role: "line", o: 0.05, a: { x1: 48, y1: 128, x2: 54, y2: 128, strokeWidth: 0.2 } },
  { el: "line", role: "line", o: 0.04, a: { x1: 50, y1: 129, x2: 56, y2: 129, strokeWidth: 0.2 } },
  { el: "line", role: "line", o: 0.05, a: { x1: 206, y1: 128, x2: 212, y2: 128, strokeWidth: 0.2 } },
  { el: "line", role: "line", o: 0.04, a: { x1: 204, y1: 129, x2: 210, y2: 129, strokeWidth: 0.2 } },
  { el: "line", role: "line", o: 0.06, a: { x1: 83, y1: 46, x2: 83, y2: 94, strokeWidth: 0.3 } },
  { el: "line", role: "line", o: 0.06, a: { x1: 86, y1: 45, x2: 174, y2: 45, strokeWidth: 0.25 } },
  { el: "line", role: "line", o: 0.06, a: { x1: 47, y1: 40, x2: 47, y2: 128, strokeWidth: 0.25 } },
  { el: "line", role: "line", o: 0.04, a: { x1: 215, y1: 40, x2: 215, y2: 128, strokeWidth: 0.2 } },
  { el: "g", o: 0.28, a: {  }, children: [
    { el: "line", role: "line", o: 1, a: { x1: 55, y1: 44, x2: 65, y2: 44, strokeWidth: 0.5, strokeLinecap: "round" } },
    { el: "path", role: "line", o: 1, a: { d: "M58 44 Q58 43.5 60 43 Q62 43.5 62 44", strokeWidth: 0.35, strokeLinecap: "round" } },
    { el: "path", role: "line", o: 1, a: { d: "M57 44 Q57 47 55.5 50 L64.5 50 Q63 47 63 44", strokeWidth: 0.5, strokeLinecap: "round" } },
    { el: "line", role: "line", o: 1, a: { x1: 54.5, y1: 50, x2: 65.5, y2: 50, strokeWidth: 0.6, strokeLinecap: "round" } },
    { el: "path", role: "line", o: 0.5, a: { d: "M57.5 46 Q60 45.5 62.5 46", strokeWidth: 0.2 } },
    { el: "line", role: "line", o: 1, a: { x1: 60, y1: 45, x2: 60, y2: 49.5, strokeWidth: 0.35, strokeLinecap: "round" } },
  ] },
];

export type Scheme = "light" | "dark";

/**
 * DESIGN-1.1 §3.4's table: the lines in ink (ivory in dark), the crosses in the accent blue
 * (its light link blue in dark), each a little stronger than on the Journal's charcoal so the
 * finest strokes still draw on a phone and over the paper's grain.
 */
export function cathedralOpacity(
  e: CathedralElement,
  scheme: Scheme,
  inGroup = false,
  hero = false,
): number {
  const light = scheme === "light";
  if (e.el === "g") return light ? 0.35 : 0.31; // the bell (source 0.28)
  if (inGroup) return e.o; // the bell's own strokes keep their source opacity
  if (e.a.fill === "currentColor") {
    // The ground's shadow (source 0.04) and the rose window's centre (source 0.10).
    if (e.el === "ellipse") return light ? 0.05 : 0.045;
    return light ? 0.125 : 0.11;
  }
  if (e.role === "cross") return Math.min(0.85, e.o * (light ? 2.0 : 1.9));
  // The welcome's hero (about 340 pt): ink on ivory reads stronger, so the drawing does not
  // wash out on the paper's grain. Its smaller copy (Profile, 220 pt) keeps the table's.
  if (hero && light) return Math.min(0.65, e.o * 1.5);
  return Math.min(light ? 0.55 : 0.5, e.o * (light ? 1.25 : 1.1));
}

export function cathedralColor(
  role: CathedralRole | undefined,
  scheme: Scheme,
  colors: Pick<Palette, "ink" | "inkSoft" | "accent" | "link">,
): string {
  if (role === "cross") return scheme === "light" ? colors.accent : colors.link;
  return scheme === "light" ? colors.ink : colors.inkSoft;
}

/*
 * 1.2 (the landing's entering animation): the drawing as layers. The line art above stays the
 * source's exactly; these are added under it, in the source's own coordinates:
 * - the colour (Via Fidei's colours: warm stone, slate spires, blue glass, gold, wood), which
 *   paints itself in from the ground up;
 * - the doorway's opening (an ivory interior, lit), seen once the doors swing open;
 * - the two door leaves (the source's inner arch, split at its seam), each turning on its hinge.
 */

/** The doors' seam (where the two leaves meet): in the landing it is drawn on the leaves. */
export function isDoorSeam(e: CathedralElement): boolean {
  return e.el === "line" && e.a.x1 === 130 && e.a.y1 === 130 && e.a.x2 === 130 && e.a.y2 === 84;
}

export type FillRole =
  | "aisle"
  | "nave"
  | "tower"
  | "gable"
  | "spire"
  | "belfry"
  | "glass"
  | "glassLight"
  | "gold"
  | "wood";

export type CathedralFill = {
  el: "rect" | "path" | "circle";
  role: FillRole;
  a: Record<string, number | string>;
};

/** The colour, back to front (the shapes follow the source's own outlines). */
// prettier-ignore
export const CATHEDRAL_FILLS: readonly CathedralFill[] = [
  { el: "rect", role: "aisle", a: { x: 58, y: 68, width: 144, height: 62 } },
  { el: "rect", role: "nave", a: { x: 82, y: 42, width: 96, height: 88 } },
  { el: "path", role: "gable", a: { d: "M78 44 L130 8 L182 44 Z" } },
  { el: "rect", role: "tower", a: { x: 46, y: 36, width: 28, height: 94 } },
  { el: "rect", role: "tower", a: { x: 186, y: 36, width: 28, height: 94 } },
  { el: "path", role: "spire", a: { d: "M44 38 L60 12 L76 38 Z" } },
  { el: "path", role: "spire", a: { d: "M184 38 L200 12 L216 38 Z" } },
  { el: "path", role: "belfry", a: { d: "M52 52 L52 42 Q52 38 56 37 Q60 36 60 37 Q60 36 64 37 Q68 38 68 42 L68 52 Z" } },
  { el: "path", role: "belfry", a: { d: "M192 52 L192 42 Q192 38 196 37 Q200 36 200 37 Q200 36 204 37 Q208 38 208 42 L208 52 Z" } },
  { el: "path", role: "gold", a: { d: "M57 44 Q57 47 55.5 50 L64.5 50 Q63 47 63 44 Z" } },
  { el: "path", role: "glass", a: { d: "M52 60 Q52 56 56 55 Q60 56 60 60 L60 72 L52 72 Z" } },
  { el: "path", role: "glass", a: { d: "M60 60 Q60 56 64 55 Q68 56 68 60 L68 72 L60 72 Z" } },
  { el: "path", role: "glass", a: { d: "M52 82 Q52 78 56 77 Q60 78 60 82 L60 92 L52 92 Z" } },
  { el: "path", role: "glass", a: { d: "M60 82 Q60 78 64 77 Q68 78 68 82 L68 92 L60 92 Z" } },
  { el: "path", role: "glass", a: { d: "M192 60 Q192 56 196 55 Q200 56 200 60 L200 72 L192 72 Z" } },
  { el: "path", role: "glass", a: { d: "M200 60 Q200 56 204 55 Q208 56 208 60 L208 72 L200 72 Z" } },
  { el: "path", role: "glass", a: { d: "M192 82 Q192 78 196 77 Q200 78 200 82 L200 92 L192 92 Z" } },
  { el: "path", role: "glass", a: { d: "M200 82 Q200 78 204 77 Q208 78 208 82 L208 92 L200 92 Z" } },
  { el: "path", role: "glass", a: { d: "M96 70 Q96 64 103 62 Q110 64 110 70 L110 88 L96 88 Z" } },
  { el: "path", role: "glass", a: { d: "M150 70 Q150 64 157 62 Q164 64 164 70 L164 88 L150 88 Z" } },
  { el: "circle", role: "glass", a: { cx: 130, cy: 55, r: 10 } },
  { el: "circle", role: "glassLight", a: { cx: 130, cy: 55, r: 7 } },
  { el: "circle", role: "gold", a: { cx: 130, cy: 55, r: 3.5 } },
  { el: "path", role: "wood", a: { d: "M90 130 L90 110 Q90 103 97 100 Q104 103 104 110 L104 130 Z" } },
  { el: "path", role: "wood", a: { d: "M156 130 L156 110 Q156 103 163 100 Q170 103 170 110 L170 130 Z" } },
];

/**
 * The main doorway: its opening (the source's inner arch), the two leaves that close it (the
 * arch split at its seam, x = 130), and the part the zoom fills the screen with.
 */
export const DOORWAY = {
  opening: "M121 130 L121 100 Q121 88 130 84 Q139 88 139 100 L139 130 Z",
  left: { d: "M121 130 L121 100 Q121 88 130 84 L130 130 Z", x: 121, y: 84, width: 9, height: 46 },
  right: { d: "M130 84 Q139 88 139 100 L139 130 L130 130 Z", x: 130, y: 84, width: 9, height: 46 },
  /** The middle of the opening's straight part (from y = 100 to the ground). */
  centre: { x: 130, y: 115 },
  straight: { width: 18, height: 30 },
} as const;

export type CathedralColors = Record<FillRole | "door" | "doorRail" | "lit" | "litEdge", string>;

/** Via Fidei's colours for the painted cathedral (the doors open onto ivory in both themes). */
export function cathedralColors(scheme: Scheme): CathedralColors {
  return scheme === "light"
    ? {
        aisle: "#E7DCC4",
        nave: "#EEE5D1",
        tower: "#EAE0CA",
        gable: "#F2EADA",
        spire: "#5B6C92",
        belfry: "#4A4842",
        glass: "#2B4A94",
        glassLight: "#4467B5",
        gold: "#B68D40",
        wood: "#6E4B2E",
        door: "#8E2424",
        doorRail: "#5E1414",
        lit: "#FFFDF6",
        litEdge: "#F4EBD6",
      }
    : {
        aisle: "#575146",
        nave: "#5E584D",
        tower: "#5A5449",
        gable: "#625B50",
        spire: "#3F4E73",
        belfry: "#232220",
        glass: "#4A6FC4",
        glassLight: "#6A8BD6",
        gold: "#C9A24E",
        wood: "#5A3F28",
        door: "#A93B47",
        doorRail: "#6F1E27",
        lit: "#FBF8F1",
        litEdge: "#E9E1CF",
      };
}

/** How strongly each colour is laid on (the glass a little translucent, as lit from inside). */
export function fillOpacity(role: FillRole): number {
  return role === "glass" || role === "glassLight" ? 0.88 : role === "belfry" ? 0.55 : 1;
}

/**
 * Where a point of the drawing (its own units) lands in a drawing `width` points wide (the
 * box starts at y = −4: see CATHEDRAL_VIEWBOX).
 */
export function cathedralPoint(width: number, x: number, y: number): { x: number; y: number } {
  const k = width / 260;
  return { x: x * k, y: (y + 4) * k };
}
