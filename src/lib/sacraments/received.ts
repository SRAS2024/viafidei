/**
 * The sacraments a member has received, as the website shows them: the sacrament
 * milestones of Profile > Milestones (tier SACRAMENT), the same records the apps keep. Pure:
 * no I/O, no React; the add control on each sacrament's page, the line of medallions under
 * a member's name and the tests all read it.
 *
 * The apps' model (mobile src/sacraments/received.ts) is the same: the Catechism's order,
 * each sacrament once, and Holy Orders by the highest order recorded.
 */
import { MILESTONE_PRESETS } from "@/lib/data/milestone-presets";

import type { MedallionName } from "./medallions";

/** The seven sacraments, in the Catechism's order. */
export const SACRAMENT_KEYS = [
  "baptism",
  "confirmation",
  "eucharist",
  "reconciliation",
  "anointing",
  "holyOrders",
  "matrimony",
] as const;

export type SacramentKey = (typeof SACRAMENT_KEYS)[number];

/** The three orders of Holy Orders, lowest first. */
export const DEGREES = ["deacon", "priest", "bishop"] as const;

export type Degree = (typeof DEGREES)[number];

/** Each sacrament's page: /sacraments/<slug>. */
export const ITEM_SLUG: Readonly<Record<SacramentKey, string>> = {
  baptism: "baptism",
  confirmation: "confirmation",
  eucharist: "eucharist",
  reconciliation: "reconciliation",
  anointing: "anointing-of-the-sick",
  holyOrders: "holy-orders",
  matrimony: "matrimony",
};

/** The milestone a sacrament is recorded as; Holy Orders goes by its order. */
const PRESET_SLUG: Readonly<Record<Exclude<SacramentKey, "holyOrders">, string>> = {
  baptism: "baptism",
  confirmation: "confirmation",
  eucharist: "first-communion",
  reconciliation: "reconciliation",
  anointing: "anointing",
  matrimony: "matrimony",
};

/** The one Holy Orders of before its three orders, kept for the records that hold it. */
export const GENERIC_HOLY_ORDERS = "holy-orders";

const ORDER_SLUG: Readonly<Record<Degree, string>> = {
  deacon: "holy-orders-deacon",
  priest: "holy-orders-priest",
  bishop: "holy-orders-bishop",
};

/** Every milestone of Holy Orders, the highest first: the one a page shows. */
export const HOLY_ORDERS_SLUGS: readonly string[] = [
  ORDER_SLUG.bishop,
  ORDER_SLUG.priest,
  ORDER_SLUG.deacon,
  GENERIC_HOLY_ORDERS,
];

/** Every milestone slug that records a sacrament: Holy Orders' four, or the one preset. */
export function slugsOf(key: SacramentKey): readonly string[] {
  return key === "holyOrders" ? HOLY_ORDERS_SLUGS : [PRESET_SLUG[key]];
}

/** The sacrament a page of /sacraments/<slug> is about, or null for any other page. */
export function sacramentForItem(itemSlug: string): SacramentKey | null {
  return SACRAMENT_KEYS.find((key) => ITEM_SLUG[key] === itemSlug) ?? null;
}

/** The milestone recorded for a sacrament: its slug and its stored English title. */
export function presetFor(key: Exclude<SacramentKey, "holyOrders">): {
  slug: string;
  title: string;
};
export function presetFor(key: "holyOrders", degree: Degree): { slug: string; title: string };
export function presetFor(key: SacramentKey, degree?: Degree): { slug: string; title: string } {
  const slug = key === "holyOrders" ? ORDER_SLUG[degree ?? "deacon"] : PRESET_SLUG[key];
  const preset = MILESTONE_PRESETS.sacrament.find((p) => p.slug === slug)!;
  return { slug: preset.slug, title: preset.title };
}

/** What a page needs of a milestone; tier as the website ("SACRAMENT") or v1 ("sacrament") has it. */
export type MilestoneLike = { id: string; tier: string; slug: string };

/** A sacrament received: which, Holy Orders' order (null for the one of before), and its record. */
export type Received = { key: SacramentKey; degree: Degree | null; id: string; slug: string };

function keyOf(slug: string): { key: SacramentKey; degree: Degree | null } | null {
  if (HOLY_ORDERS_SLUGS.includes(slug)) {
    const degree = DEGREES.find((d) => ORDER_SLUG[d] === slug) ?? null;
    return { key: "holyOrders", degree };
  }
  const key = (Object.keys(PRESET_SLUG) as Exclude<SacramentKey, "holyOrders">[]).find(
    (k) => PRESET_SLUG[k] === slug,
  );
  return key ? { key, degree: null } : null;
}

/**
 * The sacraments received, in the Catechism's order, each once. Holy Orders is the highest
 * order recorded: a member may hold two for a while, as when an order was changed on a
 * phone that was offline. Spiritual and personal milestones are not sacraments.
 */
export function receivedSacraments(milestones: readonly MilestoneLike[]): Received[] {
  const found = new Map<SacramentKey, Received>();
  const rank = (slug: string) => HOLY_ORDERS_SLUGS.indexOf(slug);
  for (const m of milestones) {
    if (m.tier.toUpperCase() !== "SACRAMENT") continue;
    const known = keyOf(m.slug);
    if (!known) continue;
    const there = found.get(known.key);
    if (there && (known.key !== "holyOrders" || rank(there.slug) <= rank(m.slug))) continue;
    found.set(known.key, { ...known, id: m.id, slug: m.slug });
  }
  return SACRAMENT_KEYS.flatMap((key) => {
    const r = found.get(key);
    return r ? [r] : [];
  });
}

/**
 * The dictionary key of a received sacrament's name, as Profile > Milestones names it:
 * "First Holy Communion", "First Confession", "Holy Orders: Priest", or "Holy Orders" for
 * the one of before.
 */
export function receivedNameKey(r: Pick<Received, "key" | "degree">): string {
  const slug =
    r.key === "holyOrders"
      ? r.degree
        ? ORDER_SLUG[r.degree]
        : GENERIC_HOLY_ORDERS
      : PRESET_SLUG[r.key];
  return `profile.milestones.preset.${slug}`;
}

/**
 * The dictionary key of the words a sacrament's add control draws (SacramentAddButton): its
 * name as Profile > Milestones gives it, but "Received Anointing of the Sick" for the Anointing
 * of the Sick. The page's loading placeholder holds the room of the same words
 * (DetailLoadingSkeleton), so the control lands where it stood.
 */
export function addWordsKey(key: SacramentKey): string {
  return key === "anointing" ? "sacraments.add.anointing" : receivedNameKey({ key, degree: null });
}

/**
 * The drawing of a received sacrament. The one Holy Orders of before shows the deacon's
 * book and stole, as the apps show it.
 */
export function medallionFor(r: Pick<Received, "key" | "degree">): MedallionName {
  switch (r.key) {
    case "reconciliation":
      return "confession";
    case "holyOrders":
      return r.degree ?? "deacon";
    default:
      return r.key;
  }
}
