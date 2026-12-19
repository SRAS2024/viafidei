/**
 * Item detail presenters (docs/api-v1.md §3.2, §5): one published row in, the
 * normalized payload an app renders out. Each type mirrors its website page (the
 * same facts, the same fields in the same order, the same prayers resolved, the
 * owner's page rules), reading every payload shape the website reads, older worker
 * shapes included (`prayerText` for `body`, `howToPractice`, day objects keyed
 * `text` / `prayer` / `content`, …), because it goes through the same helpers.
 *
 * Never returned: `_meta`, provenance, citations, checksums, authority levels, the
 * derived columns, slugs of cross-references (resolved to titles and URLs instead),
 * novena day meditations and intention prompts.
 */
import type { ChecklistContentType } from "@prisma/client";

import { apparitionFactItems, marianEyebrow, marianFactItems } from "@/app/our-lady/[slug]/facts";
import { doctorEyebrow, doctorFactItems } from "@/app/doctors/[slug]/facts";
import {
  documentFactItems,
  excerptIsReadable,
  liturgicalLine,
} from "@/app/liturgy-history/[slug]/facts";
import { popeFactItems } from "@/app/popes/[slug]/facts";
import { riteFactItems, riteSummaryIsFiller } from "@/app/rites/[slug]/facts";
import { saintFactItems } from "@/app/saints/[slug]/facts";
import {
  factLabel,
  translateDetailLabel,
  translateFacts,
} from "@/lib/content-shared/detail-labels";
import {
  fieldLabel,
  formatDurationMinutes,
  presentValue,
  type PresentedValue,
} from "@/lib/content-shared/field-presenters";
import { guideEyebrow } from "@/lib/content-shared/guide-categories";
import { categorizePrayer, prayerCategoryLabelIn } from "@/lib/content-shared/prayer-categories";
import {
  resolvePrayerLanguage,
  type PrayerWithVariants,
} from "@/lib/content-shared/prayer-language";
import {
  WIKIPEDIA_LICENSE,
  wikipediaEditionName,
  wikipediaTextSource,
} from "@/lib/content-shared/wikipedia-attribution";
import { publicDomainTextSource } from "@/lib/content-shared/public-domain-attribution";
import {
  itemNotices,
  noticeLine,
  type NoticeLine,
} from "@/lib/content-shared/sources/item-notices";
import {
  daysForMysterySet,
  isRosaryGuide,
  mysterySetForWeekday,
  ROSARY_MYSTERY_SETS,
  type MysterySetKey,
} from "@/lib/content-shared/rosary";
import {
  saintBiographyForDisplay,
  saintCardDetails,
  saintDetailEyebrow,
  saintPatronageList,
} from "@/lib/content-shared/saints";
import {
  novenaBackgroundForDisplay,
  novenaTimingFacts,
  parseSequence,
  toDisclosureItems,
  toGuideSteps,
} from "@/lib/content-shared/structured-content";
import {
  contentTypeLabel,
  listPublished,
  listPublishedBySlugs,
  type PublishedItem,
} from "@/lib/data/published";
import {
  loadNamedPrayers,
  loadPrayerSet,
  loadPrayersForText,
  publishedPrayerVariants,
} from "@/lib/data/prayer-sets";
import type { Locale } from "@/lib/i18n/locales";
import { createTranslator, type Translator } from "@/lib/i18n/translator";
import { displayItem, displayOverlay, displayPrayerVariants } from "@/lib/translation/display";
import { localizeItem, localizePrayers } from "@/lib/translation/localize";
import { englishWhereUntranslated, shownValueLang } from "@/lib/translation/shown-language";

import { apiTypeOf, itemUrl, type ApiType } from "../types";
import { presentParish, presentParishSubtitle } from "./parish";
import {
  mentionsIn,
  presentBlocks,
  presentPrayerText,
  type ApiBlock,
  type ApiPrayerText,
} from "./prayer-text";

/* ------------------------------------------------------------------ */
/*  Shapes                                                            */
/* ------------------------------------------------------------------ */

export interface ApiFact {
  label: string;
  value: string;
  /**
   * The language `value` is in: the stored record's English, or the reader's own for the few
   * values that are translated (a practice's tradition, when a novena is kept, visionaries).
   */
  valueLang: string;
  /** A fact that leads to other items ("Under the title", "Related saints"). */
  links?: ApiLink[];
}

export interface ApiLink {
  id: string;
  type: ApiType;
  slug: string;
  title: string;
  url: string;
}

export type ApiSectionContent =
  | { kind: "blocks"; blocks: ApiBlock[] }
  | { kind: "list"; items: string[]; ordered: boolean }
  | { kind: "pairs"; pairs: Array<{ label: string; value: string }> }
  | {
      kind: "disclosures";
      items: Array<{
        eyebrow: string | null;
        title: string;
        body: ApiBlock[];
        /**
         * The language this one's words are in, judged on its own as the website's page
         * judges each novena day: a novena whose first days are translated keeps the rest
         * in English, and says so (see ApiSection.lang).
         */
        lang: string;
        prayAlong?: PrayAlongTarget | null;
        /**
         * A novena day: the https page where those who hold the day's received text
         * publish it (a button that leaves the app), or null.
         */
        authorizedTextUrl?: string | null;
      }>;
      /**
       * Novena days: each day's title is that day's intention, shown apart from the
       * prayers the day prays (the Divine Mercy Novena). Absent on other disclosures.
       */
      dayTitlesAreIntentions?: boolean;
    }
  | { kind: "steps"; steps: ApiStep[] };

