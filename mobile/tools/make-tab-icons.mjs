// The iOS tab bar's icons (DESIGN-1.1 §2.5; 1.2's four tabs): template PNGs drawn from the app's
// own line icons, so the native tab bar and the Android bar and rail (src/components/Icon.tsx)
// show the same four drawings: an open book (Explore), the parish church (My Parish), a
// bookmark (My Content) and the profile. There is no SF Symbol for a church, so all are ours.
//
//   node tools/make-tab-icons.mjs            writes assets/tab-icons/<name>.png, @2x, @3x
//   node tools/make-tab-icons.mjs --check    renders into memory and compares (exit 1 on a change)
//
// Sources: assets/tab-icons/<name>.svg (Icon.tsx's path data on its 24-unit grid, a 25 pt
// canvas, the stroke widened to 1.75 px at @1x for the tab bar). Black on transparent: iOS
// tints a template image with the tab bar's colours, light and dark.
import { Buffer } from "node:buffer";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import sharp from "sharp";

const NAMES = ["book", "parish", "bookmark", "profile"];
const CANVAS_PT = 25;
const SCALES = [1, 2, 3];

const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "assets", "tab-icons");
const check = process.argv.includes("--check");

async function render(svg, scale) {
  const px = CANVAS_PT * scale;
  // The drawing keeps its 24-unit grid; only the canvas grows, so every scale is the same icon.
  const sized = svg
    .replace(/width="\d+"/, `width="${px}"`)
    .replace(/height="\d+"/, `height="${px}"`);
  return sharp(Buffer.from(sized), { density: 72 })
    .resize(px, px)
    .png({ compressionLevel: 9, palette: false })
    .toBuffer();
}

async function pixels(png) {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, info };
}

let changed = 0;
for (const name of NAMES) {
  const svg = readFileSync(join(dir, `${name}.svg`), "utf8");
  for (const scale of SCALES) {
    const file = join(dir, `${name}${scale === 1 ? "" : `@${scale}x`}.png`);
    const png = await render(svg, scale);
    if (!check) {
      writeFileSync(file, png);
      console.log(`wrote ${file.slice(dir.length + 1)} (${CANVAS_PT * scale} px)`);
      continue;
    }
    // Compare pixels, not bytes (encoders differ): every channel within 2.
    let same = false;
    try {
      const [a, b] = await Promise.all([pixels(png), pixels(readFileSync(file))]);
      same =
        a.info.width === b.info.width &&
        a.info.height === b.info.height &&
        a.data.every((v, i) => Math.abs(v - b.data[i]) <= 2);
    } catch {
      same = false;
    }
    if (!same) {
      changed++;
      console.error(`differs: ${file.slice(dir.length + 1)}`);
    }
  }
}
if (check) {
  if (changed) {
    console.error(
      `${changed} tab icon(s) differ from their SVG: run node tools/make-tab-icons.mjs`,
    );
    process.exit(1);
  }
  console.log("tab icons match their SVG sources");
}
