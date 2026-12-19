/**
 * The sacraments a member has received (1.5): their milestones of the sacrament kind, which the
 * website and the Milestones page share. Saved › Sacraments shows them as the owner's medallions,
 * Profile under the member's name, and each sacrament's page adds or removes its own. One for
 * each sacrament, in the Catechism's order; Holy Orders once, by its highest degree. Pure and
 * tested.
 */
import { familyEyebrowKind, type EyebrowKind } from "@/components/Eyebrow";
import type { MessageKey, Translate } from "@/i18n";
import { MILESTONE_PRESETS, ORDERS_WITHOUT_DEGREE, type MilestonePreset } from "@/milestones/model";
import type { MilestoneHere } from "@/milestones/unsent";
import { SACRAMENT_GROUPS, type SacramentKey } from "@/screens/sections";
import { isSettled } from "@/waiting/model";

/** The three degrees of Holy Orders, the lowest first. */
export const DEGREES = ["deacon", "priest", "bishop"] as const;
export type Degree = (typeof DEGREES)[number];

/** The sacraments but Holy Orders: each recorded by one milestone. */
export type OneOnly = Exclude<SacramentKey, "HOLY_ORDERS">;

/** The Catechism's order (CCC 1212, 1421, 1534): the Sacraments page's three groups in turn. */
export const SACRAMENT_ORDER: readonly SacramentKey[] = SACRAMENT_GROUPS.flatMap((g) => g.keys);

/**
 * The label over a sacrament page's title: its group, one of these (the website's
 * src/lib/content-shared/detail-labels.ts, translated by the website).
 */
export const GROUP_LABELS = [
  "site:label.sacrament.initiation",
  "site:label.sacrament.healing",
  "site:label.sacrament.service",
  "site:label.sacrament.any",
] as const satisfies readonly MessageKey[];

/**
 * Pure and tested (r4 sac, Pixel F11): how every sacrament page's label is drawn in the reader's
 * language, one kind for all (familyEyebrowKind): in sentence case wherever one of them is too
 * long for capitals (every language but Korean and Chinese), so "Sacrament of Healing" no longer
 * stands in capitals beside "Sacrament of Christian Initiation".
 */
export function groupLabelKind(t: Translate): EyebrowKind {
  return familyEyebrowKind(GROUP_LABELS.map((key) => t(key)));
}

/** Each sacrament's page on the website and in the app (/sacraments/<slug>). */
export const ITEM_SLUG: Readonly<Record<SacramentKey, string>> = {
  BAPTISM: "baptism",
  CONFIRMATION: "confirmation",
  EUCHARIST: "eucharist",
  RECONCILIATION: "reconciliation",
  ANOINTING: "anointing-of-the-sick",
  HOLY_ORDERS: "holy-orders",
  MATRIMONY: "matrimony",
};

/** The milestone that records each sacrament (Holy Orders: one for each degree). */
const PRESET_SLUG: Readonly<Record<OneOnly, string>> = {
  BAPTISM: "baptism",
  CONFIRMATION: "confirmation",
  EUCHARIST: "first-communion",
  RECONCILIATION: "reconciliation",
  ANOINTING: "anointing",
  MATRIMONY: "matrimony",
};

const ONE_ONLY = Object.keys(PRESET_SLUG) as OneOnly[];

/** The milestone of a degree of Holy Orders. */
export const degreeSlug = (degree: Degree): string => `holy-orders-${degree}`;

function preset(slug: string): MilestonePreset {
  const found = MILESTONE_PRESETS.sacrament.find((p) => p.slug === slug);
  if (!found) throw new Error(`No milestone preset ${slug}`);
  return found;
}

/** The preset that records one of the six. */
export const presetOf = (key: OneOnly): MilestonePreset => preset(PRESET_SLUG[key]);

/** The preset that records a degree of Holy Orders. */
export const ordersPreset = (degree: Degree): MilestonePreset => preset(degreeSlug(degree));

/**
 * Holy Orders' own name, where it names the sacrament as a whole: the box on its page, the sheet
 * of the three orders, and 1.4's Holy Orders without its order (its tile, Profile's line, the
 * box's value). Each order's name begins with it ("Holy Orders: Deacon").
 */
export const ORDERS_NAME: MessageKey = ORDERS_WITHOUT_DEGREE.name;