export interface ApiSection {
  /** Stable key: the payload field, or "guide-steps" etc. for a guide. */
  id: string;
  heading: string | null;
  headingLang: string;
  /**
   * The language the section's own words are in (its heading says its own in headingLang):
   * the reader's once they are translated, "en" while they are still the stored English,
   * "la" for a text in Latin. Judged field by field, as the website's page marks each one
   * (englishWhereUntranslated): one page can hold both, a French sacrament's title and
   * preparation translated and "What the Church teaches" still in English, while
   * `language.shown` says only that some of the page is the reader's.
   */
  lang: string;
  content: ApiSectionContent;
}

export interface ApiStep {
  order: number;
  title: string;
  body: ApiBlock[];
}

export interface PrayAlongTarget {
  kind: "prayer" | "novena" | "rosary" | "guide";
  slug?: string;
  day?: number;
  set?: MysterySetKey;
}

export interface ApiCredit {
  source: "wikipedia" | "catholic-encyclopedia-1913" | "roman-martyrology-1916";
  text: string;
  work: string;
  title: string | null;
  url: string;
  license: string | null;
  licenseUrl: string | null;
}

/**
 * A licence or copyright notice the item's page must carry (§3.2): the same line the
 * website prints at the page's foot, `url` the link it asks for (or null), `licenseUrl` the
 * licence an adaptation names (or null), `lang` the language `text` is in.
 */
export type ApiNotice = NoticeLine;

export interface ApiItemDetail {
  id: string;
  type: ApiType;
  slug: string;
  title: string;
  subtitle: string;
  version: number;
  updatedAt: string | null;
  url: string;
  share: { url: string; title: string };
  language: { requested: Locale; shown: string; machineTranslated: boolean; pending: number };
  body: Record<string, unknown>;
  related: Array<ApiLink & { relation: string }>;
  prayAlong: PrayAlongTarget | null;
  credit: ApiCredit | null;
  /** Notices a licence or a permission asks to stand on the page, beyond `credit` (1.3). */
  notices: ApiNotice[];
}

export interface PresentContext {
  locale: Locale;
  /** Weekday the reader is on (0 = Sunday), for today's Rosary set. */
  weekday?: number;
  /**
   * Filled while one item is presented (presentItem sets it): the slugs of the other
   * prayers its page shows in full, for the notices their source asks for.
   */
  prayersInFull?: Set<string>;
}

/* ------------------------------------------------------------------ */
/*  Shared helpers                                                    */
/* ------------------------------------------------------------------ */

