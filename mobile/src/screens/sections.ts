/**
 * The website's words for each section's page (1.2: the app's lists look like the website's
 * again). Pure data and tested: every section has an opening, in the website's order of
 * label, title and sentence (src/app/<section>/page.tsx PageHero), and the sacraments their
 * three groups (src/app/sacraments/groups.tsx).
 */
import type { ItemType, SectionKey } from "@/api/types";
import type { SacramentBadgeKey } from "@/components/SacramentBadges";
import type { MessageKey, Translate } from "@/i18n";
import { feastWords, lineWords, patronWords } from "@/i18n/content";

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

/**
 * The website's seven sacrament cards (src/app/sacraments/groups.tsx, SEVEN_SACRAMENTS): each
 * shown under its canonical name ("Holy Communion", "Confession"), not the published row's
 * ("The Holy Eucharist", "Reconciliation"), with its gold badge, and nothing else on the card.
 */
export const SACRAMENT_CARDS: Record<
  SacramentKey,
  { title: MessageKey; badge: SacramentBadgeKey }
> = {
  BAPTISM: { title: "sacrament.baptism", badge: "baptism" },
  CONFIRMATION: { title: "sacrament.confirmation", badge: "confirmation" },
  EUCHARIST: { title: "sacrament.eucharist", badge: "eucharist" },
  RECONCILIATION: { title: "sacrament.confession", badge: "confession" },
  ANOINTING: { title: "sacrament.anointing", badge: "anointing" },
  HOLY_ORDERS: { title: "sacrament.holyOrders", badge: "holy-orders" },
  MATRIMONY: { title: "sacrament.matrimony", badge: "matrimony" },
};

/** The website's cards that end on a quiet "Open →" (its list pages' `action`). */
export const OPEN_ACTION: ReadonlySet<SectionKey> = new Set<SectionKey>([
  "devotions",
  "novenas",
  "guides",
  "spiritual-life",
  "liturgy",
  "our-lady",
  "rites",
  "church-documents",
]);

/** The parts of an API subtitle ("Virgin, patron of the Americas · Feast January 1"). */
function subtitleParts(subtitle: string | undefined): string[] {
  return (subtitle ?? "")
    .split(" · ")
    .map((p) => p.trim())
    .filter(Boolean);
}

/**
 * Pure and tested: a saint card's lines as the website's (saintCardDetailLines): "Patron of …",
 * then "Feast day: …", read from the API's one-line subtitle ("Virgin, patron of the Americas
 * · Feast January 1"). A subtitle in another shape is kept as it is.
 */
export function saintCardLines(
  subtitle: string | undefined,
  t: Translate,
  slug?: string,
): string[] {
  const lines: string[] = [];
  for (const part of subtitleParts(subtitle)) {
    const feast = /^feast\s+(.+)$/i.exec(part);
    if (feast) {
      lines.push(feastWords(t, feast[1]!.trim()));
      continue;
    }
    const patron = /(?:^|,\s*)patron(?:ess)?\s+of\s+(.+)$/i.exec(part);
    if (patron) lines.push(patronWords(t, patron[1]!.trim()));
  }
  // No date and no patronage: the line as it came, its English said in the reader's language.
  const rest = lines.length ? "" : lineWords(t, subtitle ?? "", slug).trim();
  return rest ? [rest] : lines;
}

/**
 * Pure and tested: the lines under a card's title on a section's list, as the website's list
 * page builds its ContentCards (not the API's subtitle passed through):
 * - Prayers, Popes, Guides, Church Documents: their one fact (a category, a reign, a kind, a
 *   document's type), which the API sends as `meta`.
 * - Saints: "Patron of …" and "Feast day: …".
 * - Doctors: the Doctor's epithet ("Universal Doctor"), when he has one.
 * - Devotions, Spiritual Life, Liturgy, Our Lady: the kind of thing it is.
 * - Litanies, Novenas, Rites: no line (a novena's description and "Open →" follow).
 *
 * What the API words in English ("Since 2025", "Encyclical", "Marian devotion") is said in the
 * reader's language (src/i18n/content.ts).
 */
export function sectionCardLines(
  section: SectionKey,
  item: { subtitle?: string; meta?: readonly string[]; slug?: string },
  t: Translate,
): string[] {
  const said = (line: string) => lineWords(t, line, item.slug).trim();
  const meta = (item.meta ?? []).map(said).filter(Boolean);
  const parts = subtitleParts(item.subtitle);
  switch (section) {
    case "prayers":
    case "popes":
    case "guides":
    case "church-documents":
    case "litanies":
    case "novenas":
    case "rites":
      return meta;
    case "saints":
      return saintCardLines(item.subtitle, t, item.slug);
    case "doctors": {
      const epithet = /—\s*(.+)$/.exec(parts.find((p) => p.includes("—")) ?? "")?.[1]?.trim();
      return epithet && !/^doctor of the church$/i.test(epithet) ? [epithet] : [];
    }
    case "devotions":
    case "spiritual-life":
    case "liturgy":
    case "our-lady":
      return parts.length ? [said(parts[0]!)].filter(Boolean) : meta;
    default:
      return [said(item.subtitle ?? ""), ...meta].filter(Boolean);
  }
}
