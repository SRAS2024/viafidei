import fs from "node:fs";
import path from "node:path";

import { PICTURE_FEATHER } from "@/onboarding/Cathedral";
import {
  CATHEDRAL_ASPECT,
  colourWindow,
  DOOR_LIGHT,
  DOOR_SWING_DEG,
  DOORS,
  DRAWING,
  DRAWING_FILE,
  LEAVES,
  PICTURE,
  drawingInk,
  stageGeometry,
} from "@/onboarding/cathedralArt";
import { dark, light } from "@/theme/tokens";

const ROOT = path.join(__dirname, "..");
const ASSETS = path.join(ROOT, "assets", "onboarding");
const JPEG = path.join(ASSETS, "cathedral.jpg");
const SKETCH = path.join(ASSETS, "cathedral-sketch.png");
const SCRIPT = path.join(ROOT, "tools", "make-cathedral-sketch.py");

/** A PNG's header (IHDR) and its chunks, read from the file. */
function readPng(file: string) {
  const b = fs.readFileSync(file);
  expect([...b.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const chunks: Record<string, Buffer> = {};
  for (let i = 8; i < b.length;) {
    const length = b.readUInt32BE(i);
    const name = b.toString("ascii", i + 4, i + 8);
    chunks[name] ??= b.subarray(i + 8, i + 8 + length);
    i += 12 + length;
  }
  const ihdr = chunks.IHDR!;
  return {
    width: ihdr.readUInt32BE(0),
    height: ihdr.readUInt32BE(4),
    colourType: ihdr[9],
    chunks,
  };
}

/** A JPEG's frame (its first start-of-frame marker): size and each component's sampling. */
function readJpeg(file: string) {
  const b = fs.readFileSync(file);
  expect([b[0], b[1]]).toEqual([0xff, 0xd8]);
  for (let i = 2; i < b.length;) {
    expect(b[i]).toBe(0xff);
    const marker = b[i + 1]!;
    const length = b.readUInt16BE(i + 2);
    const sof = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
    if (sof) {
      const components = b[i + 9]!;
      return {
        height: b.readUInt16BE(i + 5),
        width: b.readUInt16BE(i + 7),
        sampling: Array.from({ length: components }, (_, c) => b[i + 11 + 3 * c]!),
      };
    }
    i += 2 + length;
  }
  throw new Error("no frame");
}

/** A number assigned in the script, by name: `NAME = (a, b, ...)` or `NAME = a`. */
function scriptNumbers(name: string): number[] {
  const text = fs.readFileSync(SCRIPT, "utf8");
  const m = new RegExp(`^${name} = \\(?([0-9, ]+)\\)?`, "m").exec(text);
  expect(m).not.toBeNull();
  return m![1]!.split(",").map((n) => Number(n.trim()));
}

describe("the owner's cathedral: the two files (1.3, A1)", () => {
  it("the picture is his whole frame, 850 x 1850, a JPEG without chroma subsampling", () => {
    const jpeg = readJpeg(JPEG);
    expect({ width: jpeg.width, height: jpeg.height }).toEqual(PICTURE);
    // Three components, each sampled 1x1: the zoom magnifies the picture, its edges must hold.
    expect(jpeg.sampling).toEqual([0x11, 0x11, 0x11]);
  });

  it("the drawing is the building and its stairs, 1.5 x its part of the picture, in 64 steps of black", () => {
    const png = readPng(SKETCH);
    expect({ width: png.width, height: png.height }).toEqual(DRAWING_FILE);
    expect(DRAWING_FILE.width).toBe(DRAWING.width * 1.5);
    expect(DRAWING_FILE.height).toBe(DRAWING.height * 1.5);
    // A palette PNG: 64 entries, every one black, from no ink to full ink.
    expect(png.colourType).toBe(3);
    const palette = png.chunks.PLTE!;
    expect(palette.length).toBe(64 * 3);
    expect([...palette].every((v) => v === 0)).toBe(true);
    const opacity = [...png.chunks.tRNS!];
    expect(opacity).toHaveLength(64);
    expect(opacity[0]).toBe(0);
    expect(opacity[63]).toBe(255);
    opacity.slice(1).forEach((v, i) => expect(v).toBeGreaterThan(opacity[i]!));
  });

  it("the drawing's part lies inside the picture (no sky, no cobbles); its shape is the stage's", () => {
    expect(DRAWING.x).toBe(0);
    expect(DRAWING.width).toBe(PICTURE.width);
    expect(DRAWING.y).toBeGreaterThan(0);
    expect(DRAWING.y + DRAWING.height).toBeLessThan(PICTURE.height);
    expect(CATHEDRAL_ASPECT).toBeCloseTo(1240 / 850, 10);
  });

  it("both files stay small enough to ship in the app (under 1 MB together)", () => {
    const jpeg = fs.statSync(JPEG).size;
    const png = fs.statSync(SKETCH).size;
    expect(jpeg).toBeLessThan(480_000);
    expect(png).toBeLessThan(520_000);
    expect(jpeg + png).toBeLessThan(1_000_000);
  });

  it("the script that made them uses the same numbers as the app", () => {
    expect(scriptNumbers("PICTURE")).toEqual([PICTURE.width, PICTURE.height]);
    expect(scriptNumbers("CROP")).toEqual([
      DRAWING.x,
      DRAWING.y,
      DRAWING.x + DRAWING.width,
      DRAWING.y + DRAWING.height,
    ]);
    expect(scriptNumbers("DOOR")).toEqual([
      DOORS.x,
      DOORS.y,
      DOORS.x + DOORS.width,
      DOORS.y + DOORS.height,
    ]);
    expect(scriptNumbers("OUT_W, OUT_H")).toEqual([DRAWING_FILE.width, DRAWING_FILE.height]);
    expect(scriptNumbers("LEVELS")).toEqual([64]);
  });

  it("the asset notes say where the files come from", () => {
    const notes = fs.readFileSync(path.join(ASSETS, "README.md"), "utf8");
    expect(notes).toMatch(/tools\/make-cathedral-sketch\.py/);
    expect(notes).toMatch(/owner's own picture/);
  });
});

describe("the doors and the stage", () => {
  it("the main doors lie inside the drawing: two leaves that meet at the seam, hinged at their outer edges", () => {
    expect(DOORS.x).toBeGreaterThan(DRAWING.x);
    expect(DOORS.x + DOORS.width).toBeLessThan(DRAWING.x + DRAWING.width);
    expect(DOORS.y).toBeGreaterThan(DRAWING.y);
    expect(DOORS.y + DOORS.height).toBeLessThan(DRAWING.y + DRAWING.height);
    // Near the middle of the picture (the main portal stands a little right of it: x 451 of
    // 850), the seam in the middle of the doors.
    expect(Math.abs(DOORS.x + DOORS.width / 2 - PICTURE.width / 2)).toBeLessThan(
      0.05 * PICTURE.width,
    );
    expect(Math.abs(DOORS.seam - (DOORS.x + DOORS.width / 2))).toBeLessThanOrEqual(2);
    const { left, right } = LEAVES;
    expect([left.x, left.x + left.width, right.x, right.x + right.width]).toEqual([
      DOORS.x,
      DOORS.seam,
      DOORS.seam,
      DOORS.x + DOORS.width,
    ]);
    expect([left.hinge, right.hinge]).toEqual(["left", "right"]);
    // An inward swing that turns each leaf nearly edge-on, never past it.
    expect(DOOR_SWING_DEG).toBeGreaterThanOrEqual(70);
    expect(DOOR_SWING_DEG).toBeLessThan(90);
  });

  it("at any width the picture, the doors and the leaves register with the drawing", () => {
    for (const width of [140, 251, 257, 328, 358, 485, 560]) {
      const g = stageGeometry(width);
      const k = width / 850;
      expect(g.k).toBeCloseTo(k, 10);
      expect(g.width).toBe(width);
      expect(g.height).toBe(Math.round(width * CATHEDRAL_ASPECT));
      // The whole picture, the drawing's part exactly over the drawing: the sky above it, the
      // cobbles below.
      expect(g.picture.x).toBeCloseTo(0, 10);
      expect(g.picture.y).toBeCloseTo(-DRAWING.y * k, 10);
      expect(g.picture.width).toBeCloseTo(width, 10);
      expect(g.picture.height).toBeCloseTo(PICTURE.height * k, 10);
      expect(g.picture.y + g.picture.height).toBeGreaterThan(g.height);
      // The doors, and the two leaves that close them, on the picture.
      expect(g.doors).toEqual({
        x: DOORS.x * k,
        y: DOORS.y * k,
        width: DOORS.width * k,
        height: DOORS.height * k,
      });
      expect(g.leaves.left.x).toBeCloseTo(g.doors.x, 10);
      expect(g.leaves.left.x + g.leaves.left.width).toBeCloseTo(g.leaves.right.x, 10);
      expect(g.leaves.right.x + g.leaves.right.width).toBeCloseTo(g.doors.x + g.doors.width, 10);
      for (const leaf of [g.leaves.left, g.leaves.right]) {
        expect([leaf.y, leaf.height]).toEqual([g.doors.y, g.doors.height]);
      }
      // The doors' middle, in the stage's own points (where the light blooms from).
      expect(g.doorCentre.x).toBeCloseTo(g.picture.x + g.doors.x + g.doors.width / 2, 10);
      expect(g.doorCentre.y).toBeCloseTo(g.picture.y + g.doors.y + g.doors.height / 2, 10);
      expect(g.doorCentre.y).toBeGreaterThan(0);
      expect(g.doorCentre.y).toBeLessThan(g.height);
      // Seen from the street: the perspective is deeper than the doors are tall.
      expect(g.perspective).toBeGreaterThan(2 * g.doors.height);
    }
  });

  it("the colour comes in over the whole picture (the full entering) or only inside the drawing's own box (the gentle one, 1.3.1 A2.3)", () => {
    for (const width of [140, 251, 257, 328, 358, 485, 560]) {
      const g = stageGeometry(width);
      // The full entering: the whole frame, the sky above the drawing and the cobbles below
      // it, for the zoom to spread over the screen.
      expect(colourWindow(g, "picture")).toEqual(g.picture);
      // The gentle one (nothing zooms): exactly where the drawing rests, never above it (where
      // the lockup stands) nor below it (the buttons' place).
      const gentle = colourWindow(g, "drawing");
      expect(gentle).toEqual({ x: 0, y: 0, width, height: g.height });
      expect(gentle.y).toBeGreaterThan(g.picture.y);
      expect(gentle.y + gentle.height).toBeLessThan(g.picture.y + g.picture.height);
      // It still holds the doors, their light and the leaves (cut from the same picture).
      const doorsTop = g.picture.y + g.doors.y;
      expect(doorsTop).toBeGreaterThan(gentle.y);
      expect(doorsTop + g.doors.height).toBeLessThan(gentle.y + gentle.height);
    }
  });
});

describe("in Via Fidei's colours", () => {
  it("the drawing is the theme's ink on its paper, quiet in both themes", () => {
    expect(drawingInk("light", light)).toEqual({ color: light.ink, opacity: 0.88 });
    expect(drawingInk("dark", dark)).toEqual({ color: dark.inkSoft, opacity: 0.72 });
    expect([light.ink, dark.inkSoft]).toEqual(["#111111", "#ECE8DF"]);
  });

  it("the doors open onto warm light: gold at its edge, ivory at its heart (both themes)", () => {
    const luma = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    for (const c of Object.values(DOOR_LIGHT)) expect(c).toMatch(/^#[0-9A-F]{6}$/);
    expect(luma(DOOR_LIGHT.heart)).toBeGreaterThan(luma(DOOR_LIGHT.warm));
    expect(luma(DOOR_LIGHT.warm)).toBeGreaterThan(luma(DOOR_LIGHT.gold));
  });

  it("the picture's edges melt into the paper: wide feathers that never meet", () => {
    expect(PICTURE_FEATHER.side).toBeGreaterThanOrEqual(0.1);
    expect(2 * PICTURE_FEATHER.side).toBeLessThan(1);
    expect(PICTURE_FEATHER.top + PICTURE_FEATHER.bottom).toBeLessThan(1);
    // The doors stay clear of them: inside the unfeathered middle of the picture...
    expect(DOORS.x / PICTURE.width).toBeGreaterThan(PICTURE_FEATHER.side);
    expect((DOORS.x + DOORS.width) / PICTURE.width).toBeLessThan(1 - PICTURE_FEATHER.side);
    expect((DOORS.y + DOORS.height) / PICTURE.height).toBeLessThan(1 - PICTURE_FEATHER.bottom);
    // ...and of the drawing's own box, where the gentle entering's edges melt (1.3.1, A2.3).
    const x = (DOORS.x - DRAWING.x) / DRAWING.width;
    const y = (DOORS.y - DRAWING.y) / DRAWING.height;
    expect(x).toBeGreaterThan(PICTURE_FEATHER.side);
    expect(x + DOORS.width / DRAWING.width).toBeLessThan(1 - PICTURE_FEATHER.side);
    expect(y).toBeGreaterThan(PICTURE_FEATHER.top);
    expect(y + DOORS.height / DRAWING.height).toBeLessThan(1 - PICTURE_FEATHER.bottom);
  });
});

describe("the cathedral is drawn only on the landing (1.2, L3)", () => {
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

  it("only the landing's own files use the drawing (Cathedral, cathedralArt, the two files)", () => {
    const drawing = /(^|\/)(Cathedral|cathedralArt)$|assets\/onboarding\/cathedral/;
    const outside = files.filter(
      (f) =>
        !f.startsWith(`src${path.sep}onboarding${path.sep}`) &&
        imports(path.join(ROOT, f)).some((i) => drawing.test(i)),
    );
    expect(outside).toEqual([]);
    // Cathedral.tsx is the one file that loads the picture and the drawing.
    const loading = files.filter((f) =>
      imports(path.join(ROOT, f)).some((i) => /assets\/onboarding\/cathedral/.test(i)),
    );
    expect(loading).toEqual([path.join("src", "onboarding", "Cathedral.tsx")]);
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
