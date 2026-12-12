/**
 * The parishes page (1.2, /parishes): the website's locator and directory cards. Pure helpers
 * (tested) and the one call that asks where the phone is.
 */
import * as Location from "expo-location";
import { Platform } from "react-native";

import { spokenTogether } from "@/a11y";
import { getApiClient } from "@/api";
import type { NearPage, ParishSummary } from "@/api/types";
import { counted, type Translate } from "@/i18n";
import { distanceLabel, parishDistance, widenedLine } from "@/screens/distance";

/** A directory card's lines, as the website's ParishCard "list": the kind, how far, where. */
export function parishCardLines(
  p: Pick<ParishSummary, "designationLabel" | "place" | "country" | "distanceKm" | "distanceMiles">,
  t: Translate,
  miles: boolean,
): { kind: string | null; distance: string | null; address: string[] } {
  const d = parishDistance(p, miles);
  const distance = d
    ? // In the reader's figures ("0,4 km" in German), as the website words it.
      t("site:parishes.distanceAway", { distance: distanceLabel(t, d) })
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

/**
 * Why the parishes near the phone could not be listed: not allowed to ask where it is (for good,
 * until Settings), the phone does not know where it is, or they could not be loaded.
 */
export type NearProblem = "denied" | "denied-final" | "unlocated" | "failed";

/** Pure and tested: the same, as the reader is told it. */
export function nearProblemText(t: Translate, problem: NearProblem): string {
  if (problem === "failed") return t("site:parishes.locate.lookupFailed");
  if (problem === "unlocated") return t("site:parishes.locate.unavailable");
  return t("parish.locationDenied");
}

/** Pure and tested: how many are near, and how far it had to look: what is drawn is also said. */
export function nearLine(t: Translate, page: NearPage, miles: boolean): string {
  return spokenTogether(
    page.items.length ? counted(t, "parish.nearFound", page.items.length) : t("parish.nearNone"),
    widenedLine(t, page, miles),
  );
}

/** The phone's position, about right (or, after 15 seconds, the last one it knew). */
async function whereThePhoneIs(): Promise<Location.LocationObject | null> {
  const now = await Promise.race([
    Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low }).catch(() => null),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), 15_000)),
  ]);
  return now ?? (await Location.getLastKnownPositionAsync().catch(() => null));
}

/**
 * The parishes nearest the phone (Parishes near me on the My Parish tab, and the directory's Use
 * my location): asked only when the reader taps it, as the location purpose string says, which
 * names both; the position is rounded to about a kilometre before it leaves the phone.
 */
export async function findParishesNear(): Promise<NearPage | NearProblem> {
  const perm = await Location.requestForegroundPermissionsAsync();
  if (perm.status !== "granted") return perm.canAskAgain ? "denied" : "denied-final";
  const position = await whereThePhoneIs();
  if (!position) return "unlocated";
  const round = (n: number) => Math.round(n * 100) / 100;
  try {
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
