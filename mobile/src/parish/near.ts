import * as Location from "expo-location";
import { useCallback, useEffect, useRef, useState } from "react";

import { announce, spokenTogether } from "@/a11y";
import { getApiClient } from "@/api";
import { PAGE_WAITS_MS } from "@/api/again";
import { ApiError } from "@/api/errors";
import type { NearPage, ParishSummary } from "@/api/types";
import { counted, deviceLocaleTags, useT, type Translate } from "@/i18n";
import { offlineNow } from "@/offline/network";
import { noAnswerWords } from "@/offline/words";
import { usesMiles, widenedLine } from "@/screens/distance";

/** Why the parishes near the phone could not be listed. */
export type NearProblem =
  | "denied"
  /** Only the phone's Settings can allow it now. */
  | "denied-final"
  /** The phone does not know where it is. */
  | "unplaced"
  | "offline"
  /** Too many requests. */
  | "busy"
  | "failed";

/** Where the phone is, rounded to about a kilometre: nothing nearer leaves it. */
export type NearPlace = { lat: number; lon: number };

/** The parishes nearest the phone, as far as they are listed: the nearest first. */
export type NearList = Pick<NearPage, "items" | "radiusKm" | "widened"> & {
  /** How many there are in the circle; null: not known, or there is no circle. */
  total: number | null;
  hasMore: boolean;
  /** Where the next ones begin on the website. */
  next: number;
};

const PLACED_WITHIN_MS = 15_000;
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

/** The phone's position, about right (or, after 15 seconds, the last one it knew). */
async function position(): Promise<Location.LocationObject | null> {
  const late = new Promise<null>((resolve) => setTimeout(() => resolve(null), PLACED_WITHIN_MS));
  const now = Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low }).catch(
    () => null,
  );
  return (await Promise.race([now, late])) ?? (await Location.getLastKnownPositionAsync());
}

const askNear = async (query: NearPlace & { limit: number; offset?: number }) =>
  (await getApiClient().get<NearPage>("/parishes/near", { query, patienceMs: PAGE_WAITS_MS })).data;

/**
 * The parishes nearest the phone: asked only when the member taps Use my location (as the location
 * purpose string says), and the position is rounded to about a kilometre before it leaves the phone.
 */
export async function findParishesNear(): Promise<
  { place: NearPlace; list: NearList } | NearProblem
> {
  let at: Location.LocationObject | null;
  try {
    const perm = await Location.requestForegroundPermissionsAsync();
    if (perm.status !== "granted") return perm.canAskAgain ? "denied" : "denied-final";
    at = await position();
  } catch {
    at = null;
  }
  if (!at) return "unplaced";
  const round = (n: number) => Math.round(n * 100) / 100;
  const place = { lat: round(at.coords.latitude), lon: round(at.coords.longitude) };
  try {
    return {
      place,
      list: nearList(null, await askNear({ ...place, limit: NEAR_FIRST }), NEAR_FIRST),
    };
  } catch (e) {
    const code = e instanceof ApiError ? e.code : null;
    return code === "offline" ? "offline" : code === "rate_limited" ? "busy" : "failed";
  }
}

/** The list with the next ones after it. */
export async function moreParishesNear(place: NearPlace, list: NearList): Promise<NearList> {
  return nearList(
    list,
    await askNear({ ...place, limit: NEAR_MORE, offset: list.next }),
    NEAR_MORE,
  );
}

/** Whether the phone lets the app know where it is, without asking. */
export async function mayLocate(): Promise<boolean> {
  try {
    return (await Location.getForegroundPermissionsAsync()).status === "granted";
  } catch {
    return false;
  }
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
  return spokenTogether(found, widenedLine(t, list, miles));
}

/**
 * Pure and tested: why there is no list. No answer came: offline only while the phone is
 * (`offline`, src/offline/network.ts); online, Via Fidei is not answering (round 4).
 */
