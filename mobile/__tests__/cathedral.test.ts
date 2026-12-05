import fs from "node:fs";
import path from "node:path";

import {
  CATHEDRAL,
  CATHEDRAL_VIEWBOX,
  cathedralColor,
  cathedralOpacity,
  type CathedralElement,
} from "@/onboarding/cathedralArt";
import { dark, light } from "@/theme/tokens";

/** The Augustine Journal's drawing, as copied (assets/art/augustine-cathedral.svg). */
type SvgElement = { name: string; attrs: Record<string, string>; children: SvgElement[] };

function parseSvg(file: string): { root: Record<string, string>; elements: SvgElement[] } {
  const text = fs.readFileSync(file, "utf8").replace(/<!--[\s\S]*?-->/g, "");
  const tag = /<(\/?)([a-z]+)([^>]*?)(\/?)>/g;
  const attr = /([A-Za-z0-9:-]+)="([^"]*)"/g;
  const top: SvgElement[] = [];
  const stack: SvgElement[][] = [top];
  let root: Record<string, string> = {};
  let m: RegExpExecArray | null;
  while ((m = tag.exec(text))) {
    const [, close, name, rest, selfClosing] = m;
    const attrs: Record<string, string> = {};
    let a: RegExpExecArray | null;
    while ((a = attr.exec(rest!))) attrs[a[1]!] = a[2]!;
    if (name === "svg") {
      if (!close) root = attrs;
      continue;
    }
    if (close) {
      stack.pop();
      continue;
    }
    const el: SvgElement = { name: name!, attrs, children: [] };
    stack[stack.length - 1]!.push(el);
    if (!selfClosing) stack.push(el.children);
  }
  return { root, elements: top };
}

const SVG = parseSvg(path.join(__dirname, "../assets/art/augustine-cathedral.svg"));
const count = (list: readonly { children?: readonly unknown[] }[]): number =>
  list.reduce((n, e) => n + 1 + count((e.children ?? []) as { children?: unknown[] }[]), 0);
const camel = (k: string) => k.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
const NUMERIC = /^(x1|y1|x2|y2|x|y|width|height|rx|ry|cx|cy|r|stroke-width)$/;

/** What the transcription must hold for one source element. */
function expected(el: SvgElement): { o: number; a: Record<string, string | number> } {
  const a: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(el.attrs)) {
    if (k === "opacity") continue;
    if (k === "stroke") {
      // Every stroke in the source is the theme's colour.
      expect(v).toBe("currentColor");
      continue;
    }
    if (k === "fill" && v === "none") continue;
    a[camel(k)] = NUMERIC.test(k) ? Number(v) : v;
  }
  return { o: el.attrs.opacity === undefined ? 1 : Number(el.attrs.opacity), a };
}

describe("the Augustine Journal's cathedral, transcribed", () => {
  it("is the source drawing (viewBox 0 0 260 140, every stroke currentColor)", () => {
    expect(SVG.root.viewBox).toBe("0 0 260 140");
    expect(SVG.root.fill).toBe("none");
    expect(count(SVG.elements)).toBe(101);
  });

  it("has every element of the SVG, in order, with the same geometry", () => {
    expect(count(CATHEDRAL)).toBe(count(SVG.elements));
    const walk = (source: SvgElement[], ours: readonly CathedralElement[]) => {
      expect(ours).toHaveLength(source.length);
      source.forEach((el, i) => {
        const mine = ours[i]!;
        expect(mine.el).toBe(el.name);
        expect({ o: mine.o, a: mine.a }).toEqual(expected(el));
        walk(el.children, mine.children ?? []);
      });
    };
    walk(SVG.elements, CATHEDRAL);
  });

  it("the drawing's box holds the central finial (y = -2)", () => {
    expect(CATHEDRAL_VIEWBOX).toBe("0 -4 260 144");
  });

  it("the crosses are the three finials and the door's cross, and nothing else", () => {
    const crosses = CATHEDRAL.filter((e) => e.role === "cross").map((e) =>
      [e.a.x1, e.a.y1, e.a.x2, e.a.y2].join(","),
    );
    expect(crosses.sort()).toEqual(
      [
        "130,-2,130,8",
        "125.5,2.5,134.5,2.5",
        "60,5,60,12",
        "57,8,63,8",
        "200,5,200,12",
        "197,8,203,8",
        "130,78,130,82",
        "128.5,80,131.5,80",
      ].sort(),
    );
  });
});

