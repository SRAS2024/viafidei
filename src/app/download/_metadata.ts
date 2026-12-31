import type { Metadata } from "next";
import { DOWNLOAD_PATH, downloadWords } from "@/lib/download";

/** The app icon exactly as it ships, a 1024-pixel square, shown on the page itself. */
export const DOWNLOAD_IMAGE = {
  url: "/download/via-fidei-app-icon.png",
  width: 1024,
  height: 1024,
} as const;

/**
 * The share card: the crucifix at the left of "Via Fidei" and "The Way of Faith", on the
 * site's paper. Drawn by scripts/apps/draw-app-artwork.ts. Phones and message apps keep a
 * picture by its address: raise `v` whenever it is drawn differently.
 */
export const DOWNLOAD_CARD = {
  url: "/download/via-fidei-share-card.png?v=2",
  width: 1200,
  height: 630,
} as const;

type Translate = (key: string, replacements?: Record<string, string | number>) => string;

/**
 * How /download and the badges' links unfurl: the share card, with "Via Fidei" and "The
 * Way of Faith" under it and nothing else (owner, 2026-12-29). The page's own title and
 * description still say what it is for, to a search engine and in the browser's tab. The
 * title is absolute, so the site's "· Via Fidei" template is not added. `path` is the
 * address being shared, so a link to one store stays a link to that store. Kept out of
 * page.tsx because a page may export only what Next asks for, and the tests hold the link
 * to this.
 */
export function downloadMetadata(t: Translate, path: string = DOWNLOAD_PATH): Metadata {
  const alt = t("download.imageAlt");
  const caption = { title: "Via Fidei", description: t("brand.tagline") };
  return {
    title: { absolute: t("download.title") },
    description: t(downloadWords()),
    alternates: { canonical: DOWNLOAD_PATH },
    robots: { index: path === DOWNLOAD_PATH, follow: true },
    openGraph: {
      type: "website",
      siteName: "Via Fidei",
      ...caption,
      url: path,
      images: [{ ...DOWNLOAD_CARD, type: "image/png", alt }],
    },
    twitter: {
      card: "summary_large_image",
      ...caption,
      images: [{ url: DOWNLOAD_CARD.url, alt }],
    },
  };
}