export function nearProblemWords(
  t: Translate,
  problem: NearProblem,
  offline = offlineNow(),
): string {
  switch (problem) {
    case "denied":
    case "denied-final":
      return t("parish.locationDenied");
    case "unplaced":
      return t("site:parishes.locate.unavailable");
    case "offline":
      return noAnswerWords(t, offline);
    case "busy":
      return t("site:auth.error.rateLimited");
    case "failed":
      return t("site:parishes.locate.lookupFailed");
  }
}

type Near = {
  asking: boolean;
  problem: NearProblem | null;
  /** `key` tells a list from the one that was looked for before it. */
  found: { place: NearPlace; list: NearList; key: string } | null;
  loadingMore: boolean;
  moreError: ApiError | null;
};
const NOTHING: Near = {
  ...{ asking: false, problem: null, found: null },
  ...{ loadingMore: false, moreError: null },
};
const NO_ROWS: ParishSummary[] = [];

/**
 * Use my location (the parish directory and My Parish): that it is looking is said, then how many
 * it found. Why there are none is for the page's notice (TryAgain). Asked once more while it is
 * looking, or given up for something else, the last one counts: the others end with undefined.
 *
 * `rows` is the list as every list that goes on has it (useShowMore, MoreFooter): Show more brings
 * the next ones, from the same place.
 */
export function useParishesNear() {
  const t = useT();
  const miles = usesMiles(t.locale, deviceLocaleTags());
  const [near, setNear] = useState<Near>(NOTHING);
  const asked = useRef(0);
  /** The list that the next ones are on their way for. */
  const longer = useRef<NearList | null>(null);
  const forget = useCallback(() => {
    asked.current++;
    setNear(NOTHING);
  }, []);
  useEffect(
    () => () => {
      asked.current++;
    },
    [],
  );
  const locate = useCallback(async (): Promise<NearProblem | null | undefined> => {
    const mine = ++asked.current;
    setNear((s) => ({ ...s, asking: true }));
    announce(t("site:parishes.locate.locating"));
    const found = await findParishesNear();
    if (mine !== asked.current) return undefined;
    if (typeof found === "string") {
      setNear((s) => ({ ...s, asking: false, problem: found }));
      return found;
    }
    setNear({ ...NOTHING, found: { ...found, key: `near|${mine}` } });
    announce(nearLine(t, found.list, miles));
    return null;
  }, [t, miles]);

  const { problem, found, loadingMore, moreError } = near;
  /** The page's own button: the same reason as before is said again (a new one says itself). */
  const look = useCallback(async () => {
    const now = await locate();
    if (now && now === problem) announce(nearProblemWords(t, now));
  }, [locate, problem, t]);

  const loadMore = useCallback(() => {
    if (!found || longer.current === found.list) return;
    const { place, list, key } = found;
    longer.current = list;
    // For a list that is not here any more, there is nothing more to bring.
    const still = (change: (s: Near) => Near) =>
      setNear((s) => (s.found?.list === list ? change(s) : s));
    still((s) => ({ ...s, loadingMore: true, moreError: null }));
    void moreParishesNear(place, list)
      .then(
        (next) => still((s) => ({ ...s, loadingMore: false, found: { place, list: next, key } })),
        (e: unknown) => {
          const why = e instanceof ApiError ? e : new ApiError("offline", 0);
          still((s) => ({ ...s, loadingMore: false, moreError: why }));
        },
      )
      .finally(() => {
        if (longer.current === list) longer.current = null;
      });
  }, [found]);

  const list = found?.list ?? null;
  return {
    asking: near.asking,
    problem,
    list,
    locate,
    look,
    forget,
    rows: {
      key: found?.key ?? "near",
      items: list?.items ?? NO_ROWS,
      page: list,
      hasMore: list?.hasMore ?? false,
      loadingMore,
      moreError,
      loadMore,
    },
  };
}
