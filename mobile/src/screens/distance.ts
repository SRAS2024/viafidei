import type { NearPage, ParishSummary } from "@/api/types";
import type { Translate } from "@/i18n";
import { formatNumber } from "@/i18n/format";
import type { Locale } from "@/i18n/locales";

/**
 * Regions whose readers measure road distance in miles (CLDR's US system: the United States,
 * Liberia, Myanmar), as the website's src/lib/content-shared/distance.ts.
 */
const IMPERIAL_REGIONS: ReadonlySet<string> = new Set(["US", "LR", "MM"]);

/** The region a BCP 47 tag names ("en-US" → "US", "zh-Hans-CN" → "CN"), or null. */
function regionOf(tag: string): string | null {
  const m = /^[a-z]{2,3}(?:[-_][a-z]{4})?(?:[-_]([a-z]{2}|\d{3}))?(?=[-_]|$)/i.exec(tag.trim());
  return m?.[1] ? m[1].toUpperCase() : null;
}

function languageOf(tag: string): string {
  return tag.trim().toLowerCase().split(/[-_]/)[0] ?? "";
}

/**
 * Miles or kilometres for every distance on a page, decided once for the reader as the
 * website decides (resolveDistanceDisplay): kilometres outside English; in English, miles
 * where the phone's own region measures roads in miles. The region comes from the phone's
 * first language (its own region, else a later listing of the same language), else the
 * United States, English's likely region. Never decided per parish, so one list never mixes
 * miles and kilometres.
 */
export function usesMiles(locale: Locale, deviceTags: readonly string[]): boolean {
  if (locale !== "en") return false;
  const primary = deviceTags[0];
  let region = primary ? regionOf(primary) : null;
  if (primary && !region) {
    const language = languageOf(primary);
    for (const tag of deviceTags) {
      if (languageOf(tag) === language && regionOf(tag)) {
        region = regionOf(tag);
        break;
      }
    }
  }
  return IMPERIAL_REGIONS.has(region ?? "US");
}

/** A parish's distance in the reader's unit: miles (the API's own figure when it sent one). */
export function parishDistance(
  p: Pick<ParishSummary, "distanceKm" | "distanceMiles">,
  miles: boolean,
): { unit: "mi" | "km"; n: number } | null {
  if (p.distanceKm == null) return null;
  if (!miles) return { unit: "km", n: p.distanceKm };
  return { unit: "mi", n: p.distanceMiles ?? Math.round(p.distanceKm * 0.621 * 10) / 10 };
}

/** "0.4 mi", "0,4 km", "0.4 公里": a distance in the reader's own figures. */
export function distanceLabel(t: Translate, d: { unit: "mi" | "km"; n: number }): string {
  return t(d.unit === "mi" ? "parish.miles" : "parish.km", {
    n: formatNumber(d.n, t.locale, { maximumFractionDigits: 1 }),
  });
}

/** The widest circle "Use my location" looks in, in km; past it, the nearest anywhere. */
const WIDEST_KM = 800;

/**
 * Pure and tested: how far "Use my location" had to look when no parish was close by, in the
 * unit of the distances listed under it ("…widened to 240 km.", "…widened to 150 mi."; 1.4: it
 * said kilometres over a list in miles). Miles are rounded as people say them (149 is 150).
 */
export function widenedLine(
  t: Translate,
  page: Pick<NearPage, "radiusKm" | "widened">,
  miles: boolean,
): string | null {
  if (!page.widened) return null;
  const km = page.radiusKm ?? WIDEST_KM;
  const distance = distanceLabel(
    t,
    miles ? { unit: "mi", n: Number((km * 0.621).toPrecision(2)) } : { unit: "km", n: km },
  );
  return t(page.radiusKm == null ? "parish.widenedAnywhere" : "parish.widened", { distance });
}
