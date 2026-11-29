/** WCAG 2.x relative luminance and contrast ratio, for tests and runtime checks. */
function channel(c: number): number {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

/** Parses #RGB, #RRGGBB or rgba(r,g,b,a); an alpha colour is composited over `over`. */
export function parseColor(
  input: string,
  over?: [number, number, number],
): [number, number, number] {
  const hex = input.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) {
    const h = hex[1].length === 3 ? hex[1].replace(/(.)/g, "$1$1") : hex[1];
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
  }
  const rgba = input.match(/^rgba?\(([^)]+)\)$/i);
  if (rgba) {
    const [r, g, b, a = 1] = rgba[1].split(",").map((v) => parseFloat(v));
    const base = over ?? [255, 255, 255];
    return [r, g, b].map((v, i) => Math.round(v * a + base[i] * (1 - a))) as [
      number,
      number,
      number,
    ];
  }
  throw new Error(`unparsable colour ${input}`);
}

export function luminance(rgb: [number, number, number]): number {
  const [r, g, b] = rgb.map(channel);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(fg: string, bg: string): number {
  const bgRgb = parseColor(bg);
  const a = luminance(parseColor(fg, bgRgb));
  const b = luminance(bgRgb);
  const [hi, lo] = a > b ? [a, b] : [b, a];
  return (hi + 0.05) / (lo + 0.05);
}

/** The ink to write on a swatch (liturgical colour labels drawn on the colour). */
export function readableInk(bg: string): "#111111" | "#FFFFFF" {
  return contrastRatio("#111111", bg) >= contrastRatio("#FFFFFF", bg) ? "#111111" : "#FFFFFF";
}
