import type { Metadata } from "next";
import { DOWNLOAD_PATH, downloadWords } from "@/lib/download";

/** The share card's image: the app icon exactly as it ships, a 1024-pixel square. */
export const DOWNLOAD_IMAGE = {
  url: "/download/via-fidei-app-icon.png",
  width: 1024,
  height: 1024,
} as const;

type Translate = (key: string, replacements?: Record<string, string | number>) => string;

/**
 * How /download unfurls: the app icon alone, edge to edge, and "Download Via Fidei"
 * as the title everywhere a preview shows one (owner's item 32, after Help's
 * /help/download). The title is absolute, so the site's "· Via Fidei" template is not
 * added. The card is twitter "summary", which draws the square icon as it is rather
 * than cropping it to a wide banner. Kept out of page.tsx because a page may export only
 * what Next asks for, and the tests hold the link to this.
 */
export function downloadMetadata(t: Translate): Metadata {
  const title = t("download.title");
  const description = t(downloadWords());
  const alt = t("download.imageAlt");
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: DOWNLOAD_PATH },
    robots: { index: true, follow: true },
    openGraph: {
      type: "website",
      siteName: "Via Fidei",
      title,
      description,
      url: DOWNLOAD_PATH,
      images: [{ ...DOWNLOAD_IMAGE, type: "image/png", alt }],
    },
    twitter: {
      card: "summary",
      title,
      description,
      images: [{ url: DOWNLOAD_IMAGE.url, alt }],
    },
  };
}
