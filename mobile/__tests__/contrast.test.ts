import { contrastRatio, readableInk } from "@/theme/contrast";
import { dark, light, liturgical, type Palette } from "@/theme/tokens";

const GROUNDS: (keyof Palette)[] = [
  "paper",
  "paperWarm",
  "surfaceCard",
  "surfaceInput",
  "surfacePressed",
];
const TEXT: (keyof Palette)[] = ["ink", "inkSoft", "inkFaint", "link", "errorText", "response"];

describe.each([
  ["light", light],
  ["dark", dark],
])("%s palette", (_name, p) => {
  it.each(TEXT.flatMap((t) => GROUNDS.map((g) => [t, g] as const)))(
    "%s on %s is at least 4.5:1",
    (t, g) => {
      expect(contrastRatio(p[t] as string, p[g] as string)).toBeGreaterThanOrEqual(4.5);
    },
  );

  it("text on the action colour is at least 4.5:1", () => {
    expect(contrastRatio(p.onAccent, p.accent)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(p.onAccent, p.accentPressed)).toBeGreaterThanOrEqual(4.5);
  });

  it("control edges and the focus ring are at least 3:1 on the paper", () => {
    expect(contrastRatio(p.ruleControl, p.paper)).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(p.focusRing, p.paper)).toBeGreaterThanOrEqual(3);
  });

  it("a selected (blue) control stands out from the paper by 3:1, with the light edge in dark", () => {
    const edge = p.accentEdge ?? p.accent;
    expect(contrastRatio(edge, p.paper)).toBeGreaterThanOrEqual(3);
  });
});

it("the website's exact core colours are kept", () => {
  expect(light.paper).toBe("#FBF8F1");
  expect(light.ink).toBe("#111111");
  expect(light.accent).toBe("#1F3A8A");
  expect(light.destructive).toBe("#8B1A1A");
  expect(dark.accentEdge).toBe("#A9C1F2");
});

it("a readable ink exists for every liturgical swatch", () => {
  for (const c of Object.values(liturgical)) {
    expect(contrastRatio(readableInk(c), c)).toBeGreaterThanOrEqual(4.5);
  }
});
