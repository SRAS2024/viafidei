import type { DetailSkeletonShape } from "./TabLoadingSkeleton";

/**
 * What each kind of reading page opens with, for its loading placeholder: the parts its
 * page shows above the text, in order (see DetailLoadingSkeleton). Kept in one place,
 * beside each other, so a page that changes what it opens with changes its placeholder
 * here too. A part an item may or may not have (a saint's label over the name) is held
 * only when most items have it.
 *
 * The pages: prayers/[slug] (title, then the pray-along, Share and Favorite buttons, then
 * the prayer under its Latin chip), saints, doctors and popes (name, facts, buttons,
 * biography), guides (label, title, steps and minutes, buttons, a sentence), and the
 * PublishedDetail pages (label, title, facts, buttons, the summary).
 */
export const DETAIL_SHAPES = {
  prayer: { actions: ["prayAlong", "share", "favorite"], chips: 1, body: "prayer" },
  saint: { facts: 2 },
  doctor: { eyebrow: true, facts: 2 },
  pope: { facts: 2 },
  guide: { eyebrow: true, meta: true, lede: 3 },
  novena: { eyebrow: true, facts: 1, lede: 2 },
  devotion: { eyebrow: true, facts: 1, lede: 3 },
  ourLady: { eyebrow: true, facts: 2, lede: 3 },
  sacrament: { eyebrow: true, lede: 3 },
  rite: { facts: 2, lede: 2 },
  practice: { eyebrow: true, facts: 1, lede: 3 },
  liturgyEntry: { eyebrow: true, facts: 2, lede: 3 },
} as const satisfies Record<string, DetailSkeletonShape>;
