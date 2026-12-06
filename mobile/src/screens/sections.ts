/**
 * The website's words for each section's page (1.2: the app's lists look like the website's
 * again). Pure data and tested: every section has an opening, in the website's order of
 * label, title and sentence (src/app/<section>/page.tsx PageHero), and the sacraments their
 * three groups (src/app/sacraments/groups.tsx).
 */
import type { ItemType, SectionKey } from "@/api/types";
import type { MessageKey } from "@/i18n";

export const SECTION_KEYS: ReadonlySet<SectionKey> = new Set<SectionKey>([
  "prayers",
  "litanies",
  "saints",
  "our-lady",
  "doctors",
  "popes",
  "sacraments",
  "parishes",
  "spiritual-life",
  "guides",
  "liturgy",
  "rites",
  "history",
  "church-documents",
  "devotions",
  "novenas",
]);

export type SectionHero = { eyebrow?: MessageKey; title: MessageKey; subtitle?: MessageKey };

/**
 * Each section's opening as the website words it. Where the website writes it in English
 * only (Our Lady, Doctors, Popes, Rites, Church Documents, Novenas, Parishes, History), the
 * app has the same words in its 12 languages (part v12c).
 */
const HEROES: Record<SectionKey, SectionHero> = {
  prayers: { eyebrow: "site:nav.prayers", title: "site:prayers.title" },
  litanies: {
    eyebrow: "site:litanies.eyebrow",
    title: "site:litanies.title",
    subtitle: "site:litanies.subtitle",
  },
  saints: {
    eyebrow: "site:nav.saints",
    title: "site:saints.title",
    subtitle: "site:saints.subtitle",
  },
  "our-lady": {
    eyebrow: "hero.ourLady.eyebrow",
    title: "site:nav.spiritualGuidance",
    subtitle: "hero.ourLady.subtitle",
  },
  doctors: {
    eyebrow: "hero.doctors.eyebrow",
    title: "site:nav.doctors",
    subtitle: "hero.doctors.subtitle",
  },
  popes: {
    eyebrow: "hero.popes.eyebrow",
    title: "site:nav.popes",
    subtitle: "hero.popes.subtitle",
  },
  sacraments: {
    eyebrow: "site:nav.sacraments",
    title: "site:sacraments.title",
    subtitle: "site:sacraments.subtitle",
  },
  parishes: {
    eyebrow: "site:home.ql.parish",
    title: "site:nav.parishes",
    subtitle: "hero.parishes.subtitle",
  },
  "spiritual-life": {
    eyebrow: "site:nav.spiritualLife",
    title: "site:spiritualLife.title",
    subtitle: "site:spiritualLife.subtitle",
  },
  guides: {
    eyebrow: "site:guides.eyebrow",
    title: "site:guides.title",
    subtitle: "site:guides.subtitle",
  },
  liturgy: {
    eyebrow: "site:nav.liturgy",
    title: "site:liturgy.title",
    subtitle: "site:liturgy.subtitle",
  },
  rites: {
    eyebrow: "hero.rites.eyebrow",
    title: "site:nav.rites",
    subtitle: "hero.rites.subtitle",
  },
  history: { title: "hero.history.title" },
  "church-documents": {
    eyebrow: "hero.documents.eyebrow",
    title: "site:nav.churchDocuments",
    subtitle: "hero.documents.subtitle",
  },
  devotions: {
    eyebrow: "site:nav.devotions",
    title: "site:devotions.title",
    subtitle: "site:devotions.subtitle",
  },
  novenas: {
    eyebrow: "hero.novenas.eyebrow",
    title: "site:nav.novenas",
    subtitle: "hero.novenas.subtitle",
  },
};

export function sectionHero(section: SectionKey): SectionHero {
  return HEROES[section];
}

/** The section an item's page belongs to (its Explore header searches there). */
const TYPE_SECTION: Partial<Record<ItemType, SectionKey>> = {
  prayer: "prayers",
  saint: "saints",
  "marian-title": "our-lady",
  apparition: "our-lady",
  doctor: "doctors",
  pope: "popes",
  sacrament: "sacraments",
  parish: "parishes",
  "spiritual-practice": "spiritual-life",
  guide: "guides",
  liturgical: "liturgy",
  rite: "rites",
  "church-document": "church-documents",
  devotion: "devotions",
  novena: "novenas",
};

/** The item page's segment (/prayers/…, /our-lady/…) → the section its search covers. */
const SEGMENT_SECTION: Record<string, SectionKey> = {
  prayers: "prayers",
  saints: "saints",
  "our-lady": "our-lady",
  devotions: "devotions",
  novenas: "novenas",
  guides: "guides",
  sacraments: "sacraments",
  "spiritual-life": "spiritual-life",
  "liturgy-history": "liturgy",
  popes: "popes",
  doctors: "doctors",
  rites: "rites",
  parishes: "parishes",
};

/** Pure and tested: which section an item page searches (its type first, else its segment). */
export function sectionForItem(segment: string, type?: ItemType | null): SectionKey | undefined {
  return (type ? TYPE_SECTION[type] : undefined) ?? SEGMENT_SECTION[segment];
}

export type SacramentKey =
  | "BAPTISM"
  | "EUCHARIST"
  | "CONFIRMATION"
  | "RECONCILIATION"
  | "ANOINTING"
  | "MATRIMONY"
  | "HOLY_ORDERS";

const SACRAMENT_TOKENS: { key: SacramentKey; tokens: string[] }[] = [
  { key: "BAPTISM", tokens: ["baptism"] },
  { key: "EUCHARIST", tokens: ["holy-communion", "communion", "eucharist"] },
  { key: "CONFIRMATION", tokens: ["confirmation"] },
  { key: "RECONCILIATION", tokens: ["confession", "reconciliation", "penance"] },
  { key: "ANOINTING", tokens: ["anointing"] },
  { key: "MATRIMONY", tokens: ["matrimony", "marriage"] },
  { key: "HOLY_ORDERS", tokens: ["holy-orders", "holy orders", "ordination"] },
];

/** Pure and tested: the sacrament a published row is (the website's matchSacrament). */
export function matchSacrament(slug: string, title: string): SacramentKey | null {
  const hay = `${slug} ${title}`.toLowerCase();
  return SACRAMENT_TOKENS.find((s) => s.tokens.some((tok) => hay.includes(tok)))?.key ?? null;
}

/** The Catechism's three groups, in its order (CCC 1212, 1421, 1534), as the website shows them. */
export const SACRAMENT_GROUPS: { key: string; title: MessageKey; keys: SacramentKey[] }[] = [
  {
    key: "initiation",
    title: "hero.sacraments.initiation",
    keys: ["BAPTISM", "CONFIRMATION", "EUCHARIST"],
  },
  { key: "healing", title: "hero.sacraments.healing", keys: ["RECONCILIATION", "ANOINTING"] },
  { key: "service", title: "hero.sacraments.service", keys: ["HOLY_ORDERS", "MATRIMONY"] },
];
