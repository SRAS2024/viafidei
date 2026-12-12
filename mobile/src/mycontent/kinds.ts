import type { ItemType } from "@/api/types";
import type { MessageKey, Translate } from "@/i18n";
import { doctorWords, saintWords } from "@/i18n/content";

/**
 * The website's favorites (src/app/profile/favorites/page.tsx GROUPS): each item type's filter
 * group (its chip, in the site's tab order, named by the navigation's own words) and what one
 * item of it is called on its card (search.type.*). Pure data.
 */
export const FAVORITE_GROUPS: readonly {
  key: string;
  label: MessageKey;
  one: MessageKey;
  types: readonly ItemType[];
}[] = [
  { key: "PRAYER", label: "site:nav.prayers", one: "site:search.type.prayer", types: ["prayer"] },
  { key: "SAINT", label: "site:nav.saintsTab", one: "site:search.type.saint", types: ["saint"] },
  {
    key: "APPARITION",
    label: "site:nav.spiritualGuidance",
    one: "site:search.type.ourLady",
    types: ["apparition", "marian-title"],
  },
  {
    key: "DEVOTION",
    label: "site:nav.devotions",
    one: "site:search.type.devotion",
    types: ["devotion"],
  },
  { key: "NOVENA", label: "site:nav.novenas", one: "site:search.type.novena", types: ["novena"] },
  { key: "GUIDE", label: "site:nav.guides", one: "site:search.type.guide", types: ["guide"] },
  {
    key: "SACRAMENT",
    label: "site:nav.sacraments",
    one: "site:search.type.sacrament",
    types: ["sacrament"],
  },
  {
    key: "SPIRITUAL_PRACTICE",
    label: "site:nav.spiritualLife",
    one: "site:search.type.spiritualLife",
    types: ["spiritual-practice"],
  },
  {
    key: "LITURGICAL",
    label: "site:nav.liturgy",
    one: "site:search.type.liturgy",
    types: ["liturgical"],
  },
  {
    key: "CHURCH_DOCUMENT",
    label: "site:nav.churchDocuments",
    one: "site:search.type.churchDocument",
    types: ["church-document"],
  },
  { key: "POPE", label: "site:nav.popes", one: "site:search.type.pope", types: ["pope"] },
  { key: "DOCTOR", label: "site:nav.doctors", one: "site:search.type.doctor", types: ["doctor"] },
  { key: "RITE", label: "site:nav.rites", one: "site:search.type.rite", types: ["rite"] },
  { key: "PARISH", label: "site:nav.parishes", one: "site:search.type.parish", types: ["parish"] },
  { key: "HISTORY", label: "site:nav.history", one: "site:nav.history", types: ["history-event"] },
];

/** Pure and tested: the group an item type is filtered under (Prayers for an unknown one). */
export function favoriteGroup(type: string): (typeof FAVORITE_GROUPS)[number] {
  return (
    FAVORITE_GROUPS.find((g) => (g.types as readonly string[]).includes(type)) ??
    FAVORITE_GROUPS[0]!
  );
}

/**
 * Pure and tested: what kind of page a card is of ("Prayer", "Novena"), in the reader's language.
 * In most of them the word for a saint and for a Doctor of the Church is a man's or a woman's:
 * theirs are src/i18n/content.ts's, true of the person whose page it is.
 */
export function kindWords(t: Translate, item: { type: string; slug?: string }): string {
  if (item.type === "saint") return saintWords(t);
  if (item.type === "doctor") return doctorWords(t, item.slug);
  return t(favoriteGroup(item.type).one);
}

const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .split(" ")
    .filter(Boolean);

const ENDINGS = ["s", "es", "al", "als"];
function sameWord(a: string, b: string): boolean {
  if (a === b) return true;
  const [shorter, longer] = a.length < b.length ? [a, b] : [b, a];
  return (
    shorter.length >= 5 &&
    longer.startsWith(shorter) &&
    ENDINGS.includes(longer.slice(shorter.length))
  );
}

/**
 * Pure and tested (the website's ContentCard rule): a line under a title that only repeats the
 * title's words ("Saint" under "Saint Agnes") says nothing, and is left off.
 */
export function lineRepeatsTitle(title: string, line: string): boolean {
  const titleWords = fold(title);
  const words = fold(line);
  return words.length > 0 && words.every((w) => titleWords.some((o) => sameWord(w, o)));
}
