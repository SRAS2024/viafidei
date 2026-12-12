/**
 * The parishes page (1.2, /parishes): the website's locator and directory cards. Pure helpers
 * (tested) and the lookup of the parishes near the phone (useNear.ts draws on it).
 */
import * as Location from "expo-location";
import { Platform } from "react-native";

import { getApiClient } from "@/api";
import { ApiError } from "@/api/errors";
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

/** The parishes nearest the phone, as far as they are listed: the nearest first. */
export type NearList = Pick<NearPage, "items" | "radiusKm" | "widened"> & {
  /** How many there are in the circle; null: not known, or there is no circle. */
  total: number | null;
  hasMore: boolean;
  /** Where the next ones begin on the website. */
  next: number;
};

/** How many are asked for first, and how many more with each Show more (the most it sends). */
const NEAR_FIRST = 25;
const NEAR_MORE = 50;

/**
 * Pure and tested: the list with the rows that came next (`asked`: how many were asked for at
 * most). A website from before 1.4 sends the nearest 50 at the most, always from the first one on:
 * after them there are no more to be had, and whether there are others it does not say.
 */
export function nearList(list: NearList | null, page: NearPage, asked: number): NearList {
  const shown = new Set(list?.items.map((p) => p.id));
  const items = [...(list?.items ?? []), ...page.items.filter((p) => !shown.has(p.id))];
  const full = page.items.length >= asked;
  const hasMore =
    page.hasMore === undefined ? full && !list : page.hasMore && page.items.length > 0;
  const known = page.hasMore !== undefined || !full;
  return {
    items,
    total: known && page.radiusKm !== null ? (hasMore ? page.total : items.length) : null,
    hasMore,
    next: (page.offset ?? 0) + page.items.length,
    radiusKm: page.radiusKm,
    widened: page.widened,
  };
}

/**
 * Pure and tested: what the list is, shown over it and said as it comes: how many parishes are
 * near, or that these are the nearest, then how far it had to look.
 */
export function nearLine(t: Translate, list: NearList, miles: boolean): string {
  const found = !list.items.length
    ? t("parish.nearNone")
    : list.total === null
      ? counted(t, "parish.nearest", list.items.length)
      : counted(t, "parish.nearFound", list.total);
  return [found, widenedLine(t, list, miles)].filter(Boolean).join(" ");
}

/**
 * Why the parishes near the phone could not be listed: not allowed to ask where it is (for good,
 * until Settings), the phone does not know where it is, too many ask the website at once, or they
 * could not be loaded.
 */
export type NearProblem = "denied" | "denied-final" | "unlocated" | "busy" | "failed";

/** Pure and tested: the same, as the reader is told it. */
export function nearProblemText(t: Translate, problem: NearProblem): string {
  switch (problem) {
    case "failed":
      return t("site:parishes.locate.lookupFailed");
    case "busy":
      return t("site:auth.error.rateLimited");
    case "unlocated":
      return t("site:parishes.locate.unavailable");
    default:
      return t("parish.locationDenied");
  }
}

/** Where the phone is, rounded to about a kilometre: nothing nearer leaves it. */
export type NearPlace = { lat: number; lon: number };

/** The phone's position, about right (or, after 15 seconds, the last one it knew). */
async function whereThePhoneIs(): Promise<NearPlace | null> {
  const now = await Promise.race([
    Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low }).catch(() => null),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), 15_000)),
  ]);
  const at = now ?? (await Location.getLastKnownPositionAsync().catch(() => null));
  if (!at) return null;
  const round = (n: number) => Math.round(n * 100) / 100;
  return { lat: round(at.coords.latitude), lon: round(at.coords.longitude) };
}

const askNear = async (query: NearPlace & { limit: number; offset?: number }) =>
  (await getApiClient().get<NearPage>("/parishes/near", { query })).data;

/**
 * The parishes nearest the phone (Parishes near me on the My Parish tab, and the directory's Use
 * my location): asked for only when the reader taps it, as the location purpose string says, which
 * names both.
 */
export async function findParishesNear(): Promise<
  { place: NearPlace; list: NearList } | NearProblem
> {
  const perm = await Location.requestForegroundPermissionsAsync().catch(() => null);
  if (!perm) return "unlocated";
  if (perm.status !== "granted") return perm.canAskAgain ? "denied" : "denied-final";
  const place = await whereThePhoneIs();
  if (!place) return "unlocated";
  try {
    const page = await askNear({ ...place, limit: NEAR_FIRST });
    return { place, list: nearList(null, page, NEAR_FIRST) };
  } catch (e) {
    return e instanceof ApiError && e.code === "rate_limited" ? "busy" : "failed";
  }
}

/** The list with the next ones after it. */
export async function moreParishesNear(place: NearPlace, list: NearList): Promise<NearList> {
  const page = await askNear({ ...place, limit: NEAR_MORE, offset: list.next });
  return nearList(list, page, NEAR_MORE);
}
