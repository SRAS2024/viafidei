#!/usr/bin/env tsx
/**
 * Draws the pictures that stand for the apps outside the website's own pages:
 *
 *   public/download/via-fidei-share-card.png     how etviafidei.com/download unfurls
 *   public/email/badges/<store>.<language>.png   the store badges in the emails, three times
 *                                                the size they are shown at
 *   src/lib/email/app-badge-widths.ts            how wide each badge is shown
 *
 *   npx tsx scripts/apps/draw-app-artwork.ts
 *
 * Everything comes from the site: the crucifix is public/crucifix-logo.png, the type is
 * src/app/_fonts, the words are the dictionaries', and the badges' marks are the website's
 * (components/apps/badge-glyphs.ts), so a change to any of them is drawn by running this
 * again. Korean and Chinese are set in the Mac's own faces. Uses Playwright's Chromium.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";

import { chromium } from "@playwright/test";

import { BADGE_GLYPHS } from "../../src/components/apps/badge-glyphs";
import { DICTIONARIES } from "../../src/lib/i18n/dictionaries";
import { SUPPORTED_LOCALES } from "../../src/lib/i18n/locales";

const ROOT = path.join(__dirname, "..", "..");
const PAPER = "#fbf8f1";
const INK = "#111111";

const dataUrl = (file: string, type: string) =>
  `data:${type};base64,${readFileSync(path.join(ROOT, file)).toString("base64")}`;

function fontFaces(): string {
  const face = (name: string, file: string, weight: string) =>
    `@font-face{font-family:"${name}";font-weight:${weight};src:url(${dataUrl(`src/app/_fonts/${file}`, "font/woff2")}) format("woff2");}`;
  return [
    face("Via Serif", "cormorant-garamond/latin.woff2", "300 700"),
    face("Via Sans", "inter/latin.woff2", "100 900"),
    face("Via Sans Ext", "inter/latin-ext.woff2", "100 900"),
    face("Via Sans Vietnamese", "inter/vietnamese.woff2", "100 900"),
  ].join("\n");
}

const SANS = `"Via Sans","Via Sans Ext","Via Sans Vietnamese"`;

function cardHtml(): string {
  return `<!doctype html><meta charset="utf-8"><style>${fontFaces()}*{margin:0}canvas{display:block}</style>
  <canvas width="1200" height="630"></canvas><img src="${dataUrl("public/crucifix-logo.png", "image/png")}" alt="" hidden>`;
}

/**
 * Draws the card in the page, lined up by the ink and not by the boxes: a letter's box is wider
 * than the letter, so boxes that line up leave edges that do not. "Via Fidei" and "The Way of
 * Faith" begin and end on the same two verticals, the margins at the left and the right are
 * equal, and the crucifix and the words share the card's middle (owner, 2026-12-31).
 */
async function drawCard({ paper, ink }: { paper: string; ink: string }): Promise<void> {
  const [width, height] = [1200, 630];
  const [crossHeight, gap, nameSize, lineGap] = [432, 64, 190, 130];
  const canvas = document.querySelector("canvas")!;
  const context = canvas.getContext("2d")!;
  const letters = (text: string, size: number, spacing = 0) => {
    context.font = `500 ${size}px "Via Serif"`;
    context.letterSpacing = `${spacing}px`;
    const box = context.measureText(text);
    return {
      left: -box.actualBoundingBoxLeft,
      width: box.actualBoundingBoxRight + box.actualBoundingBoxLeft,
      top: box.actualBoundingBoxAscent,
    };
  };
  await document.fonts.load(`500 ${nameSize}px "Via Serif"`);
  const cross = document.querySelector("img")!;
  await cross.decode();

  // The crucifix without the clear margin of its file.
  const probe = document.createElement("canvas");
  [probe.width, probe.height] = [cross.naturalWidth, cross.naturalHeight];
  const probed = probe.getContext("2d")!;
  probed.drawImage(cross, 0, 0);
  const { data } = probed.getImageData(0, 0, probe.width, probe.height);
  let [x0, y0, x1, y1] = [probe.width, probe.height, 0, 0];
  for (let y = 0; y < probe.height; y += 1)
    for (let x = 0; x < probe.width; x += 1)
      if (data[(y * probe.width + x) * 4 + 3]! > 40) {
        [x0, y0] = [Math.min(x0, x), Math.min(y0, y)];
        [x1, y1] = [Math.max(x1, x + 1), Math.max(y1, y + 1)];
      }
  const crossWidth = ((x1 - x0) * crossHeight) / (y1 - y0);

  const name = letters("Via Fidei", nameSize, -0.01 * nameSize);
  const waySize = (100 * name.width) / letters("The Way of Faith", 100).width;
  const start = (width - crossWidth - gap - name.width) / 2;
  const words = start + crossWidth + gap;
  // From the top of the V to the line "The Way of Faith" stands on.
  const capital = letters("V", nameSize).top;
  const first = (height - capital - lineGap) / 2 + capital;

  context.fillStyle = paper;
  context.fillRect(0, 0, width, height);
  context.imageSmoothingQuality = "high";
  const crossTop = (height - crossHeight) / 2;
  context.drawImage(cross, x0, y0, x1 - x0, y1 - y0, start, crossTop, crossWidth, crossHeight);
  context.fillStyle = ink;
  const write = (text: string, size: number, spacing: number, baseline: number) =>
    context.fillText(text, words - letters(text, size, spacing).left, baseline);
  write("Via Fidei", nameSize, -0.01 * nameSize, first);
  write("The Way of Faith", waySize, 0, first + lineGap);
}

