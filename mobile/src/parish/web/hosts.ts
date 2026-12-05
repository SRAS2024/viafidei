/**
 * The hosts the parish web view treats specially (DESIGN-1.1 §6.4). Data, easy to extend;
 * read by policy.ts and serialized into the page guard (guard.ts).
 */

/**
 * Never shown in the app: a parish "website" on one of these, a link to one, and a redirect
 * to one open in the browser. Social pages, link pages and URL shorteners are not the
 * parish's own site (the parish data has Facebook pages stored as websites), and google.com
 * (maps, docs, drive) is all of Google but the sites.google.com platform below.
 * Every giving host (giving.ts) is never shown either.
 */
export const NEVER_EMBED = [
  "facebook.com",
  "fb.com",
  "fb.me",
  "instagram.com",
  "threads.net",
  "x.com",
  "twitter.com",
  "t.co",
  "youtube.com",
  "youtu.be",
  "tiktok.com",
  "linktr.ee",
  "flocknote.com",
  "google.com",
  "bit.ly",
  "tinyurl.com",
  "ow.ly",
  "goo.gl",
] as const;

/**
 * Site builders: a parish's site on one of them is that ONE exact host (or, on
 * sites.google.com, the site's first two path segments), never the whole platform.
 * The last entries are registrable domains found carrying the websites of two or more
 * parishes on different hosts (DESIGN-1.1 §6.4's host scan): weconnect.com from the parish
 * verification reports of 2026-12-05 (six parishes, one subdomain each). The scan of the
 * production directory is recorded in lanes/apps-1.1-s2.md.
 */
export const HOSTING_PLATFORMS = [
  "ecatholic.com",
  "weebly.com",
  "wixsite.com",
  "squarespace.com",
  "wordpress.com",
  "blogspot.com",
  "sites.google.com",
  "godaddysites.com",
  "webador.com",
  "jimdosite.com",
  "churchcenter.com",
  "subsplash.com",
  "weconnect.com",
] as const;

/** Pure: `host` is `entry` or one of its subdomains ("m.facebook.com" is facebook.com). */
export function hostIs(host: string, entry: string): boolean {
  return host === entry || host.endsWith(`.${entry}`);
}

/** Pure: a social page, a link page, a shortener or google.com. */
export function isNeverEmbed(host: string): boolean {
  return NEVER_EMBED.some((e) => hostIs(host, e));
}

/** Pure: the site builder `host` belongs to (the most specific entry), or null. */
export function platformOf(host: string): string | null {
  let best: string | null = null;
  for (const p of HOSTING_PLATFORMS) {
    if (hostIs(host, p) && (!best || p.length > best.length)) best = p;
  }
  return best;
}
