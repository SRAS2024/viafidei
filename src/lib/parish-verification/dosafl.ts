/**
 * The Diocese of St. Augustine's parish directory (https://dosafl.com/parishes/), the first
 * US official source (owner item 10). Its list pages link one page per parish or mission;
 * each page's "Parish Information" card gives the address, phone, email and website.
 *
 * Source terms (read 2026-11-28): robots.txt allows every user agent but a list of AI
 * crawlers, with Content-Signal search=yes, ai-train=no, use=reference. This adapter is
 * a plain script reading public facts to check the directory's own listings (no training,
 * no republishing of the diocese's pages), at one request every two seconds, under the
 * user agent "ViaFideiBot/1.0 (+https://etviafidei.com/sources)".
 */
import type { OfficialParishRecord } from "./match";

export const DOSAFL_SOURCE = {
  key: "us-diocese-st-augustine",
  countryCode: "US",
  jurisdiction: "Diocese of St. Augustine",
  kind: "diocese",
  listUrl: "https://dosafl.com/parishes/",
  termsUrl: "https://dosafl.com/robots.txt",
} as const;

export const DOSAFL_DIOCESE = "Diocese of St. Augustine";

/** Names of the Eastern Catholic Churches' parishes (their bishop is an eparch, not the diocese's). */
export const EASTERN_CHURCH_NAME =
  /\b(?:syriac|maronite|melkite|byzantine|ukrainian|ruthenian|chaldean|armenian|coptic|syro|malankara|romanian|greek catholic|ethiopian|eritrean)\b/i;

/** The parish pages a list page links to. */
export function dosaflParishLinks(html: string): string[] {
  return [
    ...new Set(
      [...html.matchAll(/href="(https:\/\/dosafl\.com\/parish\/[a-z0-9-]+\/)"/g)].map((m) => m[1]!),
    ),
  ].sort();
}

/** The highest list page number a list page links to. */
export function dosaflLastPage(html: string): number {
  const pages = [...html.matchAll(/parish_query_paged=(\d+)/g)].map((m) => Number(m[1]));
  return pages.length ? Math.max(...pages) : 1;
}

function decodeEntities(text: string): string {
  return text
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function plain(fragment: string): string {
  return decodeEntities(fragment.replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

/** Cloudflare's email obfuscation (data-cfemail): the first byte is the XOR key. */
export function decodeCfEmail(hex: string): string | null {
  if (!/^[0-9a-f]{4,}$/i.test(hex) || hex.length % 2) return null;
  const key = parseInt(hex.slice(0, 2), 16);
  let out = "";
  for (let i = 2; i < hex.length; i += 2)
    out += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16) ^ key);
  return /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(out) ? out.toLowerCase() : null;
}

/** One parish page as an official record, or null when it carries no address. */
export function parseDosaflParish(html: string, url: string): OfficialParishRecord | null {
  const name = plain(/<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html)?.[1] ?? "");
  const items = new Map<string, string[]>();
  const raws = new Map<string, string>();
  for (const m of html.matchAll(
    /<span class="parish-card-label">([^<]+)<\/span>([\s\S]*?)<\/div>/g,
  )) {
    const label = plain(m[1]!).toLowerCase();
    const values = [
      ...m[2]!.matchAll(
        /<span class="parish-card-value">([\s\S]*?)<\/span>\s*(?=<span class="parish-card-value">|$)/g,
      ),
    ]
      .map((v) => plain(v[1]!))
      .filter(Boolean);
    items.set(label, values.length ? values : [plain(m[2]!)].filter(Boolean));
    raws.set(label, m[2]!);
  }
  const [street, place] = items.get("address") ?? [];
  const placeMatch = /^(.+?),\s*([A-Z]{2})\s+(\d{5})(?:-\d{4})?$/.exec(place ?? "");
  if (!name || !street || !placeMatch) return null;
  const phone = (items.get("phone") ?? [])[0] ?? null;
  const cf = /data-cfemail="([0-9a-f]+)"/i.exec(raws.get("email") ?? "")?.[1];
  const mailto = /href="mailto:([^"?]+)/i.exec(raws.get("email") ?? "")?.[1];
  const website = /href="(https?:\/\/[^"]+)"/i.exec(raws.get("website") ?? "")?.[1] ?? null;
  return {
    officialId: `dosafl:${/\/parish\/([a-z0-9-]+)\//.exec(url)?.[1] ?? url}`,
    sourceUrl: url,
    name,
    street,
    city: placeMatch[1]!,
    stateCode: placeMatch[2]!,
    postalCode: placeMatch[3]!,
    phone: phone && /\d{3}.*\d{4}/.test(phone) ? phone : null,
    email: (cf ? decodeCfEmail(cf) : null) ?? (mailto ? mailto.toLowerCase() : null),
    website,
    // An Eastern Catholic parish the diocese lists belongs to its own eparchy.
    diocese: EASTERN_CHURCH_NAME.test(name) ? null : DOSAFL_DIOCESE,
  };
}
