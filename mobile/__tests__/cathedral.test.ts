import fs from "node:fs";
import path from "node:path";

import {
  CATHEDRAL,
  CATHEDRAL_ASPECT,
  CATHEDRAL_FILLS,
  CATHEDRAL_VIEWBOX,
  DOORWAY,
  cathedralColor,
  cathedralColors,
  cathedralOpacity,
  cathedralPoint,
  fillOpacity,
  isDoorSeam,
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

describe("the landing's cathedral, in layers (1.2)", () => {
  const paths = CATHEDRAL.flatMap((e) => (e.el === "g" ? (e.children ?? []) : [e])).map((e) =>
    String(e.a.d ?? ""),
  );

  it("the line art stays the drawing: only the doors' seam moves, onto the two leaves", () => {
    expect(CATHEDRAL.filter(isDoorSeam)).toHaveLength(1);
    expect(CATHEDRAL.filter((e) => !isDoorSeam(e))).toHaveLength(CATHEDRAL.length - 1);
  });

  it("the doorway is the source's inner arch, closed by two leaves that meet at the seam", () => {
    expect(paths).toContain(DOORWAY.opening.replace(/ Z$/, ""));
    const { left, right } = DOORWAY;
    expect([left.x, left.x + left.width, right.x, right.x + right.width]).toEqual([
      121, 130, 130, 139,
    ]);
    for (const leaf of [left, right]) {
      expect([leaf.y, leaf.y + leaf.height]).toEqual([84, 130]);
      // Each leaf is a closed shape inside the opening's box.
      expect(leaf.d.endsWith("Z")).toBe(true);
    }
    // The straight part the zoom fills the screen with: x 121–139, y 100 to the ground.
    expect(DOORWAY.straight).toEqual({ width: 139 - 121, height: 130 - 100 });
    expect(DOORWAY.centre).toEqual({ x: 130, y: (100 + 130) / 2 });
  });

  it("the colour follows the source's outlines: the side portals and the rose's three rings", () => {
    const fillPaths = CATHEDRAL_FILLS.map((f) => String(f.a.d ?? ""));
    for (const portal of ["M90 130 L90 110", "M156 130 L156 110"]) {
      const source = paths.find((d) => d.startsWith(portal))!;
      expect(fillPaths).toContain(`${source} Z`);
    }
    const rings = CATHEDRAL_FILLS.filter((f) => f.el === "circle").map((f) => [f.a.r, f.role]);
    expect(rings).toEqual([
      [10, "glass"],
      [7, "glassLight"],
      [3.5, "gold"],
    ]);
    // Everything painted stands inside the drawing's box.
    for (const f of CATHEDRAL_FILLS.filter((x) => x.el === "rect")) {
      const { x, y, width, height } = f.a as Record<string, number>;
      expect(x! >= 0 && x! + width! <= 260 && y! >= -4 && y! + height! <= 140).toBe(true);
    }
  });

  it("every role has a colour in both themes, the doors red and the inside ivory", () => {
    for (const scheme of ["light", "dark"] as const) {
      const c = cathedralColors(scheme);
      for (const f of CATHEDRAL_FILLS) expect(c[f.role]).toMatch(/^#[0-9A-F]{6}$/);
      expect([c.door, c.doorRail, c.lit, c.litEdge].every((x) => /^#[0-9A-F]{6}$/.test(x))).toBe(
        true,
      );
    }
    expect(cathedralColors("light").lit).toBe("#FFFDF6");
    expect([
      fillOpacity("glass"),
      fillOpacity("glassLight"),
      fillOpacity("belfry"),
      fillOpacity("nave"),
    ]).toEqual([0.88, 0.88, 0.55, 1]);
  });

  it("a point of the drawing, on screen (the box starts at y = -4)", () => {
    expect(CATHEDRAL_ASPECT).toBeCloseTo(144 / 260);
    expect(cathedralPoint(260, 121, 84)).toEqual({ x: 121, y: 88 });
    expect(cathedralPoint(520, 130, -4)).toEqual({ x: 260, y: 0 });
  });
});

describe("the cathedral is drawn only on the landing (1.2, L3)", () => {
  const ROOT = path.join(__dirname, "..");
  function sources(dir: string): string[] {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) return sources(full);
      return /\.(ts|tsx)$/.test(e.name) ? [full] : [];
    });
  }
  const imports = (file: string) =>
    [
      ...fs.readFileSync(file, "utf8").matchAll(/(?:from|import|require\()\s*["']([^"']+)["']/g),
    ].map((m) => m[1]!);
  const files = [...sources(path.join(ROOT, "src")), ...sources(path.join(ROOT, "app"))].map((f) =>
    path.relative(ROOT, f),
  );

  it("only the landing's own files import the drawing (Cathedral, cathedralArt, the SVG)", () => {
    const drawing = /(^|\/)(Cathedral|cathedralArt)$|augustine-cathedral/;
    const outside = files.filter(
      (f) =>
        !f.startsWith(`src${path.sep}onboarding${path.sep}`) &&
        imports(path.join(ROOT, f)).some((i) => drawing.test(i)),
    );
    expect(outside).toEqual([]);
  });

  it("only the landing route opens the Landing (no cathedral in Profile or anywhere else)", () => {
    const opening = files.filter(
      (f) =>
        !f.startsWith(`src${path.sep}onboarding${path.sep}`) &&
        imports(path.join(ROOT, f)).some((i) => /(^|\/)onboarding\/Landing$/.test(i)),
    );
    expect(opening).toEqual([path.join("app", "landing.tsx")]);
  });
});
