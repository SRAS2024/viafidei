/**
 * The one link to hand somebody for the Via Fidei apps: etviafidei.com/download.
 *
 * Ported from Help's averentium.com/help/download (web/src/lib/download.ts there).
 * Opened on a phone it goes straight to that phone's store: the App Store on an iPhone
 * or iPad, Google Play on Android. Opened anywhere else it is a page (app/download).
 * Sent in a message it unfurls as the share card, the crucifix beside "Via Fidei, The Way
 * of Faith", which works only if the fetcher that draws the preview is shown the page
 * rather than sent on, so a link-preview fetcher is never redirected, even when it says it
 * is a phone.
 *
 * /download/ios and /download/android are where the App Store and Google Play badges lead:
 * every browser is sent to that store whatever it runs on, and a fetcher gets the same
 * card, so a badge's link copied into a message unfurls as Via Fidei too.
 *
 * A store without a listing has an empty link below, and its visitors get the page, which
 * says what can be had now and links only to the store that has it.
 *
 * The middleware decides per request, from User-Agent alone, and nothing keeps the
 * answer: the redirect says `Vary: User-Agent` and `Cache-Control: private, no-store`,
 * and the page is dynamic.
 *
 * Imports nothing: the middleware runs on the edge.
 */

export const DOWNLOAD_PATH = "/download";

/** Where the badges lead: the address of each store's own link (app/download/[store]). */
export const STORE_PATHS = {
  ios: `${DOWNLOAD_PATH}/ios`,
  android: `${DOWNLOAD_PATH}/android`,
} as const;

/** The app's number in the App Store, also what Safari's own app banner asks for. */
export const APP_STORE_ID = "6843226456";

/** The store listings, both live since December 2026. */
export const STORE_LINKS: { appStore: string; googlePlay: string } = {
  appStore: `https://apps.apple.com/app/id${APP_STORE_ID}`,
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

/** Whether this is /download or one of the badges' addresses under it. */
export function isDownloadPath(pathname: string): boolean {
  return (
    pathname === DOWNLOAD_PATH || pathname === STORE_PATHS.ios || pathname === STORE_PATHS.android
  );
}

/**
 * Where this address sends this visitor, or null for the page. /download asks what the
 * visitor's device is; a badge's address names its store, so a desktop goes there too. An
 * empty user agent is no browser, and gets the page as a fetcher does.
 */
export function storeRedirectFor(
  pathname: string,
  userAgent: string | null | undefined,
  links: { appStore: string; googlePlay: string } = STORE_LINKS,
): string | null {
  if (pathname === DOWNLOAD_PATH) return storeLinkFor(userAgent, links);
  if (!userAgent || isLinkPreview(userAgent)) return null;
  if (pathname === STORE_PATHS.ios) return links.appStore || null;
  if (pathname === STORE_PATHS.android) return links.googlePlay || null;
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
