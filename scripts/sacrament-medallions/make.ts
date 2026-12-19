/**
 * Cuts the owner's nine sacrament drawings (owner-sheet-3x3.webp, beside this file: black
 * ground, three rows of three) into the website's medallions, in public/sacrament-medallions.
 *
 *   npx tsx scripts/sacrament-medallions/make.ts [sheet] [out-dir]
 *
 * The drawings do not sit in a grid: a wing or a book reaches into its neighbour's square,
 * so a fixed crop would carry pieces of the next drawing. Each drawing is cut by its own
 * mask instead, the method the app's icons use (v1.5 sacraments map, §1.4):
 *
 * 1. Ground is every dark pixel (no channel above 2) joined to the sheet's edge, and every
 *    enclosed dark patch of 500 pixels or more (the rings' insides, the collar's opening).
 * 2. Everything else falls into connected pieces, and each piece goes to the drawing whose
 *    centre is nearest to its own.
 * 3. A drawing's square is 528 pixels around its centre (Confirmation's wings, the widest,
 *    fit with a margin), with every pixel that is not its own made black. Every drawing has
 *    the same scale, so they keep their sizes relative to each other.
 *
 * The drawings stay exactly as drawn, on black: the page rounds the square into a medallion
 * and draws the thin gold ring (#B68D40) itself (SacramentMedallion.tsx). The widths written
 * (MEDALLION_WIDTHS) serve the 24px line under a member's name, on any screen and at any
 * text size up to 200%.
 */
import { mkdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import sharp from "sharp";

import {
  MEDALLION_NAMES,
  MEDALLION_WIDTHS,
  type MedallionName,
} from "../../src/lib/sacraments/medallions";

/** Each drawing's centre on the 1254-pixel sheet: the middle of its smallest enclosing circle. */
const CENTRES: Record<MedallionName, readonly [number, number]> = {
  baptism: [208, 207],
  confirmation: [627, 164],
  eucharist: [1043, 202],
  confession: [209, 614],
  anointing: [606, 642],
  matrimony: [1045, 606],
  deacon: [218, 1008],
  priest: [626, 1049],
  bishop: [1032, 1034],
};

/** The darkest a pixel of a drawing can be: anything at or under this may be ground. */
const GROUND_AT_MOST = 2;
/** An enclosed dark patch this large is ground seen through the drawing, not a shadow in it. */
const HOLE_AT_LEAST = 500;
/** The side of each drawing's square on the sheet. */
const SIDE = 528;

const here = path.dirname(fileURLToPath(import.meta.url));
const sheetPath = process.argv[2] ?? path.join(here, "owner-sheet-3x3.webp");
const outDir = process.argv[3] ?? path.join(here, "..", "..", "public", "sacrament-medallions");

async function main() {
  const { data, info } = await sharp(sheetPath)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width: W, height: H, channels } = info;
  const N = W * H;
  const brightest = (i: number) =>
    Math.max(data[i * channels]!, data[i * channels + 1]!, data[i * channels + 2]!);
  const neighbours = (j: number): number[] => {
    const x = j % W;
    const y = (j - x) / W;
    const out: number[] = [];
    if (x < W - 1) out.push(j + 1);
    if (x > 0) out.push(j - 1);
    if (y < H - 1) out.push(j + W);
    if (y > 0) out.push(j - W);
    return out;
  };

  // 1. The ground.
  const ground = new Uint8Array(N);
  const seen = new Uint8Array(N);
  const queue = new Int32Array(N);
  for (let start = 0; start < N; start++) {
    if (seen[start] || brightest(start) > GROUND_AT_MOST) continue;
    let head = 0;
    let tail = 0;
    queue[tail++] = start;
    seen[start] = 1;
    let touchesEdge = false;
    while (head < tail) {
      const j = queue[head++]!;
      const x = j % W;
      const y = (j - x) / W;
      if (x === 0 || y === 0 || x === W - 1 || y === H - 1) touchesEdge = true;
      for (const n of neighbours(j)) {
        if (!seen[n] && brightest(n) <= GROUND_AT_MOST) {
          seen[n] = 1;
          queue[tail++] = n;
        }
      }
    }
    if (touchesEdge || tail >= HOLE_AT_LEAST) {
      for (let k = 0; k < tail; k++) ground[queue[k]!] = 1;
    }
  }

  // 2. Each piece of drawing to the nearest centre.
  const names = MEDALLION_NAMES;
  const owner = new Int8Array(N).fill(-1);
  const taken = new Uint8Array(N);
  for (let start = 0; start < N; start++) {
    if (taken[start] || ground[start]) continue;
    let head = 0;
    let tail = 0;
    queue[tail++] = start;
    taken[start] = 1;
    let sumX = 0;
    let sumY = 0;
    while (head < tail) {
      const j = queue[head++]!;
      const x = j % W;
      sumX += x;
      sumY += (j - x) / W;
      for (const n of neighbours(j)) {
        if (!taken[n] && !ground[n]) {
          taken[n] = 1;
          queue[tail++] = n;
        }
      }
    }
    const cx = sumX / tail;
    const cy = sumY / tail;
    let best = 0;
    let bestDistance = Infinity;
    names.forEach((name, k) => {
      const [x, y] = CENTRES[name];
      const distance = Math.hypot(x - cx, y - cy);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = k;
      }
    });
    for (let k = 0; k < tail; k++) owner[queue[k]!] = best;
  }

  // 3. Each drawing's square, on black, at every width.
  mkdirSync(outDir, { recursive: true });
  let total = 0;
  for (const [k, name] of names.entries()) {
    const [cx, cy] = CENTRES[name];
    const square = Buffer.alloc(SIDE * SIDE * 3);
    const left = cx - SIDE / 2;
    const top = cy - SIDE / 2;
    for (let y = 0; y < SIDE; y++) {
      const sy = top + y;
      if (sy < 0 || sy >= H) continue;
      for (let x = 0; x < SIDE; x++) {
        const sx = left + x;
        if (sx < 0 || sx >= W) continue;
        const i = sy * W + sx;
        if (owner[i] !== k) continue;
        const o = (y * SIDE + x) * 3;
        square[o] = data[i * channels]!;
        square[o + 1] = data[i * channels + 1]!;
        square[o + 2] = data[i * channels + 2]!;
      }
    }
    for (const width of MEDALLION_WIDTHS) {
      const file = path.join(outDir, `${name}-${width}.webp`);
      await sharp(square, { raw: { width: SIDE, height: SIDE, channels: 3 } })
        .resize(width, width, { kernel: "lanczos3" })
        // Lossless keeps the thin gold, red and purple lines as drawn: lossy WebP keeps
        // colour at half the resolution (4:2:0), which smears them at these sizes.
        .webp({ lossless: true, effort: 6 })
        .toFile(file);
      total += statSync(file).size;
    }
  }
  console.log(`${names.length} medallions, ${MEDALLION_WIDTHS.join("/")} px: ${total} bytes`);
}

void main();