describe("in Via Fidei's colours (DESIGN-1.1 §3.4)", () => {
  const lines = CATHEDRAL.filter((e) => e.el !== "g" && e.role === "line" && !e.a.fill);
  const crosses = CATHEDRAL.filter((e) => e.role === "cross");
  const bell = CATHEDRAL.find((e) => e.el === "g")!;
  const ellipse = CATHEDRAL.find((e) => e.el === "ellipse")!;
  const rose = CATHEDRAL.find((e) => e.el === "circle" && e.a.fill === "currentColor")!;

  it("lines: ink at min(0.55, o x 1.25); in dark, ivory at min(0.50, o x 1.10)", () => {
    expect(lines.length).toBeGreaterThan(80);
    for (const e of lines) {
      expect(cathedralOpacity(e, "light")).toBeCloseTo(Math.min(0.55, e.o * 1.25), 10);
      expect(cathedralOpacity(e, "dark")).toBeCloseTo(Math.min(0.5, e.o * 1.1), 10);
      expect(cathedralColor(e.role, "light", light)).toBe("#111111");
      expect(cathedralColor(e.role, "dark", dark)).toBe("#ECE8DF");
    }
  });

  it("the welcome's large drawing: ink at min(0.65, o x 1.5) in light; dark and the crosses unchanged", () => {
    for (const e of lines) {
      expect(cathedralOpacity(e, "light", false, true)).toBeCloseTo(Math.min(0.65, e.o * 1.5), 10);
      expect(cathedralOpacity(e, "dark", false, true)).toBeCloseTo(Math.min(0.5, e.o * 1.1), 10);
      expect(cathedralOpacity(e, "light", false, true)).toBeGreaterThanOrEqual(
        cathedralOpacity(e, "light"),
      );
    }
    for (const e of crosses) {
      expect(cathedralOpacity(e, "light", false, true)).toBe(cathedralOpacity(e, "light"));
    }
  });

  it("crosses: the accent blue at min(0.85, o x 2.0); in dark, the link blue at min(0.85, o x 1.9)", () => {
    for (const e of crosses) {
      expect(cathedralOpacity(e, "light")).toBeCloseTo(Math.min(0.85, e.o * 2), 10);
      expect(cathedralOpacity(e, "dark")).toBeCloseTo(Math.min(0.85, e.o * 1.9), 10);
      expect(cathedralColor("cross", "light", light)).toBe("#1F3A8A");
      expect(cathedralColor("cross", "dark", dark)).toBe("#A9C1F2");
    }
    // The table's worked values.
    expect(crosses.map((e) => cathedralOpacity(e, "light")).sort()).toEqual(
      [0.24, 0.24, 0.64, 0.64, 0.64, 0.64, 0.8, 0.8].map((v) => expect.closeTo(v, 10)).sort(),
    );
  });

  it("the ground's shadow, the rose's centre and the bell", () => {
    expect([ellipse.o, rose.o, bell.o]).toEqual([0.04, 0.1, 0.28]);
    expect([cathedralOpacity(ellipse, "light"), cathedralOpacity(ellipse, "dark")]).toEqual([
      0.05, 0.045,
    ]);
    expect([cathedralOpacity(rose, "light"), cathedralOpacity(rose, "dark")]).toEqual([
      0.125, 0.11,
    ]);
    expect([cathedralOpacity(bell, "light"), cathedralOpacity(bell, "dark")]).toEqual([0.35, 0.31]);
    // The bell's own strokes keep their source opacity (the inner 0.5 too).
    expect(bell.children!.map((c) => cathedralOpacity(c, "light", true))).toEqual([
      1, 1, 1, 1, 0.5, 1,
    ]);
  });
});