const STORES = [
  { store: "ios", name: "App Store", lead: "appBadges.appStoreLead" },
  { store: "android", name: "Google Play", lead: "appBadges.googlePlayLead" },
] as const;

/**
 * Every badge on one page, a little smaller than the website's (globals.css, .vf-app-badge),
 * so that the two stand side by side on a phone in an email's narrower column.
 */
function badgesHtml(): string {
  const badges = SUPPORTED_LOCALES.flatMap((locale) =>
    STORES.map(
      ({ store, name, lead }) =>
        `<p><span class="badge" id="${store}-${locale}" lang="${locale === "zh" ? "zh-Hans" : locale}"><svg viewBox="${BADGE_GLYPHS[store].viewBox}"><path d="${BADGE_GLYPHS[store].path}" fill="${INK}"/></svg><span><i>${DICTIONARIES[locale]![lead]}</i><b>${name}</b></span></span></p>`,
    ),
  );
  return `<!doctype html><meta charset="utf-8"><style>${fontFaces()}
  *{margin:0;box-sizing:border-box}
  p{margin:4px}
  .badge{display:inline-flex;align-items:center;gap:8px;min-width:132px;height:40px;padding:0 12px 1px 11px;
    border:1px solid ${INK};border-radius:7px;background:${PAPER};color:${INK};-webkit-font-smoothing:antialiased}
  svg{flex:none;width:18px;height:19px}
  span span{display:flex;flex-direction:column}
  i{font:400 12px/13px ${SANS},"Apple SD Gothic Neo","PingFang SC",sans-serif;white-space:nowrap}
  b{font:600 20px/19px "Via Serif";white-space:nowrap}
  </style>${badges.join("\n")}`;
}

async function main(): Promise<void> {
  mkdirSync(path.join(ROOT, "public/email/badges"), { recursive: true });
  const browser = await chromium.launch();
  try {
    const card = await browser.newPage({ viewport: { width: 1200, height: 630 } });
    await card.setContent(cardHtml());
    // tsx keeps a function's name with a helper of its own, which the page does not have.
    await card.evaluate("globalThis.__name = (named) => named");
    await card.evaluate(drawCard, { paper: PAPER, ink: INK });
    await card.screenshot({ path: path.join(ROOT, "public/download/via-fidei-share-card.png") });

    const page = await browser.newPage({
      viewport: { width: 400, height: 1500 },
      deviceScaleFactor: 3,
    });
    await page.setContent(badgesHtml());
    await page.evaluate(() => document.fonts.ready);
    // A whole number of pixels wide, so that the picture is exactly three times its place.
    await page.evaluate(() => {
      for (const badge of document.querySelectorAll<HTMLElement>(".badge")) {
        badge.style.width = `${Math.ceil(badge.getBoundingClientRect().width)}px`;
      }
    });
    const lines: string[] = [];
    for (const locale of SUPPORTED_LOCALES) {
      const width: Record<string, number> = {};
      for (const { store } of STORES) {
        const badge = page.locator(`#${store}-${locale}`);
        width[store] = Math.round((await badge.boundingBox())!.width);
        await badge.screenshot({
          path: path.join(ROOT, `public/email/badges/${store}.${locale}.png`),
          omitBackground: true,
        });
      }
      lines.push(`  ${locale}: { ios: ${width.ios}, android: ${width.android} },`);
    }
    writeFileSync(
      path.join(ROOT, "src/lib/email/app-badge-widths.ts"),
      `import type { Locale } from "@/lib/i18n/locales";

/**
 * How wide each language's store badge is shown in an email, in pixels. Written by
 * scripts/apps/draw-app-artwork.ts with the pictures; do not edit by hand.
 */
export const APP_BADGE_WIDTHS: Record<Locale, { ios: number; android: number }> = {
${lines.join("\n")}
};
`,
    );
  } finally {
    await browser.close();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