/** What a milestone's slug says of Holy Orders: its degree, null for 1.4's without one. */
export function degreeOf(slug: string): Degree | null | undefined {
  if (slug === ORDERS_WITHOUT_DEGREE.slug) return null;
  return DEGREES.find((d) => degreeSlug(d) === slug);
}

/** Whether a milestone is of Holy Orders (any degree, or none). */
export const isOrders = (m: Pick<MilestoneHere, "tier" | "slug">): boolean =>
  m.tier === "sacrament" && degreeOf(m.slug) !== undefined;

/** The sacrament a milestone records; null for any other (a spiritual or personal one). */
export function sacramentOf(
  m: Pick<MilestoneHere, "tier" | "slug">,
): { key: SacramentKey; degree: Degree | null } | null {
  if (m.tier !== "sacrament") return null;
  const degree = degreeOf(m.slug);
  if (degree !== undefined) return { key: "HOLY_ORDERS", degree };
  const key = ONE_ONLY.find((k) => PRESET_SLUG[k] === m.slug);
  return key ? { key, degree: null } : null;
}

/**
 * Whether a milestone counts: in the account, or on this phone on its way there (the internet or
 * the Terms & Conditions in the way). One that the account refused does not, until it is sent
 * again: the Milestones page says why.
 */
export const isReceived = (m: MilestoneHere): boolean => !m.waits || !isSettled(m.waits.why);

/** One sacrament received; Holy Orders with its highest degree (null: none was given). */
export type Received = { key: SacramentKey; degree: Degree | null; milestone: MilestoneHere };

const rank = (degree: Degree | null): number => (degree ? DEGREES.indexOf(degree) + 1 : 0);

/** Pure and tested: the member's sacraments, in the Catechism's order, each once. */
export function receivedSacraments(milestones: readonly MilestoneHere[]): Received[] {
  const best = new Map<SacramentKey, Received>();
  for (const milestone of milestones) {
    if (!isReceived(milestone)) continue;
    const sacrament = sacramentOf(milestone);
    if (!sacrament) continue;
    const before = best.get(sacrament.key);
    if (!before || rank(sacrament.degree) > rank(before.degree)) {
      best.set(sacrament.key, { ...sacrament, milestone });
    }
  }
  return SACRAMENT_ORDER.flatMap((key) => best.get(key) ?? []);
}

/** Pure and tested: the one sacrament, if it is received. */
export const receivedOne = (
  milestones: readonly MilestoneHere[],
  key: SacramentKey,
): Received | null => receivedSacraments(milestones).find((r) => r.key === key) ?? null;

/** The words a received sacrament is shown and said by: its milestone's name in the app. */
export function nameKey({ key, degree }: Pick<Received, "key" | "degree">): MessageKey {
  if (key !== "HOLY_ORDERS") return presetOf(key).name;
  return degree ? ordersPreset(degree).name : ORDERS_NAME;
}

/** Pure and tested: "First Confession", "Holy Orders: Priest", in the reader's language. */
export const receivedName = (r: Pick<Received, "key" | "degree">, t: Translate): string =>
  t(nameKey(r));

/**
 * The words on a sacrament page's box, after its drawn plus: the sacrament's name, as the
 * Milestones page has it, and "Received Anointing of the Sick" (the owner's words).
 */
export const boxWords = (key: OneOnly): MessageKey =>
  key === "ANOINTING" ? "sacraments.box.anointing" : presetOf(key).name;

/** The owner's nine drawings (assets/sacrament-icons). */
export const ICON_KEYS = [
  "baptism",
  "confirmation",
  "eucharist",
  "confession",
  "anointing",
  "matrimony",
  "deacon",
  "priest",
  "bishop",
] as const;
export type IconKey = (typeof ICON_KEYS)[number];

const ICON_OF: Readonly<Record<OneOnly, IconKey>> = {
  BAPTISM: "baptism",
  CONFIRMATION: "confirmation",
  EUCHARIST: "eucharist",
  RECONCILIATION: "confession",
  ANOINTING: "anointing",
  MATRIMONY: "matrimony",
};

/**
 * Pure and tested: the drawing of a received sacrament. Holy Orders shows its degree's; without
 * one (1.4), the deacon's book and stole (the release's decisions).
 */
export function iconOf({ key, degree }: Pick<Received, "key" | "degree">): IconKey {
  return key === "HOLY_ORDERS" ? (degree ?? "deacon") : ICON_OF[key];
}
