/**
 * The Via Fidei Agreement's key points ("The points that matter most") as the API lists
 * them, each with a stable id, and the parts of the Agreement that apply only on the
 * website. The apps 1.2 to 1.3.1 show the list above their two boxes; the website's forms
 * and the apps from 1.4 ask with one box and no list ("I Agree with Terms & Conditions"),
 * and the Agreement's own opening says the same points.
 *
 * The apps never mention giving (owner, 2026-11-28 and 2026-12-04): their Agreement screen
 * leaves out the key point about gifts, and their full text keeps Part 3 (Giving) folded
 * closed under a note that it applies only to gifts made on the website. Both are chosen by
 * these ids, never by a point's words or place in the list, so a rewording or a new point
 * cannot change what the apps show. The Agreement's own text and hashes do not change.
 */

export type AgreementKeyPointId =
  | "arbitration"
  | "not-official"
  | "gifts"
  | "not-sold"
  | "illegal-use";

export interface AgreementKeyPoint {
  id: AgreementKeyPointId;
  /** The dictionary key of its words (src/lib/i18n/dictionaries/agreement.ts). */
  key: string;
}

/** In the order every screen lists them. */
export const AGREEMENT_KEY_POINTS: readonly AgreementKeyPoint[] = [
  { id: "arbitration", key: "agreement.point.arbitration" },
  { id: "not-official", key: "agreement.point.notOfficial" },
  { id: "gifts", key: "agreement.point.gifts" },
  { id: "not-sold", key: "agreement.point.notSold" },
  { id: "illegal-use", key: "agreement.point.illegalUse" },
];

/** Key points the apps leave out: those about giving. */
export const WEBSITE_ONLY_KEY_POINTS: ReadonlySet<AgreementKeyPointId> = new Set(["gifts"]);

/**
 * The Agreement's parts (by their anchor in src/lib/legal/markdown.ts PART_IDS, the same in
 * every language) that apply only on the website: Part 3, Giving.
 */
export const WEBSITE_ONLY_PART_IDS: ReadonlySet<string> = new Set(["giving"]);

/** Who a list is for: the website (every point) or the apps (none about giving). */
export type AgreementAudience = "web" | "app";

type T = (key: string) => string;

/** The key points' words in the reader's language, for the website or for the apps. */
export function agreementKeyPoints(t: T, audience: AgreementAudience = "web"): string[] {
  return AGREEMENT_KEY_POINTS.filter(
    (point) => audience === "web" || !WEBSITE_ONLY_KEY_POINTS.has(point.id),
  ).map((point) => t(point.key));
}
