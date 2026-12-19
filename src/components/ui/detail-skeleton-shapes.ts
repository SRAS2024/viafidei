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
 * biography), guides (label, a two-line title, steps and minutes, the pray-along, Share and
 * Favorite, a sentence: every guide but the Rosary prays its prayers from the top), and the
 * PublishedDetail pages (label, title, facts, buttons, the summary). A novena's title says
 * "Novena", so its page shows no label over it. Titles of guides, novenas and devotions
 * run to about 31-36 letters: two lines in the reading column from a phone to a desktop.
 * The seven sacraments' pages show their add control in place of Save, in words far longer
 * ("Received Anointing of the Sick"), which the placeholder holds for the page it stands for.
 */
export const DETAIL_SHAPES = {
  prayer: { actions: ["prayAlong", "share", "favorite"], chips: 1, body: "prayer" },
  saint: { facts: 2 },
  doctor: { eyebrow: true, facts: 2 },
  pope: { facts: 2 },
  guide: {
    eyebrow: true,
    titleLines: 2,
    meta: true,
    actions: ["prayAlong", "share", "favorite"],
    lede: 3,
  },
  novena: { titleLines: 2, facts: 2, lede: 2 },
  devotion: { eyebrow: true, titleLines: 2, lede: 3 },
  ourLady: { eyebrow: true, facts: 2, lede: 3 },
  sacrament: { eyebrow: true, actions: ["share", "sacramentAdd"], lede: 3 },
  rite: { facts: 2, lede: 2 },
  practice: { eyebrow: true, facts: 1, lede: 3 },
  liturgyEntry: { eyebrow: true, facts: 2, lede: 3 },
} as const satisfies Record<string, DetailSkeletonShape>;
