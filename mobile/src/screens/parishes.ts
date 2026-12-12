/**
 * The parishes page (1.2, /parishes): the website's locator and directory cards. Pure helpers
 * (tested) and the one call that asks where the phone is.
 */
import * as Location from "expo-location";
import { Platform } from "react-native";

import { getApiClient } from "@/api";
import type { NearPage, ParishSummary } from "@/api/types";
import type { Translate } from "@/i18n";
import { formatNumber } from "@/i18n/format";
import { parishDistance } from "@/screens/distance";

/** A directory card's lines, as the website's ParishCard "list": the kind, how far, where. */
export function parishCardLines(
  p: Pick<ParishSummary, "designationLabel" | "place" | "country" | "distanceKm" | "distanceMiles">,
  t: Translate,
  miles: boolean,
): { kind: string | null; distance: string | null; address: string[] } {
  const d = parishDistance(p, miles);
  const distance = d
    ? t("site:parishes.distanceAway", {
        // In the reader's figures ("0,4 km" in German), as the website words it.
        distance: t(d.unit === "mi" ? "parish.miles" : "parish.km", {
          n: formatNumber(d.n, t.locale, { maximumFractionDigits: 1 }),
        }),
      })
    : null;
  const address = [p.place, p.country].map((x) => x?.trim()).filter((x): x is string => Boolean(x));
  return { kind: p.designationLabel?.trim() || null, distance, address };
}

/**
 * Directions to a listed parish from its point, in the phone's own maps (Apple Maps on iOS,
 * Google Maps elsewhere). Null without a point: a town alone is no destination.
 */
export function parishDirectionsUrl(
  location: ParishSummary["location"],
  os: string = Platform.OS,
): string | null {
  if (!location || !Number.isFinite(location.lat) || !Number.isFinite(location.lon)) return null;
  const at = `${location.lat},${location.lon}`;
  return os === "ios"
    ? `https://maps.apple.com/?daddr=${encodeURIComponent(at)}`
    : `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(at)}`;
}

/**
 * The website's "Look it up in Maps" for a listing without a point (ParishCard: a town alone is
 * no destination, so it searches for "<name>, <town>, <country>" instead of guessing an
 * address), in the phone's own maps. Null when the listing has no town or country either.
 */
export function parishMapsSearchUrl(
  p: Pick<ParishSummary, "title" | "place" | "country">,
  os: string = Platform.OS,
): string | null {
  const where = [p.place, p.country].map((x) => x?.trim()).filter((x): x is string => Boolean(x));
  if (!where.length) return null;
  const q = encodeURIComponent([p.title.trim(), ...where].join(", "));
  return os === "ios"
    ? `https://maps.apple.com/?q=${q}`
    : `https://www.google.com/maps/search/?api=1&query=${q}`;
}

/** Why the parishes near the phone could not be listed. */
export type NearProblem = "denied" | "denied-final" | "failed";

/**
 * The parishes nearest the phone: asked only when the reader taps Use my location, the
 * position rounded to about a kilometre before it leaves the phone (as the Parish tab's).
 */
export async function findParishesNear(): Promise<NearPage | NearProblem> {
  const perm = await Location.requestForegroundPermissionsAsync();
  if (perm.status !== "granted") return perm.canAskAgain ? "denied" : "denied-final";
  try {
    const position = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low }),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 15_000)),
    ]).then(async (p) => p ?? (await Location.getLastKnownPositionAsync()));
    if (!position) return "failed";
    const round = (n: number) => Math.round(n * 100) / 100;
    const res = await getApiClient().get<NearPage>("/parishes/near", {
      query: {
        lat: round(position.coords.latitude),
        lon: round(position.coords.longitude),
        limit: 25,
      },
    });
    return res.data;
  } catch {
    return "failed";
  }
}