function str(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function strList(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((v): v is string => typeof v === "string" && v.trim().length > 0)
    : [];
}

/** Letters and digits only, as PublishedDetail folds prose for "already said?". */
function foldProse(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

type FactSource = {
  label: string;
  value: unknown;
  /**
   * Given for a value the reader may see translated (shownValueLang): null when it is in the
   * reader's own language. Without it the value is the stored record's English.
   */
  valueLang?: string | null;
};

function factsFrom(items: ReadonlyArray<FactSource | null | undefined>, t: Translator): ApiFact[] {
  const out: ApiFact[] = [];
  for (const item of translateFacts(items, t)) {
    if (!item) continue;
    const value = typeof item.value === "string" ? item.value.trim() : "";
    if (!value) continue;
    const valueLang = item.valueLang === null ? t.locale : item.valueLang;
    out.push({ label: item.label, value, valueLang: valueLang ?? "en" });
  }
  return out;
}

function linkFact(label: string, links: ApiLink[], t: Translator): ApiFact | null {
  if (links.length === 0) return null;
  return {
    label: factLabel(label, t),
    value: links.map((l) => l.title).join(", "),
    valueLang: "en",
    links,
  };
}

/** Published items of one type behind a slug list, as links (one query). */
async function linksFor(contentType: ChecklistContentType, slugs: unknown): Promise<ApiLink[]> {
  const list = strList(slugs);
  if (list.length === 0) return [];
  const items = await listPublishedBySlugs(contentType, list).catch(() => []);
  return items.map((item) => ({
    id: item.id,
    type: apiTypeOf(item.contentType),
    slug: item.slug,
    title: item.title,
    url: itemUrl(item.contentType, item.slug),
  }));
}

function headingFor(label: string | null, t: Translator, locale: Locale) {
  if (!label) return { heading: null, headingLang: locale };
  const translated = factLabel(label, t);
  return {
    heading: translated,
    headingLang: translated !== label || locale === "en" ? locale : "en",
  };
}

/** A presented value → section content (text becomes reading blocks with mentions). */
function contentFrom(
  value: PresentedValue,
  prayers: readonly PrayerWithVariants[],
): ApiSectionContent {
  if (value.kind === "text") return { kind: "blocks", blocks: presentBlocks(value.text, prayers) };
  if (value.kind === "list") {
    return {
      kind: "list",
      ordered: value.ordered,
      items: value.items.flatMap((item) => (item.kind === "text" ? [item.text] : [])),
    };
  }
  return {
    kind: "pairs",
    pairs: value.pairs.flatMap((pair) =>
      pair.value.kind === "text" ? [{ label: pair.label, value: pair.value.text }] : [],
    ),
  };
}

interface SectionOptions {
  stored: Record<string, unknown>;
  shown: Record<string, unknown>;
  keys: readonly string[];
  headings?: Readonly<Record<string, string | null>>;
  prayers?: readonly PrayerWithVariants[];
  t: Translator;
  locale: Locale;
  /** Per-field content overrides (novena days, a sequence body). */
  custom?: Readonly<Record<string, (shownValue: unknown) => ApiSectionContent | null>>;
}

/** Never shown, as on the website (PublishedDetail's HIDDEN_FIELDS). */
const HIDDEN_FIELDS = new Set([
  "slug",
  "title",
  "summary",
  "citations",
  "sources",
  "catechismReferences",
  "sacramentKey",
  "riteKey",
  "feastMonth",
  "feastDayOfMonth",
  "wikidataQid",
  "relatedPrayers",
  "associatedPrayers",
  "relatedDevotions",
  "relatedPractices",
  "relatedSaints",
  "relatedGuides",
  "relatedDocuments",
  "provenance",
  "_meta",
  "machineTranslated",
  "contentSubtype",
]);

/** The page's fields, in the page's order, as sections (PublishedDetail's renderField). */
export function sectionsFor(opts: SectionOptions): ApiSection[] {
  const { stored, shown, keys, headings, prayers = [], t, locale, custom } = opts;
  const seenKeys = new Set<string>();
  const seenProse = new Set<string>();
  const out: ApiSection[] = [];
  for (const key of keys) {
    if (HIDDEN_FIELDS.has(key) || /(?:Slug|Slugs|Url|Id|Key)$/.test(key)) continue;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    const raw = stored[key];
    if (raw == null) continue;
    if (typeof raw === "string" && !raw.trim()) continue;
    if (Array.isArray(raw) && raw.length === 0) continue;
    if (typeof raw === "string" && raw.length >= 60) {
      const prose = foldProse(raw);
      if (seenProse.has(prose)) continue;
      seenProse.add(prose);
    }
    const value = shown[key] ?? raw;
    const label = headings && key in headings ? headings[key]! : fieldLabel(key);
    const head = headingFor(label, t, locale);
    let content: ApiSectionContent | null = null;
    if (custom?.[key]) content = custom[key]!(value);
    else {
      const disclosures = toDisclosureItems(value);
      if (disclosures) {
        const langs = disclosureLangs(locale, value, raw);
        content = {
          kind: "disclosures",
          items: disclosures.map((d, i) => ({
            eyebrow: d.eyebrow ?? null,
            title: d.title,
            body: presentBlocks(d.body, prayers, { matchCase: true }),
            lang: langs[i] ?? locale,
          })),
        };
      } else {
        const layout = presentValue(key, raw);
        if (!layout) continue;
        const presented = value === raw ? layout : (presentValue(key, value) ?? layout);
        content = contentFrom(presented, prayers);
      }
    }
    if (!content) continue;
    out.push({ id: key, ...head, lang: contentLang(locale, value, raw), content });
  }
  return out;
}

/**
 * The language of words the reader sees, judged against the stored words they come from
 * (PublishedDetail's englishIf): the reader's own once translated, else "en", or "la" for a
 * text in Latin.
 */
function contentLang(locale: Locale, shown: unknown, stored: unknown): string {
  return englishWhereUntranslated(locale, shown, stored) ?? locale;
}

/**
 * Each disclosure's own language: PublishedDetail judges each novena day on its own, so a
 * novena whose first days are translated keeps the rest in English, and says so. One per
 * disclosure of the shown value, in order.
 */
function disclosureLangs(locale: Locale, shown: unknown, stored: unknown): string[] {
  const shownItems = toDisclosureItems(shown) ?? [];
  const whole = englishWhereUntranslated(locale, shown, stored);
  if (whole) return shownItems.map(() => whole);
  const storedItems = toDisclosureItems(stored) ?? [];
  return shownItems.map((d, i) => contentLang(locale, d, storedItems[i]));
}

/** The summary as a lede unless a shown field already says it (PublishedDetail). */
function ledeFor(
  stored: Record<string, unknown>,
  shown: Record<string, unknown>,
  keys: readonly string[],
): string | null {
  const summary = str(stored.summary);
  if (!summary) return null;
  const folded = foldProse(summary);
  const repeated = keys.some(
    (key) =>
      !HIDDEN_FIELDS.has(key) &&
      typeof stored[key] === "string" &&
      foldProse(stored[key] as string).includes(folded),
  );
  return repeated ? null : (str(shown.summary) ?? summary);
}

/**
 * The lede with the language it is in (PublishedDetail marks the lede by itself: a summary
 * still in English under a translated title is English): `ledeLang` is null with no lede.
 */
function ledeWithLang(
  lede: string | null,
  stored: Record<string, unknown>,
  locale: Locale,
): { lede: string | null; ledeLang: string | null } {
  return { lede, ledeLang: lede === null ? null : contentLang(locale, lede, str(stored.summary)) };
}

function eyebrowOf(
  label: string | null | undefined,
  title: string,
  t: Translator,
  slug?: string,
): string | null {
  if (!label) return null;
  if (foldProse(title).startsWith(foldProse(label))) return null;
  return translateDetailLabel(label, t, { slug });
}

/**
 * The prayers a page lists, in the reader's language, as API prayer texts. Each is noted
 * in `ctx.prayersInFull`, since the page shows its words in full.
 */
async function prayerTexts(
  prayers: readonly PrayerWithVariants[],
  ctx: PresentContext,
): Promise<{ localized: PrayerWithVariants[]; texts: ApiPrayerText[] }> {
  for (const prayer of prayers) ctx.prayersInFull?.add(prayer.slug);
  const localized = await localizePrayers(prayers, { locale: ctx.locale });
  return { localized, texts: localized.map((p) => presentPrayerText(p, ctx.locale)) };
}

function creditFor(item: PublishedItem): ApiCredit | null {
  const wiki = wikipediaTextSource(item.contentType, item.payload);
  if (wiki) {
    const work = wikipediaEditionName(wiki.lang);
    return {
      source: "wikipedia",
      text: `Text from ${work} (${wiki.title}), ${WIKIPEDIA_LICENSE.name}`,
      work,
      title: wiki.title,
      url: wiki.url,
      license: WIKIPEDIA_LICENSE.name,
      licenseUrl: WIKIPEDIA_LICENSE.url,
    };
  }
  // The website names a public-domain source only on the pages that keep their source
  // lines (a Church document, a parish); no licence asks for it elsewhere.
  if (item.contentType === "CHURCH_DOCUMENT" || item.contentType === "PARISH") {
    const pd = publicDomainTextSource(item.payload);
    if (pd) {
      return {
        source: pd.source,
        text: `Text from ${pd.work}${pd.title ? ` (${pd.title})` : ""}`,
        work: pd.work,
        title: pd.title ?? null,
        url: pd.url,
        license: null,
        licenseUrl: null,
      };
    }
  }
  return null;
}

/* ------------------------------------------------------------------ */
/*  Per-type bodies                                                   */
/* ------------------------------------------------------------------ */

interface Built {
  body: Record<string, unknown>;
  related?: Array<ApiLink & { relation: string }>;
  prayAlong?: PrayAlongTarget | null;
}

type BodyBuilder = (args: {
  stored: PublishedItem;
  item: PublishedItem;
  shown: PublishedItem;
  t: Translator;
  ctx: PresentContext;
}) => Promise<Built>;

/** Fields from a generic PublishedDetail page: eyebrow, lede, facts, sections. */
function generic(
  args: Parameters<BodyBuilder>[0],
  page: {
    eyebrow?: string | null;
    lede?: boolean;
    facts?: ApiFact[];
    keys: readonly string[];
    headings?: Readonly<Record<string, string | null>>;
    prayers?: readonly PrayerWithVariants[];
    custom?: SectionOptions["custom"];
  },
): Record<string, unknown> {
  const { item, shown, t, ctx } = args;
  return {
    eyebrow: page.eyebrow ?? null,
    ...ledeWithLang(
      page.lede === false ? null : ledeFor(item.payload, shown.payload, page.keys),
      item.payload,
      ctx.locale,
    ),
    facts: page.facts ?? [],
    sections: sectionsFor({
      stored: item.payload,
      shown: shown.payload,
      keys: page.keys,
      headings: page.headings,
      prayers: page.prayers,
      t,
      locale: ctx.locale,
      custom: page.custom,
    }),
  };
}

const prayerBody: BodyBuilder = async ({ stored, item, t, ctx }) => {
  const payload = stored.payload;
  const variants = displayPrayerVariants(item, (p) => publishedPrayerVariants(stored.slug, p));
  const storedVariants = publishedPrayerVariants(stored.slug, payload);
  const prayerType = str(payload.prayerType);
  const category = categorizePrayer({
    title: stored.title,
    prayerType: prayerType ?? undefined,
    body: str(payload.body) ?? undefined,
    category: str(payload.category) ?? undefined,
  });
  const named = await loadNamedPrayers(
    [resolvePrayerLanguage(storedVariants, null).vernacular?.text ?? ""],
    { matchCase: true, exclude: stored.slug },
  );
  const { localized, texts } = await prayerTexts(named, ctx);
  const shownTitle = displayItem(item).title;
  const prayer = presentPrayerText(
    {
      slug: stored.slug,
      title: shownTitle,
      variants,
      titleTranslated: shownTitle !== stored.title,
    },
    ctx.locale,
  );
  return {
    body: {
      prayerType,
      isLitany: prayerType === "litany",
      category,
      // In the reader's language, as the website's prayer cards name it.
      categoryLabel: category !== "general" ? prayerCategoryLabelIn(t, category) : null,
      prayer: {
        ...prayer,
        variants: prayer.variants.map((v) => ({
          ...v,
          mentions: mentionsIn(v.text, localized.length ? localized : named, { matchCase: true }),
        })),
      },
      namedPrayers: texts,
    },
    prayAlong: variants.length > 0 ? { kind: "prayer", slug: stored.slug } : null,
  };
};

const saintBody: BodyBuilder = async (args) => {
  const { stored, item, t } = args;
  const payload = stored.payload;
  const label = saintDetailEyebrow(item.payload, item.title, item.slug);
  const facts = factsFrom(
    saintFactItems(
      { ...payload, feastMonth: stored.feastMonth, feastDayOfMonth: stored.feastDayOfMonth },
      t,
    ),
    t,
  );
  const status = str(payload.canonizationStatus);
  return {
    body: {
      name: displayItem(item).title,
      status:
        status === "beatified"
          ? "blessed"
          : status === "venerable"
            ? "venerable"
            : status === "servant_of_god"
              ? "servant-of-god"
              : "saint",
      feastDay:
        stored.feastMonth && stored.feastDayOfMonth
          ? { month: stored.feastMonth, day: stored.feastDayOfMonth }
          : null,
      // The same cleaned list the page's Patronage fact is built from (and the legacy
      // single `patronage` string when there is no list).
      patronages: saintPatronageList(saintCardDetails(payload).patronages),
      ...generic(args, {
        eyebrow: label ? translateDetailLabel(label, t, { slug: item.slug }) : null,
        lede: false,
        facts,
        keys: ["biography", "background"],
        headings: { biography: null, background: null },
      }),
    },
  };
};

const popeBody: BodyBuilder = async (args) => {
  const { item, t } = args;
  return {
    body: generic(args, {
      eyebrow: /^pope\b/i.test(item.title) ? null : eyebrowOf("Pope", item.title, t),
      lede: false,
      facts: factsFrom(popeFactItems(item.title, item.payload), t),
      keys: ["background"],
      headings: { background: null },
    }),
  };
};

const doctorBody: BodyBuilder = async (args) => {
  const { stored, item, t } = args;
  return {
    body: generic(args, {
      eyebrow: eyebrowOf(doctorEyebrow(item.payload), item.title, t, item.slug),
      lede: false,
      facts: factsFrom(
        doctorFactItems({
          ...item.payload,
          feastMonth: stored.feastMonth,
          feastDayOfMonth: stored.feastDayOfMonth,
        }),
        t,
      ),
      keys: ["background"],
      headings: { background: null },
    }),
    related: (await linksFor("SAINT", [item.payload.saintSlug])).map((l) => ({
      ...l,
      relation: "saint",
    })),
  };
};

const riteBody: BodyBuilder = async (args) => {
  const { item, t } = args;
  return {
    body: generic(args, {
      eyebrow: /\brite\b/i.test(item.title) ? null : eyebrowOf("Rite", item.title, t),
      lede: !riteSummaryIsFiller(item.payload),
      facts: factsFrom(riteFactItems(item.payload), t),
      keys: ["history", "background"],
    }),
  };
};

const sacramentBody: BodyBuilder = async (args) => {
  const { item, t } = args;
  return {
    body: generic(args, {
      eyebrow: item.subtitle ? translateDetailLabel(item.subtitle, t) : null,
      keys: [
        "theologicalOverview",
        "institution",
        "matterAndForm",
        "minister",
        "recipient",
        "effects",
        "preparation",
      ],
    }),
  };
};

const marianTitleBody: BodyBuilder = async (args) => {
  const { item, t, ctx } = args;
  const [apparitions, set] = await Promise.all([
    linksFor("APPARITION", [item.payload.associatedApparitionSlug]),
    loadPrayerSet(item.payload.associatedPrayers),
  ]);
  const { localized, texts } = await prayerTexts(set, ctx);
  return {
    body: {
      ...generic(args, {
        eyebrow: eyebrowOf(marianEyebrow(item.payload), item.title, t),
        facts: [
          ...factsFrom(marianFactItems(item.payload), t),
          ...[
            linkFact(apparitions.length === 1 ? "Apparition" : "Apparitions", apparitions, t),
          ].filter((f): f is ApiFact => f !== null),
        ],
        keys: ["origin", "theologicalSignificance", "iconographyNotes"],
        headings: { iconographyNotes: "Iconography" },
        prayers: localized,
      }),
      prayers: texts,
      prayersOrdered: false,
      prayersHeading: factLabel("Prayers", t),
    },
    related: apparitions.map((l) => ({ ...l, relation: "apparition" })),
  };
};

const apparitionBody: BodyBuilder = async (args) => {
  const { item, shown, t, ctx } = args;
  const titles = await linksFor("MARIAN_TITLE", [item.payload.associatedMarianTitleSlug]);
  const visionaries = strList(shown.payload.visionaries);
  return {
    body: {
      ...generic(args, {
        eyebrow: /^apparitions?\b/i.test(item.title)
          ? null
          : eyebrowOf("Apparition", item.title, t),
        facts: [
          ...factsFrom(apparitionFactItems(item.payload), t),
          ...factsFrom(
            [
              {
                label: "Visionaries",
                value: visionaries.join(", "),
                valueLang: shownValueLang(
                  ctx.locale,
                  shown.payload.visionaries,
                  item.payload.visionaries,
                ),
              },
            ],
            t,
          ),
          ...[linkFact("Under the title", titles, t)].filter((f): f is ApiFact => f !== null),
        ],
        keys: ["background", "messageHighlights"],
      }),
      visionaries,
      approvedStatus: str(item.payload.approvedStatus) ?? str(item.payload.approvalStatus),
    },
    related: titles.map((l) => ({ ...l, relation: "marian-title" })),
  };
};

/** A novena's background as the website says it (before translation, as the page does). */
export function novenaForDisplay(item: PublishedItem): PublishedItem {
  const background = item.payload.background;
  if (typeof background !== "string") return item;
  return {
    ...item,
    payload: { ...item.payload, background: novenaBackgroundForDisplay(background) },
  };
}

/** A novena day's link to its authorized text: https only, as the website's page reads it. */
export function authorizedTextUrlOf(day: unknown): string | null {
  if (typeof day !== "object" || day === null) return null;
  const url = (day as Record<string, unknown>).authorizedTextUrl;
  return typeof url === "string" && /^https:\/\/[^\s]+$/.test(url) ? url : null;
}

const novenaBody: BodyBuilder = async (args) => {
  const { item, shown, t, ctx } = args;
  const dayTexts = (toDisclosureItems(item.payload.days) ?? []).map((d) => d.body);
  const { prayers: named, ordered } = await loadPrayersForText(
    item.payload.relatedPrayers,
    dayTexts,
    {
      matchCase: true,
    },
  );
  const { localized, texts } = await prayerTexts(named, ctx);
  // The reader's days where they read as days, else the stored ones.
  const shownDays = toDisclosureItems(shown.payload.days) ? shown.payload.days : item.payload.days;
  const days = toDisclosureItems(shownDays) ?? [];
  const dayLangs = disclosureLangs(ctx.locale, shownDays, item.payload.days);
  // Read from the stored record, not the translated one: a link is never translated.
  // toDisclosureItems keeps one item per stored day, so the indexes line up.
  const storedDays = Array.isArray(args.stored.payload.days) ? args.stored.payload.days : [];
  const dayTitlesAreIntentions = args.stored.payload.dayTitlesAreIntentions === true;
  return {
    body: {
      ...generic(args, {
        facts: factsFrom(
          novenaTimingFacts(shown.payload.typicalStartDate).map((fact) => ({
            ...fact,
            valueLang: shownValueLang(
              ctx.locale,
              shown.payload.typicalStartDate,
              item.payload.typicalStartDate,
            ),
          })),
          t,
        ),
        keys: ["purpose", "intentions", "days", "background"],
        prayers: localized,
        custom: {
          // Each day: its title (the eyebrow "Day N") and its prayer, never the
          // meditation or the intention prompt (the owner's rule), with the link to
          // the day's authorized text where the record gives one, as the page does.
          days: () => ({
            kind: "disclosures",
            dayTitlesAreIntentions,
            items: days.map((d, i) => ({
              eyebrow: d.eyebrow ?? null,
              title: d.title,
              body: presentBlocks(d.body, localized, { matchCase: true }),
              lang: dayLangs[i] ?? ctx.locale,
              prayAlong: { kind: "novena", slug: item.slug, day: i + 1 },
              authorizedTextUrl: authorizedTextUrlOf(storedDays[i]),
            })),
          }),
        },
      }),
      prayers: texts,
      prayersOrdered: ordered,
      prayersHeading: "Prayers of this novena",
    },
    prayAlong: days.length > 0 ? { kind: "novena", slug: item.slug, day: 1 } : null,
  };
};

const INSTRUCTION_FIELDS = ["howToPractice", "practiceInstructions", "practiceText"] as const;

function devotionName(title: string): string {
  return title
    .replace(/\([^)]*\)/g, " ")
    .replace(/^\s*(?:the\s+)?(?:devotion\s+to\s+(?:the\s+)?)?/i, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

const devotionBody: BodyBuilder = async (args) => {
  const { item, t, ctx } = args;
  const instructions = INSTRUCTION_FIELDS.map((key) => item.payload[key]).filter(
    (v): v is string => typeof v === "string",
  );
  const { prayers: named, ordered } = await loadPrayersForText(
    item.payload.relatedPrayers,
    instructions,
  );
  const { localized, texts } = await prayerTexts(named, ctx);
  const background = str(item.payload.background);
  const howToPray = INSTRUCTION_FIELDS.filter((key) => {
    const value = item.payload[key];
    return typeof value === "string" && value.trim() !== background;
  });
  const backgroundLeads = howToPray.length === 0 && localized.length === 0;
  const minutes = item.payload.durationMinutes;
  const name = devotionName(item.title);
  const guides =
    name.length < 4
      ? []
      : (await listPublished("GUIDE").catch(() => [] as PublishedItem[])).filter(
          (g) =>
            Array.isArray(g.payload.relatedDevotions) &&
            g.payload.relatedDevotions.includes(item.slug) &&
            g.title.toLowerCase().includes(name),
        );
  const guideLinks = guides.map((g) => ({
    id: g.id,
    type: "guide" as const,
    slug: g.slug,
    title: g.title,
    url: itemUrl("GUIDE", g.slug),
    relation: "guide",
  }));
  return {
    body: {
      ...generic(args, {
        facts:
          typeof minutes === "number"
            ? factsFrom([{ label: "Duration", value: formatDurationMinutes(minutes) }], t)
            : [],
        keys: [...howToPray, "background"],
        headings: {
          background: backgroundLeads ? null : "Background",
          practiceText: "Prayer",
          howToPractice: "How to practice",
          practiceInstructions: "How to practice",
        },
        prayers: localized,
        custom: {
          practiceText: (value) =>
            typeof value === "string"
              ? { kind: "blocks", blocks: [{ kind: "spoken", lines: value.split("\n") }] }
              : null,
        },
      }),
      prayers: texts,
      prayersOrdered: ordered,
      prayersHeading: "Prayers of this devotion",
      guide: guideLinks[0] ?? null,
    },
    related: guideLinks,
  };
};

function practiceKind(subtitle: string | null | undefined): string | undefined {
  const [kind, rest] = (subtitle ?? "").split(" · ");
  return rest && kind && kind !== "Spiritual practice" ? kind : undefined;
}

const practiceBody: BodyBuilder = async (args) => {
  const { item, shown, t, ctx } = args;
  const instructions = item.payload.instructions;
  const { prayers: named, ordered } = await loadPrayersForText(
    item.payload.relatedPrayers,
    typeof instructions === "string" ? [instructions] : [],
  );
  const { localized, texts } = await prayerTexts(named, ctx);
  const minutes = item.payload.durationMinutes;
  const { tradition, frequency } = shown.payload;
  return {
    body: {
      ...generic(args, {
        eyebrow: eyebrowOf(practiceKind(item.subtitle), item.title, t),
        facts: factsFrom(
          [
            typeof tradition === "string"
              ? {
                  label: "Tradition",
                  value: tradition,
                  valueLang: shownValueLang(ctx.locale, tradition, item.payload.tradition),
                }
              : null,
            typeof minutes === "number"
              ? { label: "Duration", value: formatDurationMinutes(minutes) }
              : null,
            typeof frequency === "string"
              ? {
                  label: "When",
                  value: frequency,
                  valueLang: shownValueLang(ctx.locale, frequency, item.payload.frequency),
                }
              : null,
          ],
          t,
        ),
        keys: ["instructions", "background"],
        headings: { instructions: "How to practice" },
        prayers: localized,
      }),
      prayers: texts,
      prayersOrdered: ordered,
      prayersHeading: factLabel("Prayers", t),
    },
  };
};

const documentBody: BodyBuilder = async (args) => {
  const { item, t } = args;
  const url = str(item.payload.canonicalUrl);
  return {
    body: {
      ...generic(args, {
        facts: factsFrom(documentFactItems(item.payload), t),
        keys: excerptIsReadable(item.payload.bodyExcerpt)
          ? ["bodyExcerpt", "keyThemes"]
          : ["keyThemes"],
      }),
      documentType: str(item.payload.documentType),
      fullTextUrl: url && /^https?:\/\//i.test(url) ? url : null,
    },
  };
};

const liturgicalBody: BodyBuilder = async (args) => {
  const { item, t } = args;
  const saints = await linksFor("SAINT", item.payload.associatedSaintSlugs);
  const { kind, facts } = liturgicalLine(item.payload, item.title);
  const sequence = typeof item.payload.body === "string" ? parseSequence(item.payload.body) : null;
  return {
    body: {
      ...generic(args, {
        eyebrow: kind ? translateDetailLabel(kind, t) : null,
        facts: [
          ...factsFrom(facts, t),
          ...[linkFact(saints.length === 1 ? "Related saint" : "Related saints", saints, t)].filter(
            (f): f is ApiFact => f !== null,
          ),
        ],
        keys: ["body", "associatedReadings"],
        headings: { body: null, associatedReadings: "Readings" },
        custom: sequence
          ? {
              body: () => ({
                kind: "steps",
                steps: sequence.steps.map((s) => ({
                  order: s.order,
                  title: s.title ?? "",
                  body: presentBlocks(s.body),
                })),
              }),
            }
          : undefined,
      }),
      sequenceLead: sequence?.lead ? presentBlocks(sequence.lead) : [],
      kind: str(item.payload.kind),
    },
    related: saints.map((l) => ({ ...l, relation: "saint" })),
  };
};

/** The Rosary's mysteries as the guide shows them (English, as on the website). */
export function rosarySets(slug: string, weekday?: number) {
  return {
    todaySet: mysterySetForWeekday(weekday ?? new Date().getUTCDay()),
    lang: "en",
    sets: ROSARY_MYSTERY_SETS.map((set) => ({
      key: set.key,
      name: set.label,
      days: daysForMysterySet(set.key),
      mysteries: set.mysteries.map((m, i) => ({ number: i + 1, ...m })),
      prayAlong: { kind: "guide" as const, slug, set: set.key },
    })),
  };
}

const guideBody: BodyBuilder = async ({ item, shown, t, ctx }) => {
  const payload = item.payload;
  const shownPayload = shown.payload;
  const { localized, texts } = await prayerTexts(await loadPrayerSet(payload.relatedPrayers), ctx);
  const steps = toGuideSteps(shownPayload.steps) ?? toGuideSteps(payload.steps) ?? [];
  const intro = str(shownPayload.intro);
  const whenToPray = str(shownPayload.whenToPray);
  const whatYouNeed = strList(shownPayload.whatYouNeed);
  const tips = strList(shownPayload.tips);
  const rosary = isRosaryGuide(payload);
  const head = (label: string) => headingFor(label, t, ctx.locale);
  // Each field in the language it is in, as the guide's page marks each one.
  const langOf = (key: string) => contentLang(ctx.locale, shownPayload[key], payload[key]);
  const sections: ApiSection[] = [];
  if (intro)
    sections.push({
      id: "guide-intro",
      heading: null,
      headingLang: ctx.locale,
      lang: langOf("intro"),
      content: { kind: "blocks", blocks: presentBlocks(intro, localized) },
    });
  if (whatYouNeed.length)
    sections.push({
      id: "guide-what-you-need",
      ...head("What you need"),
      lang: langOf("whatYouNeed"),
      content: { kind: "list", items: whatYouNeed, ordered: false },
    });
  if (whenToPray)
    sections.push({
      id: "guide-when",
      ...head("When to pray it"),
      lang: langOf("whenToPray"),
      content: { kind: "blocks", blocks: presentBlocks(whenToPray, localized) },
    });
  if (steps.length)
    sections.push({
      id: "guide-steps",
      ...head("Steps"),
      lang: langOf("steps"),
      content: {
        kind: "steps",
        steps: steps.map((s) => ({
          order: s.order,
          title: s.title,
          body: presentBlocks(s.body, localized),
        })),
      },
    });
  if (tips.length)
    sections.push({
      id: "guide-tips",
      ...head("Tips"),
      lang: langOf("tips"),
      content: { kind: "list", items: tips, ordered: false },
    });
  const minutes = typeof payload.durationMinutes === "number" ? payload.durationMinutes : null;
  return {
    body: {
      kind: str(payload.kind),
      eyebrow: translateDetailLabel(guideEyebrow(payload), t),
      ...ledeWithLang(str(shownPayload.summary), payload, ctx.locale),
      stepCount: steps.length,
      durationMinutes: minutes,
      durationLabel: minutes != null ? formatDurationMinutes(minutes) : null,
      sections,
      // The page's structure in order, for an app's "jump to" links.
      outline: [
        ...sections.filter((s) => s.heading).map((s) => ({ id: s.id, title: s.heading })),
        ...(rosary ? [{ id: "guide-mysteries", title: "The Mysteries" }] : []),
        ...(texts.length ? [{ id: "guide-prayers", title: "Prayers of this guide" }] : []),
      ],
      rosary: rosary ? rosarySets(item.slug, ctx.weekday) : null,
      prayers: texts,
      prayersOrdered: true,
      prayersHeading: "Prayers of this guide",
    },
    // A Rosary guide prays from its mysteries; other guides from the page's button.
    prayAlong: rosary
      ? {
          kind: "guide",
          slug: item.slug,
          set: mysterySetForWeekday(ctx.weekday ?? new Date().getUTCDay()),
        }
      : localized.length > 0
        ? { kind: "guide", slug: item.slug }
        : null,
  };
};

const parishBody: BodyBuilder = async ({ stored, ctx }) => ({
  body: { ...(await presentParish(stored, ctx.locale)) },
});

const BUILDERS: Record<ChecklistContentType, BodyBuilder> = {
  PRAYER: prayerBody,
  SAINT: saintBody,
  POPE: popeBody,
  DOCTOR: doctorBody,
  RITE: riteBody,
  SACRAMENT: sacramentBody,
  MARIAN_TITLE: marianTitleBody,
  APPARITION: apparitionBody,
  NOVENA: novenaBody,
  DEVOTION: devotionBody,
  SPIRITUAL_PRACTICE: practiceBody,
  CHURCH_DOCUMENT: documentBody,
  LITURGICAL: liturgicalBody,
  GUIDE: guideBody,
  PARISH: parishBody,
};

/** The stored record as the page shows it, before translation (as the pages prepare it). */
function forDisplay(stored: PublishedItem): PublishedItem {
  if (stored.contentType === "SAINT") {
    const biography = stored.payload.biography;
    if (typeof biography !== "string") return stored;
    const shown = saintBiographyForDisplay(biography);
    return shown === biography
      ? stored
      : { ...stored, payload: { ...stored.payload, biography: shown } };
  }
  if (stored.contentType === "NOVENA") return novenaForDisplay(stored);
  return stored;
}

/** One published item as the API detail (§3.2). */
export async function presentItem(
  stored: PublishedItem & { updatedAt?: Date | null },
  ctx: PresentContext,
): Promise<ApiItemDetail> {
  const t = createTranslator(ctx.locale);
  const prepared = forDisplay(stored);
  const item =
    stored.contentType === "PARISH"
      ? prepared
      : ((await localizeItem(prepared, { locale: ctx.locale })) ?? prepared);
  const shown = displayItem(item);
  const overlay = displayOverlay(item);
  const prayersInFull = new Set<string>();
  const built = await BUILDERS[stored.contentType]({
    stored: prepared,
    item,
    shown,
    t,
    ctx: { ...ctx, prayersInFull },
  });
  const title =
    stored.contentType === "PARISH" && typeof built.body.name === "string"
      ? (built.body.name as string)
      : shown.title;
  const url = itemUrl(stored.contentType, stored.slug);
  // A parish's subtitle is built in the reader's language (its designation, town and
  // country's name, confirmed diocese); its name is a proper name and stays as written.
  const parish = stored.contentType === "PARISH";
  const subtitle = parish
    ? await presentParishSubtitle(stored, ctx.locale)
    : (shown.subtitle ?? "");
  return {
    id: stored.id,
    type: apiTypeOf(stored.contentType),
    slug: stored.slug,
    title,
    subtitle,
    version: stored.version,
    updatedAt: stored.updatedAt ? stored.updatedAt.toISOString() : null,
    url,
    share: { url, title },
    language: {
      requested: ctx.locale,
      shown: parish || overlay?.translated || overlay?.machineTranslated ? ctx.locale : "en",
      machineTranslated: overlay?.machineTranslated === true,
      pending: overlay?.pendingUnits ?? 0,
    },
    body: built.body,
    related: built.related ?? [],
    prayAlong: built.prayAlong ?? null,
    credit: creditFor(stored),
    notices: itemNotices(stored, prayersInFull).map((notice) => noticeLine(notice, t)),
  };
}

/** The human label for an item's type, as the website's search rows show it. */
export function typeLabelOf(item: {
  contentType: ChecklistContentType;
  subtype?: string | null;
}): string {
  return contentTypeLabel(item.contentType, item.subtype ?? null);
}
