import { guideOfKind, prayedItemType, type Reminder } from "@/reminders/model";
import { matchSacrament, SACRAMENT_GROUPS, type SacramentKey } from "@/screens/sections";
import type { Favorite } from "@/store/favorites";
import type { PrayingItem } from "./praying";

/**
 * The Saved tab's pages (1.3, T1), pure and tested: which of the member's things each page
 * shows. The tab's first page names five pages, in the owner's order: Prayers & Devotions,
 * Saved Readings, Saints, Sacraments and Journals.
 */
export const SAVED_PAGES = {
  prayers: "/saved/prayers-devotions",
  readings: "/saved/readings",
  saints: "/saved/saints",
  sacraments: "/saved/sacraments",
  journals: "/saved/journals",
} as const;

/** Favorites that belong in Prayers & Devotions (with the prayers the member prays). */
export const PRAYER_TYPES: readonly string[] = [
  "prayer",
  "devotion",
  "novena",
  "guide",
  "spiritual-practice",
];

/** Favorites that belong in Saints: the menu's Saints group (Our Lady, Doctors, popes too). */
export const SAINT_TYPES: readonly string[] = [
  "saint",
  "marian-title",
  "apparition",
  "doctor",
  "pope",
];

const keyOf = (f: { type: string; slug: string }) => `${f.type}:${f.slug}`;

/**
 * The favorite a prayed reminder is the same item as (`type:slug`): a prayer, a novena, a
 * devotion, a guide or a practice prayed each day, or the Rosary's or the Chaplet's guide for
 * those reminders. Null for an Hour, a moment of prayer and the day's readings.
 */
export function favoriteKeyOf(r: Reminder | undefined): string | null {
  if (!r) return null;
  const guide = guideOfKind(r.kind);
  if (guide) return `guide:${guide}`;
  if (r.kind === "prayer" && r.prayer?.slug) {
    return `${prayedItemType(r.prayer.type)}:${r.prayer.slug}`;
  }
  return null;
}

/** One card of Prayers & Devotions: a prayer prayed (with the favorite it is, if any), or a favorite. */
export type PrayersEntry =
  | { kind: "praying"; id: string; item: PrayingItem; favorite: Favorite | null }
  | { kind: "favorite"; id: string; favorite: Favorite };

/**
 * Prayers & Devotions: the prayers the member prays, in the order of the day (each with its
 * reminder's schedule), then the prayers, devotions, novenas, guides and practices they saved,
 * newest first. One card per item: a saved item that is also prayed is that prayer's card.
 */
export function prayersAndDevotions(
  praying: readonly PrayingItem[],
  favorites: readonly Favorite[],
): PrayersEntry[] {
  const saved = new Map(
    favorites.filter((f) => PRAYER_TYPES.includes(f.type)).map((f) => [keyOf(f), f]),
  );
  const used = new Set<string>();
  const out: PrayersEntry[] = [];
  for (const item of praying) {
    const key = favoriteKeyOf(item.reminder);
    const favorite = key && !used.has(key) ? (saved.get(key) ?? null) : null;
    if (favorite && key) used.add(key);
    out.push({ kind: "praying", id: item.id, item, favorite });
  }
  for (const [key, favorite] of saved) {
    if (used.has(key)) continue;
    used.add(key);
    out.push({ kind: "favorite", id: key, favorite });
  }
  return out;
}

/** Saints: the saints, Our Lady's titles and apparitions, Doctors and popes saved, newest first. */
export function savedSaints(favorites: readonly Favorite[]): Favorite[] {
  return favorites.filter((f) => SAINT_TYPES.includes(f.type));
}

const SACRAMENT_ORDER: readonly SacramentKey[] = SACRAMENT_GROUPS.flatMap((g) => g.keys);

/**
 * Sacraments: each saved sacrament page with its painting, in the Catechism's order (Baptism,
 * Confirmation, the Eucharist, Penance, the Anointing of the Sick, Holy Orders, Matrimony); a
 * saved sacrament page that is none of the seven (a page about the sacraments) after them, as a
 * plain card.
 */
export function savedSacraments(favorites: readonly Favorite[]): {
  painted: { key: SacramentKey; favorite: Favorite }[];
  plain: Favorite[];
} {
  const painted: { key: SacramentKey; favorite: Favorite }[] = [];
  const plain: Favorite[] = [];
  for (const f of favorites) {
    if (f.type !== "sacrament") continue;
    const key = f.withdrawn ? null : matchSacrament(f.slug, f.title);
    if (key) painted.push({ key, favorite: f });
    else plain.push(f);
  }
  painted.sort((a, b) => SACRAMENT_ORDER.indexOf(a.key) - SACRAMENT_ORDER.indexOf(b.key));
  return { painted, plain };
}

/** How many cards each page shows (the first page's quiet counts). */
export function savedCounts(
  praying: readonly PrayingItem[],
  favorites: readonly Favorite[],
  readings: number,
): { prayers: number; readings: number; saints: number; sacraments: number } {
  return {
    prayers: prayersAndDevotions(praying, favorites).length,
    readings,
    saints: savedSaints(favorites).length,
    sacraments: favorites.filter((f) => f.type === "sacrament").length,
  };
}

/**
 * The Journals card's quiet count: the journals kept on this phone (src/store/journals.ts),
 * once their list has come from the server. Before that, and while the server has no journals
 * yet, the card says no number: a count the phone does not know is never said ("0" would be
 * wrong for a member who writes on the website).
 */
export function savedJournalsCount(journals: {
  entries: readonly unknown[];
  fetched: boolean;
  unavailable: boolean;
}): number | undefined {
  return journals.fetched && !journals.unavailable ? journals.entries.length : undefined;
}
