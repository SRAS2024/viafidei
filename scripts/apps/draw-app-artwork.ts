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
  const crucifix = dataUrl("public/crucifix-logo.png", "image/png");
  return `<!doctype html><meta charset="utf-8"><style>${fontFaces()}
  *{margin:0;box-sizing:border-box}
  body{width:1200px;height:630px;background:${PAPER};color:${INK};font-family:"Via Serif";
    display:flex;align-items:center;justify-content:center;gap:64px;-webkit-font-smoothing:antialiased}
  img{height:432px;width:auto;display:block}
  .name{font-size:190px;font-weight:500;line-height:1;letter-spacing:-0.01em;white-space:nowrap}
  .way{font-size:82px;font-weight:500;line-height:1;margin-top:26px;white-space:nowrap}
  </style><img src="${crucifix}" alt=""><div><div class="name">Via Fidei</div><div class="way">The Way of Faith</div></div>`;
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
    await card.evaluate(() => document.fonts.ready);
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
