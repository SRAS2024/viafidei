import * as Location from "expo-location";
import { useCallback, useEffect, useRef, useState } from "react";

import { announce } from "@/a11y";
import { getApiClient } from "@/api";
import { PAGE_WAITS_MS } from "@/api/again";
import { ApiError } from "@/api/errors";
import type { NearPage } from "@/api/types";
import { counted, deviceLocaleTags, useT, type Translate } from "@/i18n";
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

const PLACED_WITHIN_MS = 15_000;

async function place(): Promise<Location.LocationObject | null> {
  const late = new Promise<null>((resolve) => setTimeout(() => resolve(null), PLACED_WITHIN_MS));
  const now = Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low });
  return (await Promise.race([now, late])) ?? (await Location.getLastKnownPositionAsync());
}

/**
 * The parishes nearest the phone: asked only when the member taps Use my location (as the location
 * purpose string says), and the position is rounded to about a kilometre before it leaves the phone.
 */
export async function findParishesNear(): Promise<NearPage | NearProblem> {
  let position: Location.LocationObject | null;
  try {
    const perm = await Location.requestForegroundPermissionsAsync();
    if (perm.status !== "granted") return perm.canAskAgain ? "denied" : "denied-final";
    position = await place();
  } catch {
    position = null;
  }
  if (!position) return "unplaced";
  const round = (n: number) => Math.round(n * 100) / 100;
  const { latitude, longitude } = position.coords;
  try {
    const res = await getApiClient().get<NearPage>("/parishes/near", {
      query: { lat: round(latitude), lon: round(longitude), limit: 25 },
      patienceMs: PAGE_WAITS_MS,
    });
    return res.data;
  } catch (e) {
    const code = e instanceof ApiError ? e.code : null;
    return code === "offline" ? "offline" : code === "rate_limited" ? "busy" : "failed";
  }
}

/** Whether the phone lets the app know where it is, without asking. */
export async function mayLocate(): Promise<boolean> {
  try {
    return (await Location.getForegroundPermissionsAsync()).status === "granted";
  } catch {
    return false;
  }
}

/** Pure and tested: how many there are, and how far it looked when none was close by. */
export function nearWords(t: Translate, page: NearPage, miles: boolean): string {
  const count = page.items.length;
  return [count ? counted(t, "parish.nearFound", count) : t("parish.nearNone")]
    .concat(widenedLine(t, page, miles) ?? [])
    .join(" ");
}

/** Pure and tested: why there is no list. */
export function nearProblemWords(t: Translate, problem: NearProblem): string {
  switch (problem) {
    case "denied":
    case "denied-final":
      return t("parish.locationDenied");
    case "unplaced":
      return t("site:parishes.locate.unavailable");
    case "offline":
      return t("account.offline");
    case "busy":
      return t("site:auth.error.rateLimited");
    case "failed":
      return t("site:parishes.locate.lookupFailed");
  }
}

type Near = { asking: boolean; page: NearPage | null; problem: NearProblem | null };
const NOTHING: Near = { asking: false, page: null, problem: null };

/**
 * Use my location (the parish directory and My Parish): that it is looking is said, then how many
 * it found. Why there are none is for the page's notice (TryAgain). Asked once more while it is
 * looking, or given up for something else, the last one counts: the others end with undefined.
 */
export function useParishesNear() {
  const t = useT();
  const miles = usesMiles(t.locale, deviceLocaleTags());
  const [near, setNear] = useState<Near>(NOTHING);
  const asked = useRef(0);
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
    setNear({ asking: false, page: found, problem: null });
    announce(nearWords(t, found, miles));
    return null;
  }, [t, miles]);
  return { ...near, locate, forget };
}
