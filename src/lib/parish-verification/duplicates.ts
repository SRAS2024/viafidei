/**
 * Duplicate candidates for the owner (owner item 10): a verified parish and an unverified
 * published row near it. Nothing here retires anything. The report says, for each pair,
 * whether the two look like one church (the same name, the same kind and the same rite,
 * within 250 m) or two (anything else: a chapel or an Eastern Catholic community at a
 * parish's address, the other church of a merged parish, a campus chapel). The owner
 * decides; an approved retirement ships as reviewed data.
 */
import { normalizedParishName } from "@/lib/admin-worker/parish-address";

import { EASTERN_CHURCH_NAME } from "./dosafl";
import { metresBetween } from "./match";

export interface CandidateRow {
  id: string;
  slug: string;
  title: string;
  designation: string | null;
  latitude: number | null;
  longitude: number | null;
}

export type PairVerdict = "likely-same-church" | "probably-different-church";

export interface PairJudgement {
  verdict: PairVerdict;
  distanceM: number | null;
  sameName: boolean;
  sameKind: boolean;
  sameRite: boolean;
  reasons: string[];
}

/** The names agree when, folded, they are equal or one holds every word of the other. */
export function namesAgree(a: string, b: string): boolean {
  const x = normalizedParishName(a).split(" ").filter(Boolean);
  const y = normalizedParishName(b).split(" ").filter(Boolean);
  if (x.length === 0 || y.length === 0) return false;
  const [short, long] = x.length <= y.length ? [x, y] : [y, x];
  return short.every((w) => long.includes(w));
}

export const SAME_CHURCH_M = 250;

export function judgePair(verified: CandidateRow, other: CandidateRow): PairJudgement {
  const distanceM =
    verified.latitude != null &&
    verified.longitude != null &&
    other.latitude != null &&
    other.longitude != null
      ? Math.round(
          metresBetween(
            { lat: verified.latitude, lon: verified.longitude },
            { lat: other.latitude, lon: other.longitude },
          ),
        )
      : null;
  const sameName = namesAgree(verified.title, other.title);
  const sameKind = (verified.designation ?? "parish") === (other.designation ?? "parish");
  const sameRite =
    EASTERN_CHURCH_NAME.test(verified.title) === EASTERN_CHURCH_NAME.test(other.title);
  const reasons: string[] = [];
  const exactName = normalizedParishName(verified.title) === normalizedParishName(other.title);
  if (!sameName) reasons.push("different name");
  else if (!exactName) reasons.push("names agree only in part");
  if (!sameKind)
    reasons.push(
      `different kind (${verified.designation ?? "parish"} / ${other.designation ?? "parish"})`,
    );
  if (!sameRite) reasons.push("different rite (Latin / Eastern Catholic)");
  if (distanceM === null) reasons.push("no coordinates to compare");
  else if (distanceM > SAME_CHURCH_M) reasons.push(`${distanceM} m apart`);
  return {
    verdict: reasons.length === 0 ? "likely-same-church" : "probably-different-church",
    distanceM,
    sameName,
    sameKind,
    sameRite,
    reasons,
  };
}
