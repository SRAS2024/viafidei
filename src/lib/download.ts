/**
 * The one link to hand somebody for the Via Fidei apps: etviafidei.com/download.
 *
 * Ported from Help's averentium.com/help/download (web/src/lib/download.ts there).
 * Opened on a phone it goes straight to that phone's store: the App Store on an iPhone
 * or iPad, Google Play on Android. Opened anywhere else it is a page (app/download).
 * Sent in a message it unfurls as the app icon and "Download Via Fidei", which works
 * only if the fetcher that draws the preview is shown the page rather than sent on, so
 * a link-preview fetcher is never redirected, even when it says it is a phone.
 *
 * Until a store's listing exists its link below is empty, and a phone of that kind gets
 * the page too, which says what can be had now and what is coming soon, and links only to
 * the store that has it. Filling a link in is the whole of the change when the listing goes
 * live.
 *
 * The middleware decides per request, from User-Agent alone, and nothing keeps the
 * answer: the redirect says `Vary: User-Agent` and `Cache-Control: private, no-store`,
 * and the page is dynamic.
 *
 * Imports nothing: the middleware runs on the edge.
 */

export const DOWNLOAD_PATH = "/download";

/**
 * The store listings. Google Play's has been live since December 2026. The App Store's is
 * empty until its listing is (fill in the exact URL, https://apps.apple.com/app/id<number>).
 */
export const STORE_LINKS: { appStore: string; googlePlay: string } = {
  appStore: "",
  googlePlay: "https://play.google.com/store/apps/details?id=com.averentium.viafidei",
};

/** Help's list, for the same reasons (see Help's lib/download.ts). */
const LINK_PREVIEW_MARKS = [
  "facebookexternalhit",
  "facebot",
  "twitterbot",
  "slackbot",
  "slack-imgproxy",
  "whatsapp",
  "discordbot",
  "telegrambot",
  "linkedinbot",
  "applebot",
  "googlebot",
  "bingbot",
  "pinterest",
  "redditbot",
  "embedly",
  "skypeuripreview",
  "vkshare",
  "iframely",
  "google-inspectiontool",
  "googleother",
  "chrome-lighthouse",
  "google-read-aloud",
  "bot",
  "crawler",
  "spider",
  "preview",
] as const;

export function isLinkPreview(userAgent: string | null | undefined): boolean {
  const agent = (userAgent ?? "").toLowerCase();
  return LINK_PREVIEW_MARKS.some((mark) => agent.includes(mark));
}

/**
 * The store listing /download sends this visitor to, or null when the visitor gets the
 * page: a desktop, an empty user agent, the iPad that asks for desktop sites (and so
 * calls itself a Mac), any link-preview fetcher, and any phone whose store has no
 * listing yet.
 */
export function storeLinkFor(
  userAgent: string | null | undefined,
  links: { appStore: string; googlePlay: string } = STORE_LINKS,
): string | null {
  if (!userAgent || isLinkPreview(userAgent)) return null;
  if (/iphone|ipad|ipod/i.test(userAgent)) return links.appStore || null;
  if (/android/i.test(userAgent)) return links.googlePlay || null;
  return null;
}

/**
 * The key of the words that say what can be had now (dictionaries/support.ts): shown on the
 * page, and the description the link unfurls with, so neither promises an app a store does
 * not have yet.
 */
export function downloadWords(links: { appStore: string; googlePlay: string } = STORE_LINKS) {
  if (links.appStore && links.googlePlay) return "download.description";
  if (links.googlePlay) return "download.googlePlayOnly";
  if (links.appStore) return "download.appStoreOnly";
  return "download.comingSoon";
}
