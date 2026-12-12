/**
 * Structured-knowledge ingestor registry.
 *
 * Each ingestor declares, for one content type: a SPARQL query that enumerates
 * the entities of that type from Wikidata, and a mapper that turns one result
 * row into a schema-valid `CuratedEntry` (fetching a Wikipedia abstract for the
 * narrative field where the schema wants one). Adding a content type is "add an
 * ingestor here" — the orchestrator (`ingest.ts`), the publish path, the cursor
 * and the learning signal are all type-agnostic.
 *
 * Accuracy stays paramount: a mapper returns null whenever the row can't yield
 * a complete record, and every produced entry still passes the strict content
 * schema and the full publish gate before anything goes live. Structured data
 * widens what the worker can *procure*; the gates still decide what publishes.
 *
 * POPE is the first ingestor: the line of Roman Pontiffs with their reign years
 * is historical, low-sensitivity, cross-checkable, and a real coverage gap
 * (a few dozen curated vs. 264 total). Doctrinally-sensitive types (a saint's
 * canonization status and feast day) follow once the two-source corroboration
 * layer is in place.
 */

import type { ChecklistContentType, SourceAuthorityLevel } from "@prisma/client";

import type { SourceReadLedger } from "./http";
import { bindingValue, qidOf, wikidataEntityUrl, type SparqlBinding } from "./wikidata";
import { fetchIntroForArticleUrl, fetchSummaryForArticleUrl } from "./wikipedia";
import { fetchArticleSource } from "./wikipedia-infobox";
import { parseWikipediaArticleUrl } from "./wikipedia-url";
import { fetchDocumentExcerpt } from "./document-excerpt";
import { isRejection, reject, type MapRejection, type MapResult } from "./reject";
import { splitOutsideBrackets, wholePhrases } from "@/lib/content-shared/brackets";
import { isSuppressedCult } from "@/lib/content-shared/suppressed-cults";
import {
  feastMentionIndexLocalized,
  feastStatedWithWording,
  feastWordedDays,
  firstFeastInText,
  parseFeastValue,
  type ParsedFeast,
} from "./corroboration";
import { CATHOLIC_ENCYCLOPEDIA } from "./catholic-encyclopedia";
import {
  SaintPublicDomainSources,
  type PublicDomainBiography,
  type SaintTextSource,
} from "./saint-pd-sources";
import {
  CATHOLIC_RELIGION_QIDS,
  CATHOLIC_STATUS_QIDS,
  GENERIC_SAINT_QID,
  deriveSaintType,
  hasCatholicReligion,
  hasNonCatholicReligion,
  parseSaintFacts,
  preferredAltArticle,
  resolveCanonizationStatus,
  saintDisplayTitle,
  saintFactsSparqlForQids,
  type CanonizationStatus,
} from "./saint-facts";

/**
 * What the orchestrator hands a mapper alongside its row. `reads` is the
 * entity's source-read ledger: a mapper passes it to every fetch it makes, so
 * a rejection reached after a read that never completed (an infobox fetch that
 * timed out reads exactly like an article with no infobox) can be told from a
 * rejection that describes the entity — see `mapSourceRow`.
 */
export interface IngestContext {
  reads?: SourceReadLedger;
}

export interface StructuredIngestor {
  /** The content type this ingestor publishes. */
  contentType: ChecklistContentType;
  /** Stable id for cursor + learning memory keys and logs. */
  id: string;
  /** Authority level recorded for the produced entries (honest to the source). */
  authorityLevel: SourceAuthorityLevel;
  /**
   * SPARQL SELECT enumerating entities. MUST be deterministically ordered so
   * the `LIMIT`/`OFFSET` cursor walks the whole corpus across passes.
   *
   * When `hydrate` is also present this query is the CHEAP first phase: it only
   * has to identify the entities on the page (and be ordered), because the
   * per-entity facts arrive from the hydration query instead.
   */
  sparql(limit: number, offset: number): string;
  /**
   * OPTIONAL second phase. Given the rows `sparql()` returned for one page,
   * produce a query that fetches the FULL per-entity facts for exactly those
   * entities (bound with `VALUES ?s { wd:Q… }`), or null when the page carries
   * no usable entity.
   *
   * Why two phases: a single query that both enumerates a corpus and computes
   * per-row aggregates (`OPTIONAL` + `GROUP_CONCAT`) forces the Query Service
   * to materialise and sort EVERY entity's aggregates before `ORDER BY` /
   * `OFFSET` can be honoured. Past a few thousand entities that exceeds WDQS's
   * own 60s execution cap and the query can never succeed at any offset. Split
   * in two, the expensive aggregate work runs over a bounded handful of
   * entities (a `VALUES` block), and the ordered enumeration stays a cheap
   * index walk. The row shape the mapper consumes is unchanged — the hydration
   * query projects exactly the columns the single query used to project.
   */
  hydrate?(enumerated: SparqlBinding[]): string | null;
  /**
   * Largest page this ingestor can process in one go, when that is SMALLER than
   * the orchestrator's configured batch. A two-phase ingestor MUST set it to
   * whatever its `hydrate()` can bind, because the cursor advances by the
   * ENUMERATED page size: enumerate 250 entities into a hydration that can only
   * bind 200 and the other 50 are stepped over and never published — a silent
   * loss that looks exactly like success. Clamping the batch keeps enumeration
   * and hydration the same width, so the walk stays exhaustive.
   */
  maxPageSize?: number;
  /**
   * Map one row → a curated-style entry, or an ATTRIBUTED rejection when it
   * can't yield one.
   *
   * The result type is `MapResult`, never `CuratedEntry | null`: a bare
   * `return null` here is a compile error, so a mapper physically cannot
   * discard a row without saying why. Every "no" goes through
   * `reject(code, detail?)` with a code from the closed `REJECTION_CODES`
   * set, and the orchestrator counts those codes into the pass histogram.
   */
  map(row: SparqlBinding, ctx: IngestContext): Promise<MapResult>;
  /**
   * CHEAP identity of a row — the slug/name the entry WOULD publish under and
   * the entity's QID — computed from the SPARQL row alone, with no network.
   * The orchestrator uses it to skip already-live rows BEFORE any Wikipedia
   * fetch, so a re-sweep of thousands of published rows costs one SPARQL call
   * per page and zero Wikipedia traffic. Optional; ingestors without it are
   * checked after mapping as before.
   */
  identify?(row: SparqlBinding): RowIdentity | null;
  /**
   * Authoritative source URLs the worker should ADD to its own discovery queue
   * from this row (e.g. an entity's official website) — the self-expansion of
   * the knowledge base: the worker learns new places to pull content from as it
   * ingests. Optional; returns [] when the row carries none.
   */
  discoveredSources?(row: SparqlBinding): string[];
  /**
   * True when the type's members ARE a curated set (the thirty-seven Doctors in
   * `knowledge/doctors.ts`, the rite registry in `knowledge/rites.ts`): this
   * ingestor may confirm that set but never adds to it.
   *
   * Curated rows carry no Wikidata QID, so the dedup against them rests on slug
   * and name alone, and Wikidata's labels are not the curated titles ("Pope
   * Gregory I" for Saint Gregory the Great, "Albertus Magnus" for Saint Albert
   * the Great, "Antiochene Rite" for the West Syriac Rite). An entity no live
   * row matches is therefore far more often a curated member under another name
   * than a new member, and publishing it would put a second page for the same
   * Doctor or rite on the site. The orchestrator holds every such entity
   * (`curated_set_unmatched`, remembered per QID like any other rejection), so a
   * sweep re-checks the set and names a newcomer — a newly declared Doctor —
   * for a curator to add, and publishes nothing.
   */
  curatedSet?: boolean;
}

/** What `identify` returns: any subset, all cheap. */
export interface RowIdentity {
  qid?: string;
  slug?: string;
  name?: string;
}

/** ASCII slug from a label (matches the curated knowledge slug convention). */
export function slugify(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Normalise a display name for cross-slug duplicate detection: strip honorific
 * prefixes (Saint, Pope, Blessed, …) and punctuation so "Pope Saint John Paul
 * II" and "Pope John Paul II" collapse to the same key, while distinguishing
 * tokens (regnal numbers, surnames) are kept.
 */
export function normalizeName(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\b(pope|saint|st|blessed|bl|venerable|ven|servant of god)\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

/**
 * Provenance of prose quoted verbatim from a Wikipedia article: which payload
 * fields carry it and which article it came from. The detail page reads it to
 * credit the article (text from Wikipedia is CC BY-SA 4.0 and must be
 * attributed) without having to guess from the citations.
 */
export function wikipediaTextProvenance(
  article: string,
  fields: readonly string[],
): Record<string, string> {
  const out: Record<string, string> = { article };
  for (const field of fields) out[field] = "wikipedia";
  return out;
}

/**
 * Reduce a rite / Church-sui-iuris name to its distinguishing core, dropping the
 * generic words ("rite", "(Greek) Catholic Church", …) so the structured slug
 * lines up with the curated convention (`rite-roman`, `rite-byzantine`, …).
 * This is the dedup safety net: a Wikidata "Byzantine Rite" maps to `rite-byzantine`
 * and collapses onto the curated entry instead of becoming a second page, while a
 * genuinely new sui iuris church ("Italo-Albanian") yields a fresh `rite-italo-albanian`.
 */
export function riteCoreSlug(label: string): string {
  const core = label
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .replace(
      /\b(rite|church|catholic|greek|ge'?ez|byzantine-rite|sui|iuris|eastern|major|archiepiscopal|metropolitan)\b/g,
      " ",
    )
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  return slugify(core);
}

/**
 * Entities Wikidata gives the papal position whose labels do not say they were
 * never Roman Pontiffs, so the "antipope" label test cannot catch them. The
 * Annuario Pontificio's line has 267 pontificates (Benedict IX counted three
 * times), i.e. 265 men; these three made the published catalogue overshoot it.
 */
export const NOT_ROMAN_PONTIFFS: ReadonlyMap<string, string> = new Map([
  ["Q243811", "Pope Joan is a medieval legend, not a historical pope"],
  [
    "Q383322",
    "Stephen (752) died before his consecration; the Annuario Pontificio has not counted him since 1961",
  ],
  ["Q117656", "Benedict X is listed as an antipope in the Annuario Pontificio"],
]);

/**
 * Popes whose curated page is titled by the name the Church remembers them by
 * ("Saint Leo the Great") while Wikidata's label is the regnal one ("Leo I"),
 * or whose Wikidata label lost its regnal number ("Pope John" for John XXIII).
 * Their names never normalize to the same key, so without this the ingest saw
 * a new pope and published a second page for each.
 */
const CURATED_POPE_SLUG_BY_QID: ReadonlyMap<string, string> = new Map([
  ["Q42887", "pope-saint-clement-i"],
  ["Q43954", "pope-saint-leo-the-great"],
  ["Q42827", "pope-saint-gregory-the-great"],
  ["Q170503", "pope-saint-nicholas-i"],
  ["Q23873", "pope-saint-john-xxiii"],
]);

function popeSlugFor(label: string, entity: string | undefined): string {
  const qid = entity ? qidOf(entity) : null;
  return (qid && CURATED_POPE_SLUG_BY_QID.get(qid)) || `pope-${slugify(label)}`;
}

const popeIngestor: StructuredIngestor = {
  contentType: "POPE",
  id: "wikidata-popes",
  // Honest to the immediate source: an aggregated reference graph (Wikidata +
  // Wikipedia), not a magisterial publication. The publish gate keys off QA /
  // evidence / score, not this level, so it never blocks; it only colours the
  // stored quality breakdown.
  authorityLevel: "TRUSTED_PUBLISHER",
  sparql: (limit, offset) =>
    `SELECT ?pope ?popeLabel (YEAR(?start) AS ?startYear) (YEAR(?end) AS ?endYear) ?birthName ?article ?website WHERE {
  ?pope p:P39 ?statement .
  ?statement ps:P39 wd:Q19546 .
  OPTIONAL { ?statement pq:P580 ?start . }
  OPTIONAL { ?statement pq:P582 ?end . }
  OPTIONAL { ?pope wdt:P1477 ?birthName . }
  OPTIONAL { ?pope wdt:P856 ?website . }
  OPTIONAL { ?article schema:about ?pope ; schema:isPartOf <https://en.wikipedia.org/> . }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en" . }
}
ORDER BY ?start ?pope
LIMIT ${limit} OFFSET ${offset}`,
  discoveredSources(row) {
    const website = bindingValue(row, "website");
    return website ? [website] : [];
  },
  identify(row) {
    const label = bindingValue(row, "popeLabel");
    if (!label || /^Q\d+$/.test(label)) return null;
    const title = /\bpope\b/i.test(label) ? label : `Pope ${label}`;
    const entity = bindingValue(row, "pope");
    return {
      qid: qidOf(entity) ?? undefined,
      slug: popeSlugFor(label, entity),
      name: title,
    };
  },
  async map(row, ctx) {
    const label = bindingValue(row, "popeLabel");
    const entity = bindingValue(row, "pope");
    const startYear = bindingValue(row, "startYear");
    // No usable label (the label service echoes the QID when none exists),
    // entity, or reign-start year → can't build a valid POPE record.
    if (!label) return reject("missing_required_field", "popeLabel");
    if (!entity) return reject("missing_required_field", "pope");
    if (!startYear) return reject("missing_required_field", "startYear");
    if (/^Q\d+$/.test(label)) return reject("no_english_label", label);
    // Wikidata tags ANTIPOPES with the papal position too — exclude them so the
    // count reflects the real line of Roman Pontiffs, not disputed claimants.
    if (/\bantipope\b/i.test(label)) return reject("antipope_excluded", label);
    const notPontiff = NOT_ROMAN_PONTIFFS.get(qidOf(entity) ?? "");
    if (notPontiff) return reject("antipope_excluded", notPontiff);

    // "Pope " only when the label doesn't already carry a papal title (and never
    // double-prefixes "Pope Saint …"); antipopes are already excluded above.
    const title = /\bpope\b/i.test(label) ? label : `Pope ${label}`;
    const endYear = bindingValue(row, "endYear");
    const birthName = bindingValue(row, "birthName");
    const article = bindingValue(row, "article");

    const citations = [wikidataEntityUrl(entity)];
    let background: string | undefined;
    let backgroundSource: string | undefined;
    if (article) {
      const summary = await fetchSummaryForArticleUrl(article, { ledger: ctx.reads });
      if (summary) {
        background = summary.extract;
        backgroundSource = summary.url;
        if (!citations.includes(summary.url)) citations.push(summary.url);
      } else if (!citations.includes(article)) {
        citations.push(article);
      }
    }

    const slug = popeSlugFor(label, entity);
    if (!slug || slug === "pope-") return reject("slug_unresolvable", label);

    const payload: Record<string, unknown> = {
      slug,
      title,
      papacyStart: startYear,
      summary: `${title}, who reigned as Roman Pontiff from ${startYear}${
        endYear ? `–${endYear}` : " to the present"
      }.`,
      citations,
    };
    if (endYear) payload.papacyEnd = endYear;
    if (birthName) payload.birthName = birthName;
    if (background && backgroundSource) {
      payload.background = background;
      payload.provenance = wikipediaTextProvenance(backgroundSource, ["background"]);
    }

    return {
      contentType: "POPE",
      slug,
      authorityLevel: "TRUSTED_PUBLISHER",
      citations,
      payload,
    };
  },
};

/** Slug convention for structured saints (shared with `identify`). */
function saintSlugFor(label: string): string | null {
  const base = slugify(label);
  if (!base) return null;
  return base.startsWith("saint-") ? base : `saint-${base}`;
}

/**
 * The distinct feast days a saint's P841 statements name. Wikidata records
 * several for ~300 saints (General Roman Calendar date + a pre-1969 or
 * regional date), so the ingest must never SAMPLE one at random.
 */
export function parseFeastCandidates(raw: string[]): ParsedFeast[] {
  const out: ParsedFeast[] = [];
  for (const value of raw) {
    const parsed = /^[+-]?\d{4}-\d{2}-\d{2}T/.test(value)
      ? parseFeastValue({ literal: value })
      : parseFeastValue({ label: value });
    if (parsed && !out.some((f) => f.feastDay === parsed.feastDay)) out.push(parsed);
  }
  return out;
}

/** Infobox feast parameter, across the language editions we corroborate in. */
export function infoboxFeastValue(infobox: Record<string, string>): string {
  for (const key of [
    "feast_day",
    "feast",
    "feastday",
    "ricorrenza", // itwiki {{Santo}}
    "festividad", // eswiki {{Ficha de santo}}
    "fête", // frwiki {{Infobox Saint}}
    "fete",
    "gedenktag", // dewiki
    "wspomnienie", // plwiki {{Święty infobox}}
  ]) {
    const v = infobox[key];
    if (v && v.trim()) return v.trim();
  }
  return "";
}

/**
 * Choose the ONE feast day to publish and corroborate it against the article,
 * in the article's own language. Two rules, in this order:
 *
 * 1. THE INFOBOX DECIDES when it states a dated feast. Its FIRST date must be
 *    one of Wikidata's P841 values; nothing in the prose can override it. The
 *    infobox leads with the date the calendar keeps today and lists
 *    suppressed / other-rite dates after it, so a Wikidata value it names only
 *    later is a historical date (`feast_ambiguous`), and one it never names is
 *    contradicted (`feast_contradicted`).
 * 2. Otherwise the PROSE must state the date with feast wording ("feast",
 *    "memorial", "commemorated", "liturgical") within ~80 characters — in the
 *    lead or anywhere in the article body. A bare date is not a feast: it is
 *    usually the death date. Prose alone never disambiguates several values.
 */
export type FeastChoice =
  | { feast: ParsedFeast; code: null }
  | {
      feast: null;
      /** Why no feast could be published — one of the closed rejection codes. */
      code: "feast_unparseable" | "feast_uncorroborated" | "feast_contradicted" | "feast_ambiguous";
    };

/**
 * The reporting form of `chooseCorroboratedFeast`: the SAME decisions, but the
 * "no" arm carries WHICH way it failed. "Uncorroborated" (the article never
 * states a feast — or a parser regression), "contradicted" (the article's
 * infobox names another day) and "ambiguous" (several dates, nothing to order
 * them by) used to be one silent null.
 *
 * WHY THE INFOBOX OUTRANKS THE PROSE. The abstract check used to run first and
 * accepted ANY mention of Wikidata's date. Measured on 2026-10-31 against 30
 * not-yet-live saints, 7 of the 18 that would have published contradict their
 * own article's infobox feast (Kolping, Redi, Goupil, Schelingová, Eugendus,
 * Beltrame Quattrocchi, Montegallo): Wikidata's P841 was the death date, and
 * the abstract names the death date. And on 2026-09-08 Pope St Leo II
 * (Q103328) published with feastDay 07-03 although his infobox reads "28 June
 * (3 July, pre-1970 calendar)": the General Roman Calendar keeps him on 28
 * June, so the ingest shipped a suppressed date as a saint's feast. Pope
 * Zephyrinus (Q101306) is the same shape.
 */
export function chooseCorroboratedFeastDetailed(input: {
  candidates: ParsedFeast[];
  abstract: string;
  infobox: Record<string, string>;
  lang: string;
  /** The article body as plain prose (beyond the lead), for the wording rule. */
  prose?: string;
}): FeastChoice {
  const { candidates, abstract, infobox, lang } = input;
  if (candidates.length === 0) return { feast: null, code: "feast_unparseable" };

  // ── Rule 1: a dated infobox feast decides on its own. ──────────────────────
  const infoboxFeast = infoboxFeastValue(infobox);
  const first = infoboxFeast ? firstFeastInText(infoboxFeast, lang) : null;
  // The infobox states a feast that is no calendar day ("Fourth Sunday of
  // Easter", or markup we cannot read): it does not name Wikidata's day, and
  // the prose may not overrule it — skip rather than guess.
  if (infoboxFeast && !first) return { feast: null, code: "feast_uncorroborated" };
  if (infoboxFeast && first) {
    const match = candidates.find((c) => c.feastDay === first.feastDay);
    if (match) return { feast: match, code: null };
    // Wikidata's day named only AFTER another one is a historical date;
    // never named at all, it is simply not this saint's feast in the article.
    if (candidates.some((c) => firstFeastMention(c, infoboxFeast, lang) >= 0)) {
      return { feast: null, code: "feast_ambiguous" };
    }
    return { feast: null, code: "feast_contradicted" };
  }

  // ── Rule 2: no dated infobox feast — the prose must say it is the feast. ───
  if (candidates.length > 1) return { feast: null, code: "feast_ambiguous" };
  const f = candidates[0];
  for (const text of [abstract, input.prose ?? ""]) {
    if (feastStatedWithWording(f.feastMonth, f.feastDayOfMonth, text, lang)) {
      return { feast: f, code: null };
    }
  }
  return { feast: null, code: "feast_uncorroborated" };
}

/**
 * Feast-or-null form, kept for the saint-repair path (which reports its own
 * outcomes) and for callers that only need the answer. Delegates, so the two
 * can never drift apart.
 */
export function chooseCorroboratedFeast(input: {
  candidates: ParsedFeast[];
  abstract: string;
  infobox: Record<string, string>;
  lang: string;
  prose?: string;
}): ParsedFeast | null {
  return chooseCorroboratedFeastDetailed(input).feast;
}

/**
 * The first feast date an article's infobox states, or null when it states
 * none (or none that parses as a calendar day). What the cleanup audit
 * compares a published feast against.
 */
export function infoboxFirstFeast(
  infobox: Record<string, string>,
  lang: string = "en",
): ParsedFeast | null {
  const value = infoboxFeastValue(infobox);
  return value ? firstFeastInText(value, lang) : null;
}

/** The stage of the cause an article's infobox DATES, most advanced first. */
export function articleDatedStage(
  infobox: Record<string, string>,
): "canonized" | "beatified" | null {
  const dated = (keys: readonly string[]) => keys.some((k) => /\d{3,4}/.test(infobox[k] ?? ""));
  if (dated(CANONIZED_DATE_KEYS)) return "canonized";
  if (dated(BEATIFIED_DATE_KEYS)) return "beatified";
  return null;
}

/** Infobox parameters that date a canonization, across the editions we read. */
const CANONIZED_DATE_KEYS = [
  "canonized_date",
  "canonised_date",
  "canonizzazione",
  "canonización",
  "canonizacion",
  "canonisation",
  "kanonizacja",
] as const;

/** Infobox parameters that date a beatification. */
const BEATIFIED_DATE_KEYS = [
  "beatified_date",
  "beatificazione",
  "beatificación",
  "beatificacion",
  "béatification",
  "beatification",
  "beatyfikacja",
] as const;

/**
 * Does the article contradict Wikidata's stage of the cause? Returns the stage
 * the article shows when it does, else null.
 *
 * Wikidata's P411 is the source of the status, and it is wrong in both
 * directions often enough to matter: Józef Cebula, Pryjma and Pankiewicz carry
 * both "blessed" and "Catholic saint", so they resolve to `canonized` while
 * their articles record only the 1999 beatification; a cause that advanced
 * last year is still "blessed" on Wikidata while its article dates the
 * canonization. Either way the published stage would be false, so the row is
 * skipped (skip on doubt):
 *   · canonized on Wikidata, but the article dates no canonization and shows a
 *     beatification (a date, or the honorific "Blessed" alone);
 *   · any lower stage on Wikidata, but the article states a later one: a
 *     date, or else the honorific of a person it says the Catholic Church
 *     venerates (`statusFromInfobox`) — Moisés Lira Serafín, beatified in 2014
 *     and still "Venerable" on Wikidata, has `honorific_prefix = Blessed` and
 *     `venerated_in = Catholic Church` but no beatification date.
 */
export function articleStageConflict(
  status: CanonizationStatus,
  infobox: Record<string, string>,
): CanonizationStatus | null {
  const dated = articleDatedStage(infobox);
  const honorific = (infobox.honorific_prefix ?? "").toLowerCase();
  const blessedOnly = /\bblessed\b/.test(honorific) && !/\bsaint\b|\bst\.?(?=\s|$)/.test(honorific);
  if (status === "canonized") {
    if (dated === "canonized") return null;
    if (dated === "beatified" || blessedOnly) return "beatified";
    return null;
  }
  const rank: Record<CanonizationStatus, number> = {
    servant_of_god: 0,
    venerable: 1,
    beatified: 2,
    canonized: 3,
  };
  const stated = dated ?? statusFromInfobox(infobox);
  if (stated && rank[stated] > rank[status]) return stated;
  return null;
}

/**
 * Is a Venerable / Servant of God stage stated by the article itself? Wikidata's
 * "Venerable" item is shared with Orthodox and Protestant usage, so a stage
 * the article never names is not published.
 */
export function feastlessStageStated(
  status: "venerable" | "servant_of_god",
  abstract: string,
  infobox: Record<string, string>,
): boolean {
  const text = `${infobox.honorific_prefix ?? ""} ${infobox.titles ?? ""} ${abstract}`;
  if (status === "servant_of_god") return /\bservant of god\b/i.test(text);
  return /\bvenerable\b/i.test(text) || /\bheroic virtues?\b/i.test(text);
}

/** Index of the first mention of a feast in `text` (−1 when absent). */
function firstFeastMention(f: ParsedFeast, text: string, lang: string): number {
  // The exact match position decides which of several corroborated dates the
  // infobox lists FIRST. (A sliding-window "does it appear" test reported the
  // same position for every date in "28 January; 7 March", so Wikidata's
  // arbitrary value order chose the published feast.)
  return feastMentionIndexLocalized(f.feastMonth, f.feastDayOfMonth, text, lang);
}

/**
 * Canonization status for a saint with NO P411 at all (the "Catholic religion
 * + feast day" branch): the article's own infobox must state it.
 *
 * A canonization or beatification DATE is the strongest form and is tried
 * first. But a formal canonization process only exists from the twelfth
 * century, so a date can NEVER be stated for a pre-congregation saint —
 * measured live, that rule alone rejects Bl. Egino of Augsburg (Q102290), a
 * Camaldolese abbot whose article carries `venerated_in = Catholic Church`,
 * `honorific_prefix = Saint` and `feast_day = 15 July`, because his
 * `beatified_date` parameter is (correctly) empty. So the fallback asks the
 * article for the two facts that actually matter and that Wikipedia states
 * explicitly: WHO venerates this person, and at WHICH stage.
 *
 * That fallback is narrower on Catholicity than the date rule it complements,
 * not wider: it demands the article name the CATHOLIC CHURCH as the venerating
 * body on top of the Catholic P140 the caller has already required, whereas the
 * date rule only asks whether a field holds four digits. The honorific is read
 * most-restrictive-first so a "Blessed" is never promoted to `canonized`, and
 * an article that states no stage at all still yields null — skip on doubt.
 *
 * TWO FLOORS APPLY TO BOTH RULES, and they are checked first:
 *   · a `venerated_in` (or `venerated`) naming ANOTHER communion and no Catholic one
 *     disqualifies the row outright, date or no date;
 *   · the communions whose name merely CONTAINS "Catholic" (Old Catholic,
 *     Polish National Catholic, Anglican Catholic, Liberal Catholic, Catholic
 *     Apostolic) are struck out before that question is asked.
 */
export function statusFromInfobox(infobox: Record<string, string>): CanonizationStatus | null {
  const { otherCommunion, catholicVenerator } = venerationBodies(infobox);
  if (otherCommunion && !catholicVenerator) return null;

  const datedStage = articleDatedStage(infobox);
  if (datedStage) return datedStage;
  if (!catholicVenerator) return null;
  // The STAGE is read ONLY from `honorific_prefix` — the parameter whose whole
  // purpose is the honorific ("Saint", "Blessed", "Venerable", "Servant of
  // God"). `titles` / `title` hold OFFICES, and an office routinely carries a
  // place name: measured against this rule, `titles = Bishop of St Albans`,
  // `title = Abbot of St Gall` and `titles = Bishop of Saint-Denis` each
  // matched /\bsaint\b|\bst\.?\b/ and published the person as `canonized`.
  // A diocese named after a saint says nothing about its bishop's cause.
  const honorific = (infobox.honorific_prefix ?? "").toLowerCase();
  if (/\bservant of god\b/.test(honorific)) return "servant_of_god";
  if (/\bvenerable\b/.test(honorific)) return "venerable";
  if (/\bblessed\b/.test(honorific)) return "beatified";
  if (/\bsaint\b|\bst\.?\b/.test(honorific)) return "canonized";
  return null;
}

/**
 * The bodies an article's infobox says venerate the person. {{Infobox saint}}
 * documents `venerated_in`, but many articles fill the older `venerated` or
 * `honored_in` instead — Bellinus of Padua's reads `venerated = Roman Catholic
 * Church`, Edward Colman's `honored_in = Roman Catholic Church` — so all three
 * are read.
 */
export function veneratedIn(infobox: Record<string, string>): string {
  return [infobox.venerated_in, infobox.venerated, infobox.honored_in]
    .map((v) => (v ?? "").trim())
    .filter(Boolean)
    .join("; ");
}

/**
 * WHO the article says venerates the person (`venerated_in` / `venerated`):
 * does it name another communion, and does it name a Catholic body? Shared by
 * the branch-3 status rule above and the cleanup audit, which unpublishes a
 * row whose article names only another communion.
 */
export function venerationBodies(infobox: Record<string, string>): {
  otherCommunion: boolean;
  catholicVenerator: boolean;
} {
  const stated = veneratedIn(infobox);
  // Strike out the communions whose NAME contains "Catholic" but which are NOT
  // in communion with Rome, so `venerated_in` cannot read as "the Catholic
  // Church venerates this person" on the strength of a borrowed word. "Old
  // Catholic" alone was not enough: `Polish National Catholic Church`,
  // `Anglican Catholic Church`, `Liberal Catholic Church` and the Irvingian
  // `Catholic Apostolic Church` all satisfy a bare /\bcatholic\b/, and each
  // would have published its own saint as a Roman one. Striking the name also
  // has to COUNT as naming another communion — otherwise "Old Catholic Church"
  // reduces to " Church" and reads as no venerating body at all.
  const venerated = stated.replace(
    /\b(?:old|polish national|anglican|liberal|independent|american|traditionalist|palmarian|apostolic)\s+catholic\b|\bcatholic\s+apostolic\b/gi,
    " ",
  );
  const otherCommunion =
    venerated !== stated ||
    /orthodox|anglican|episcopal|coptic|lutheran|protestant|presbyterian|methodist|armenian apostolic|assyrian|church of (?:england|sweden|norway|denmark|ireland|scotland)/i.test(
      venerated,
    );
  // An Eastern Catholic church ("Coptic Catholic Church", "Syro-Malabar
  // Catholic Church") trips the list above and is saved by this: naming another
  // communion only disqualifies the row when NO Catholic body is named too,
  // which is also what keeps a pre-schism saint venerated by Rome and the East.
  const catholicVenerator = /\bcatholic\b/i.test(venerated);
  return { otherCommunion, catholicVenerator };
}

/** SPARQL `VALUES` list for a set of QIDs. */
function values(qids: readonly string[]): string {
  return qids.map((q) => `wd:${q}`).join(" ");
}

const CATHOLIC_SPECIFIC_STATUS_QIDS = [
  ...CATHOLIC_STATUS_QIDS.canonized,
  ...CATHOLIC_STATUS_QIDS.beatified,
  ...CATHOLIC_STATUS_QIDS.venerable,
  ...CATHOLIC_STATUS_QIDS.servant_of_god,
];

/**
 * The three enumeration branches that DEFINE the Catholic-saint corpus. This is
 * a doctrinal boundary, not a performance knob — every branch (and the feast +
 * English-label requirement above/below it) must appear verbatim in whatever
 * query enumerates the corpus:
 *   1. a Catholic-specific P411 status item;
 *   2. the generic "saint" item (Q43115) WITH a Catholic religion (P140) — the
 *      generic item alone is also given to Orthodox / Anglican / Coptic / folk
 *      saints, so it never qualifies on its own;
 *   3. a Catholic religion + feast day and NO P411 at all (status is then taken
 *      from the article's infobox canonization/beatification date).
 * Each branch is index-driven (no label scans).
 */
export const SAINT_ENUMERATION_BRANCHES = `?s wdt:P841 ?anyFeast .
  { ?s wdt:P411 ?catholicStatus . VALUES ?catholicStatus { ${values(CATHOLIC_SPECIFIC_STATUS_QIDS)} } }
  UNION
  { ?s wdt:P411 wd:${GENERIC_SAINT_QID} . ?s wdt:P140 ?catholicRel . VALUES ?catholicRel { ${values(CATHOLIC_RELIGION_QIDS)} } }
  UNION
  { ?s wdt:P140 ?catholicRel . VALUES ?catholicRel { ${values(CATHOLIC_RELIGION_QIDS)} } FILTER NOT EXISTS { ?s wdt:P411 [] } }
  ?s rdfs:label ?sEnumLabel . FILTER(LANG(?sEnumLabel) = "en")`;

/** Longest `VALUES ?s { … }` block a hydration query will bind in one request. */
export const SAINT_HYDRATE_MAX_ENTITIES = 200;

/**
 * Longest biography taken from an article's whole introduction (cut on a
 * sentence): the fallback for a one-line REST summary must not turn a long
 * lead section into a wall of text.
 */
export const SAINT_LEAD_MAX_CHARS = 1_500;

/**
 * Hydration query for an explicit set of saint entities. Same projection and
 * same patterns the corpus query always used — only the entity set is
 * different: bounded by `VALUES` instead of the whole graph, so the aggregate
 * work is proportional to the page, not the corpus.
 */
export function saintHydrationSparql(entityUris: string[]): string | null {
  const bound = entityUris
    .map((u) => qidOf(u))
    .filter((q): q is string => Boolean(q))
    .filter((q, i, a) => a.indexOf(q) === i)
    .slice(0, SAINT_HYDRATE_MAX_ENTITIES);
  if (bound.length === 0) return null;
  return saintFactsSparqlForQids(bound);
}

const saintIngestor: StructuredIngestor = {
  contentType: "SAINT",
  id: "wikidata-saints",
  authorityLevel: "TRUSTED_PUBLISHER",
  // ── Step one: ENUMERATE ────────────────────────────────────────────────────
  // Entity ids only, over the three branches, deterministically ordered so the
  // LIMIT/OFFSET cursor walks the whole corpus without skipping or repeating a
  // saint. DISTINCT because branches 1 and 2 overlap (a saint can carry both a
  // Catholic-specific status and the generic "saint" item) and because P841
  // multiplies rows for a saint with several feasts — the old query's GROUP BY
  // did the same job.
  //
  // The English-label requirement lives in the ENUMERATION (not only in the
  // hydration patterns) so both phases agree on exactly which entities are in
  // the corpus: otherwise a label-less entity would occupy an offset slot,
  // hydrate to nothing, and make a full page look short — which the cursor
  // reads as "end of corpus".
  sparql: (limit, offset) =>
    `SELECT DISTINCT ?s WHERE {
  ${SAINT_ENUMERATION_BRANCHES}
}
ORDER BY ?s
LIMIT ${limit} OFFSET ${offset}`,
  // ── Step two: HYDRATE ──────────────────────────────────────────────────────
  // One row per saint (GROUP BY) carrying EVERY status / feast / religion /
  // role statement (never a random SAMPLE), the English Wikipedia article and
  // the it/es/fr/de/pl articles, and the optional official website — the exact
  // row shape `parseSaintFacts` has always consumed.
  hydrate: (enumerated) =>
    saintHydrationSparql(
      enumerated.map((row) => bindingValue(row, "s")).filter((v): v is string => Boolean(v)),
    ),
  // The hydration query binds at most SAINT_HYDRATE_MAX_ENTITIES; the cursor
  // advances by the ENUMERATED size, so a wider batch would step over the
  // entities hydration dropped. Measured live: 200 bound entities is one 6.3 KB
  // GET answered in 3.4s, so this is a real ceiling, not a guess.
  maxPageSize: SAINT_HYDRATE_MAX_ENTITIES,
  discoveredSources(row) {
    const site = bindingValue(row, "site");
    return site ? [site] : [];
  },
  identify(row) {
    const label = bindingValue(row, "label");
    if (!label || /^Q\d+$/.test(label)) return null;
    return {
      qid: qidOf(bindingValue(row, "s")) ?? undefined,
      slug: saintSlugFor(label) ?? undefined,
      name: label,
    };
  },
  async map(row, ctx) {
    const facts = parseSaintFacts(row);
    if (!facts) return reject("saint_facts_unparseable", bindingValue(row, "s") ?? "no entity");
    // A Marian title or image ("Our Lady of Guadalupe", "Our Lady of the
    // Candles") can carry a veneration status on Wikidata, but it is not a
    // saint; the MARIAN_TITLE ingestor owns it.
    if (MARIAN_TITLE_SUBJECT_RE.test(facts.label)) {
      return reject("owned_by_other_ingestor", `MARIAN_TITLE owns "${facts.label}"`);
    }
    // A cult the Church suppressed or never allowed is no saint, whatever the source
    // records: the child "martyrs" of the blood libel were invented to accuse Jews.
    if (isSuppressedCult(facts.label)) {
      return reject("not_catholic_status", `${facts.label}: a suppressed cult`);
    }

    // Accuracy guard 1 — status by QID. A generic/Orthodox-only record cannot
    // prove Catholic veneration; skip it (never map it to `canonized`).
    const resolved = resolveCanonizationStatus(facts);
    let canonizationStatus = resolved?.status ?? null;
    const needsInfoboxStatus = !canonizationStatus && facts.statuses.length === 0;
    if (!canonizationStatus && !needsInfoboxStatus) {
      return reject("not_catholic_status", `${facts.label}: P411 ${facts.statuses.join(" ")}`);
    }
    // Negative guard: an Orthodox / Anglican / Coptic religion with no Catholic
    // religion is disqualifying unless a Catholic-specific status (or a stage
    // checked by hand) overrides it.
    if (
      resolved?.basis !== "catholic-status" &&
      resolved?.basis !== "hand-checked" &&
      hasNonCatholicReligion(facts) &&
      !hasCatholicReligion(facts)
    ) {
      return reject("non_catholic_religion", `${facts.label}: P140 ${facts.religions.join(" ")}`);
    }
    if (needsInfoboxStatus && !hasCatholicReligion(facts)) {
      return reject("no_catholic_religion", facts.label);
    }

    // A Venerable / Servant of God has no liturgical feast: their P841 (often
    // the death date) is never published, so it need not parse either.
    const feastlessStatus = (s: CanonizationStatus | null): s is "venerable" | "servant_of_god" =>
      s === "venerable" || s === "servant_of_god";
    const candidates = parseFeastCandidates(facts.feasts);
    if (candidates.length === 0 && canonizationStatus && !feastlessStatus(canonizationStatus)) {
      return reject("feast_unparseable", `${facts.label}: P841 ${facts.feasts.join(" ")}`);
    }

    // The biography is QUOTED, never composed (462 template biographies — "X
    // was a christian martyr. The Catholic Church venerates…" — are live; no
    // new row gets one): the English article's lead, verbatim and attributed
    // on the page — or, when there is no English article or its lead is under
    // the floor, a public-domain text tied to the saint: the opening of its
    // Catholic Encyclopedia (1913) article, else its announcement in the 1916
    // Roman Martyrology (saint-pd-sources.ts). Those sources are fallbacks:
    // every Wikipedia gate below still runs on whichever Wikipedia article
    // exists — the English one, else the preferred it/es/fr/de/pl one, read in
    // its own language — and keeps its veto.
    const enArticle = facts.enArticle;
    const alt = enArticle ? null : preferredAltArticle(facts.altArticles);
    const articleUrl = enArticle ?? alt?.url ?? null;
    const lang = enArticle ? "en" : (alt?.lang ?? "en");
    const single = candidates.length === 1 ? candidates[0] : null;
    const pd = new SaintPublicDomainSources({ facts, ledger: ctx.reads });
    // "Could a public-domain biography exist at all?" — answered with no
    // request (the Martyrology is a committed index; the Encyclopedia only
    // counts when Wikidata links it), and with the least strict stage, since
    // a branch-3 stage is only known once the infobox is read.
    const pdBiographyPossible = (withoutEnglishArticle: boolean): boolean =>
      (withoutEnglishArticle ? pd.hasDirectEncyclopediaLink() : pd.hasEncyclopediaLink()) ||
      pd.martyrologyBiography(single, canonizationStatus ?? "canonized") !== null;

    let lead = "";
    let summaryUrl: string | null = null;
    if (enArticle) {
      const summary = await fetchSummaryForArticleUrl(enArticle, { ledger: ctx.reads });
      if (!summary) return reject("wikipedia_fetch_failed", enArticle);
      summaryUrl = summary.url;
      // The REST summary is the first paragraph with its parentheses removed.
      // When that falls under the 100-character biography floor, the article's
      // whole introduction (one more request, on the same serial queue) usually
      // does not: 9 of the 30 saints sampled on 2026-10-31 stopped here on a
      // one-line summary although their articles open with a full paragraph.
      lead = summary.extract;
      if (lead.length < 100) {
        const intro = await fetchIntroForArticleUrl(enArticle, { ledger: ctx.reads });
        if (intro && intro.length > lead.length) lead = leadText(intro, SAINT_LEAD_MAX_CHARS);
      }
      if (lead.length < 100 && !pdBiographyPossible(false)) {
        return reject("description_too_short", `${enArticle} (${lead.length} chars)`);
      }
    } else {
      // No English lead: stop before any request unless a public-domain text
      // can be tied to the saint without one — as before for everyone else.
      if (!pdBiographyPossible(true)) {
        return alt
          ? reject(
              "biography_unavailable",
              `${facts.label} (${alt.lang}wiki only, no English lead)`,
            )
          : reject("no_wikipedia_article", facts.label);
      }
      // Branch 3 takes its stage from an article's infobox; with none, it has none.
      if (!articleUrl && needsInfoboxStatus) return reject("no_wikipedia_article", facts.label);
    }

    // Read the article up front (one Action API call): the infobox corroborates
    // the feast and the stage, supplies the status for branch 3 and enriches the
    // record; the body prose is the second place a feast may be stated.
    // An article that has no infobox is an answer (less corroboration); a parse
    // call that did NOT complete (timeout, 429, 5xx) is not. It parses as "no
    // infobox", which would hand the feast to the weaker prose rule and wave
    // the stage check through — the infobox decides, so it must have been read.
    // Such a row is retried on the next pass (`source_read_failed` is never
    // remembered), and it counts toward the pass's outage streak.
    let infobox: Record<string, string> = {};
    let prose = "";
    if (articleUrl) {
      const source = await fetchArticleSource(articleUrl, { ledger: ctx.reads });
      if (source.read === false) {
        return reject("source_read_failed", `${facts.label}: article not read (${articleUrl})`);
      }
      infobox = source.infobox;
      prose = source.prose;
      // The English article's citations of the Encyclopedia are how a saint
      // known to Wikidata only by its Catholic Encyclopedia ID finds its page.
      if (enArticle) {
        pd.useEnglishArticle(
          source.catholicEncyclopedia ?? [],
          parseWikipediaArticleUrl(enArticle)?.title ?? null,
        );
      }
    }

    if (needsInfoboxStatus) canonizationStatus = statusFromInfobox(infobox);
    if (!canonizationStatus) return reject("no_canonization_date", articleUrl ?? facts.label);

    // Accuracy guard 2 — the stage must agree with the article's own record.
    // An article that names ONLY another communion as venerating the person
    // contradicts every Catholic stage: Wikidata's "Venerable" (Q51619) is also
    // given to Orthodox and Protestant figures, and the article's word
    // "Venerable" is then theirs, not the Catholic Church's.
    const bodies = venerationBodies(infobox);
    if (bodies.otherCommunion && !bodies.catholicVenerator) {
      return reject(
        "status_contradicted",
        `${facts.label}: Wikidata ${canonizationStatus}, article names only "${veneratedIn(infobox).slice(0, 80)}"`,
      );
    }
    const conflict = articleStageConflict(canonizationStatus, infobox);
    if (conflict) {
      return reject(
        "status_contradicted",
        `${facts.label}: Wikidata ${canonizationStatus}, article shows ${conflict}`,
      );
    }

    // Accuracy guard 3 — the feast day. A canonized or beatified saint's feast
    // MUST be corroborated by the article (its infobox decides; else feast
    // wording next to the date). A Venerable / Servant of God is published
    // WITHOUT one — and only when a Wikipedia article itself names that stage
    // (never a 1913 text, whose "Venerable" is a century old).
    let feast: ParsedFeast | null = null;
    let feastSource: SaintTextSource | null = null;
    let feastSourceUrl: string | null = null;
    let needsPublicDomainFeast = false;
    if (feastlessStatus(canonizationStatus)) {
      if (!feastlessStageStated(canonizationStatus, lead, infobox)) {
        return reject("status_uncorroborated", `${facts.label}: ${canonizationStatus}`);
      }
    } else if (articleUrl) {
      const chosen = chooseCorroboratedFeastDetailed({
        candidates,
        abstract: lead,
        infobox,
        lang,
        prose,
      });
      const detail = `${facts.label}: P841 ${candidates.map((c) => c.feastDay).join(" ")} vs ${lang}wiki`;
      if (chosen.feast) {
        feast = chosen.feast;
        feastSource = "wikipedia";
      } else if (chosen.code !== "feast_uncorroborated") {
        return reject(chosen.code, detail);
      } else if (infoboxFeastValue(infobox)) {
        // The infobox states a feast that is no calendar day (or one we cannot
        // read): it decides, and no other source may overrule it.
        return reject("feast_uncorroborated", detail);
      } else {
        // The prose words ANOTHER day as the feast: the article contradicts
        // Wikidata, and a third source may not settle it.
        const other = feastWordedDays(`${lead}\n${prose}`, lang).filter(
          (d) => d !== single?.feastDay,
        );
        if (other.length > 0) {
          return reject("feast_uncorroborated", `${detail} (the article words ${other.join(" ")})`);
        }
        needsPublicDomainFeast = true;
      }
    } else {
      needsPublicDomainFeast = true;
    }
    // The public-domain sources can only confirm ONE Wikidata day; they can
    // never choose between several.
    if (needsPublicDomainFeast && !single) {
      return reject(
        "feast_ambiguous",
        `${facts.label}: P841 ${candidates.map((c) => c.feastDay).join(" ")}, no article decides`,
      );
    }

    // The biography: the English lead when it reaches the floor, else a
    // public-domain text (the Encyclopedia's opening, else the Martyrology's
    // announcement) — read only now that every Wikipedia veto has passed.
    let biography = lead;
    let biographySource: SaintTextSource = "wikipedia";
    let pdBiography: PublicDomainBiography | null = null;
    if (lead.length < 100) {
      pdBiography = await pd.biography(single, canonizationStatus);
      if (!pdBiography) {
        if (enArticle) {
          return reject(
            "description_too_short",
            `${enArticle} (${lead.length} chars; no public-domain text)`,
          );
        }
        return alt
          ? reject(
              "biography_unavailable",
              `${facts.label} (${alt.lang}wiki only; no public-domain text)`,
            )
          : reject("no_wikipedia_article", `${facts.label} (no public-domain text)`);
      }
      biography = pdBiography.text;
      biographySource = pdBiography.source;
    }

    // Wikipedia stated no feast (or there is no article): the public-domain
    // sources may confirm Wikidata's single day; either contradicting it refuses.
    if (needsPublicDomainFeast && single) {
      const verdict = await pd.feastVerdict(single, canonizationStatus);
      if (verdict.kind === "refused") {
        return reject(verdict.code, `${facts.label}: ${verdict.detail}`);
      }
      if (verdict.kind === "silent") {
        return reject(
          "feast_uncorroborated",
          `${facts.label}: P841 ${single.feastDay}; ${verdict.detail}`,
        );
      }
      feast = single;
      feastSource = verdict.source;
      feastSourceUrl = verdict.url;
    }
    // An Encyclopedia biography beside a feast its own article contradicts
    // would put two different days on one page.
    if (feast && pdBiography?.source === CATHOLIC_ENCYCLOPEDIA.id) {
      const disagreement = await pd.encyclopediaDisagreement(feast.feastDay);
      if (disagreement) return reject(disagreement.code, `${facts.label}: ${disagreement.detail}`);
    }
    // The Encyclopedia was asked and did not answer: it might have vetoed, so
    // the row waits for the next pass instead of publishing without it.
    if (pd.encyclopediaReadFailed()) {
      return reject("source_read_failed", `${facts.label}: Catholic Encyclopedia not read`);
    }

    const slug = saintSlugFor(facts.label);
    if (!slug) return reject("slug_unresolvable", facts.label);

    // `provenance` says where the biography was quoted from and which source
    // corroborated the feast; the page credits the biography's source (a
    // Wikipedia article is CC BY-SA 4.0, the 1913 and 1916 texts public domain).
    const provenance: Record<string, unknown> = { biography: biographySource };
    if (biographySource === "wikipedia" && summaryUrl) provenance.article = summaryUrl;
    if (pdBiography) {
      provenance.biographyUrl = pdBiography.url;
      if (pdBiography.title) provenance.biographyTitle = pdBiography.title;
      if (pdBiography.day) provenance.biographyDay = pdBiography.day;
    }
    if (feastSource) {
      provenance.feast = feastSource;
      if (feastSourceUrl) provenance.feastUrl = feastSourceUrl;
    }

    // Optional enrichment, straight from the article's infobox (cited via the
    // article itself): patronage list, birth/death, canonization details.
    const patronages = patronageItems(infobox.patronage ?? "");
    const yearish = (s: string | undefined): string | undefined => {
      const t = (s ?? "").trim();
      return t && /\d{3,4}/.test(t) && t.length <= 60 ? t : undefined;
    };
    const birthDate =
      yearish(infobox.birth_date) ??
      (facts.birthYear != null ? String(facts.birthYear) : undefined);
    const deathDate =
      yearish(infobox.death_date) ??
      (facts.deathYear != null ? String(facts.deathYear) : undefined);
    const canonizationDate = yearish(infobox.canonized_date);
    const canonizedBy = (infobox.canonized_by ?? "").trim() || undefined;

    // Wikidata, the Wikipedia article read for the gates (English or not), and
    // each public-domain page a field was taken from or corroborated by.
    const citations = [wikidataEntityUrl(facts.entityUri)];
    for (const url of [summaryUrl ?? articleUrl, pdBiography?.url, feastSourceUrl]) {
      if (url && !citations.includes(url)) citations.push(url);
    }
    const payload: Record<string, unknown> = {
      slug,
      // Bare name for dedup; the honorific display title is what the page shows.
      canonicalName: facts.label,
      title: saintDisplayTitle(facts.label, canonizationStatus),
      wikidataQid: facts.qid,
      ...(feast
        ? {
            feastDay: feast.feastDay,
            feastMonth: feast.feastMonth,
            feastDayOfMonth: feast.feastDayOfMonth,
          }
        : {}),
      patronages,
      biography,
      saintType: deriveSaintType(facts, {
        abstract: biography,
        infoboxTitles: infobox.titles,
      }),
      canonizationStatus,
      relatedPrayers: [],
      relatedDevotions: [],
      citations,
      provenance,
    };
    if (birthDate) payload.birthDate = birthDate;
    if (deathDate) payload.deathDate = deathDate;
    if (canonizationDate) payload.canonizationDate = canonizationDate;
    if (canonizedBy && canonizedBy.length <= 80) payload.canonizedBy = canonizedBy;

    return {
      contentType: "SAINT",
      slug,
      authorityLevel: "TRUSTED_PUBLISHER",
      citations,
      payload,
    };
  },
};

/**
 * The items of an infobox patronage list, at most twelve. A list that separates its
 * items with semicolons or line breaks (Willibrord's "…; Netherlands; Archdiocese of
 * Utrecht, Netherlands", Joachim's places) keeps the comma that joins a place to its
 * country, and still splits at one before a small letter ("embroiderers, gardeners");
 * only a list of commas is split at every comma and "and". What stands in a bracket
 * ("chastity (warfare against the flesh, deliverance from carnal passions)") is never split.
 */
export function patronageItems(value: string): string[] {
  const bySemicolon = splitOutsideBrackets(value, /;/);
  const items =
    bySemicolon.length > 1
      ? bySemicolon.flatMap((item) => splitOutsideBrackets(item, /,\s*(?=\p{Ll})/u))
      : splitOutsideBrackets(value, /,| and /);
  return (
    wholePhrases(items)
      .map((s) => s.trim().replace(/[.,]+$/, ""))
      // A remark that makes a patronage too long to keep is left out, not the patronage.
      .map((s) => (s.length > 80 ? s.replace(/\s*\([^()]*\)/g, "") : s))
      .filter((s) => s.length > 1 && s.length <= 80)
      .slice(0, 12)
  );
}

type DocumentType =
  | "encyclical"
  | "apostolic_exhortation"
  | "apostolic_constitution"
  | "motu_proprio"
  | "apostolic_letter"
  | "decree"
  | "declaration"
  | "papal_bull";

/**
 * Map Wikidata instance-of type labels to the schema's documentType enum.
 * Reads concatenated labels (most-specific first) and returns null on anything
 * unrecognised so the caller skips rather than mislabels.
 */
export function mapDocumentType(typeLabels: string): DocumentType | null {
  const t = typeLabels.toLowerCase();
  if (t.includes("encyclical")) return "encyclical";
  if (t.includes("apostolic exhortation")) return "apostolic_exhortation";
  if (t.includes("apostolic constitution")) return "apostolic_constitution";
  if (t.includes("motu proprio")) return "motu_proprio";
  if (t.includes("apostolic letter")) return "apostolic_letter";
  // The SPARQL enumerates papal bulls (Q189867) too; without this branch the
  // great dogmatic bulls (Unam Sanctam, Ineffabilis Deus, …) took batch slots
  // and were dropped on every pass. `\bbull\b` never matches "bulletin".
  if (/\bpapal bull\b|\bbull\b/.test(t)) return "papal_bull";
  if (t.includes("decree")) return "decree";
  if (t.includes("declaration")) return "declaration";
  return null;
}

const churchDocumentIngestor: StructuredIngestor = {
  contentType: "CHURCH_DOCUMENT",
  id: "wikidata-church-documents",
  authorityLevel: "TRUSTED_PUBLISHER",
  // Official Church documents (encyclicals, exhortations, constitutions, motu
  // proprios, apostolic letters). Bibliographic facts come straight from
  // Wikidata (type, author, day-precision date, main subjects, canonical text
  // URL); the narrative summary comes verbatim + cited from Wikipedia. The
  // date is required at day precision (P577 value node) so a year-only date is
  // never padded to a fabricated month/day.
  sparql: (limit, offset) =>
    `SELECT ?doc (SAMPLE(?docLabel) AS ?label) (GROUP_CONCAT(DISTINCT ?typeLabel; SEPARATOR="||") AS ?types) (SAMPLE(?authorLabel) AS ?author) (SAMPLE(?date) AS ?pubDate) (SAMPLE(?canonical) AS ?canon) (GROUP_CONCAT(DISTINCT ?subjectLabel; SEPARATOR="||") AS ?themes) (SAMPLE(?article) AS ?art) WHERE {
  # Match the specific document-type items directly (encyclical, apostolic
  # exhortation, apostolic constitution, motu proprio, apostolic letter, papal
  # bull) via the P31 index. The previous "?type rdfs:label ?l . FILTER(CONTAINS
  # (?l, …))" scanned every instance-of label in Wikidata and reliably timed out
  # (60s+), so the whole CHURCH_DOCUMENT type published 0.
  VALUES ?type { wd:Q221409 wd:Q2116256 wd:Q620035 wd:Q18643 wd:Q2731728 wd:Q189867 }
  ?doc wdt:P31 ?type .
  ?type rdfs:label ?typeLabel . FILTER(LANG(?typeLabel) = "en")
  ?doc rdfs:label ?docLabel . FILTER(LANG(?docLabel) = "en")
  ?doc wdt:P50 ?author . ?author rdfs:label ?authorLabel . FILTER(LANG(?authorLabel) = "en")
  ?doc p:P577 ?pubSt . ?pubSt psv:P577 ?pubVal . ?pubVal wikibase:timeValue ?date ; wikibase:timePrecision ?prec . FILTER(?prec >= 11)
  ?doc wdt:P921 ?subject . ?subject rdfs:label ?subjectLabel . FILTER(LANG(?subjectLabel) = "en")
  OPTIONAL { ?doc wdt:P953 ?canonical . }
  OPTIONAL { ?article schema:about ?doc ; schema:isPartOf <https://en.wikipedia.org/> . }
}
GROUP BY ?doc
ORDER BY ?doc
LIMIT ${limit} OFFSET ${offset}`,
  discoveredSources(row) {
    // The canonical document URL is usually the actual Vatican text — a
    // high-value extraction source to add to the worker's own discovery queue.
    const canon = bindingValue(row, "canon");
    return canon ? [canon] : [];
  },
  // Slug + name straight from the row, so an already-live document (most of
  // this small corpus) costs no Wikipedia summary and no vatican.va excerpt.
  identify(row) {
    const label = bindingValue(row, "label");
    if (!label || /^Q\d+$/.test(label)) return null;
    return {
      qid: qidOf(bindingValue(row, "doc")) ?? undefined,
      slug: slugify(label) || undefined,
      name: label,
    };
  },
  async map(row, ctx) {
    const entity = bindingValue(row, "doc");
    const label = bindingValue(row, "label");
    const types = bindingValue(row, "types");
    const author = bindingValue(row, "author");
    const pubDate = bindingValue(row, "pubDate");
    const canon = bindingValue(row, "canon");
    const themesRaw = bindingValue(row, "themes");
    const article = bindingValue(row, "art");
    if (!entity) return reject("missing_required_field", "doc");
    if (!label) return reject("missing_required_field", "label");
    if (!types) return reject("missing_required_field", "types");
    if (!author) return reject("missing_required_field", "author");
    if (!pubDate) return reject("missing_required_field", "pubDate");
    if (!themesRaw) return reject("missing_required_field", "themes");

    const documentType = mapDocumentType(types);
    if (!documentType) return reject("unrecognized_type", types);

    const dateMatch = pubDate.match(/^\+?(\d{4}-\d{2}-\d{2})T/);
    if (!dateMatch) return reject("date_unparseable", pubDate);
    const issuedDate = dateMatch[1];

    const keyThemes = [
      ...new Set(
        themesRaw
          .split("||")
          .map((s) => s.trim())
          .filter(Boolean),
      ),
    ].slice(0, 8);
    if (keyThemes.length === 0) return reject("no_key_themes", label);

    // canonicalUrl is required + must be a valid URL.
    if (!canon) return reject("no_canonical_url", label);
    let canonicalUrl: string;
    try {
      canonicalUrl = new URL(canon).toString();
    } catch {
      return reject("invalid_url", canon);
    }

    if (!article) return reject("no_wikipedia_article", label);
    const summary = await fetchSummaryForArticleUrl(article, { ledger: ctx.reads });
    if (!summary) return reject("wikipedia_fetch_failed", article);
    if (summary.extract.length < 100) {
      return reject("description_too_short", `${article} (${summary.extract.length} chars)`);
    }

    const slug = slugify(label);
    if (!slug) return reject("slug_unresolvable", label);

    const citations = [wikidataEntityUrl(entity), canonicalUrl];
    if (!citations.includes(summary.url)) citations.push(summary.url);

    const payload: Record<string, unknown> = {
      slug,
      title: label,
      documentType,
      issuingAuthority: author,
      issuedDate,
      summary: summary.extract,
      keyThemes,
      canonicalUrl,
      relatedDocuments: [],
      citations,
      provenance: wikipediaTextProvenance(summary.url, ["summary"]),
    };

    // Verbatim opening excerpt from the canonical document text itself
    // (usually vatican.va) — cited via canonicalUrl, zero fabrication surface.
    // Fail-open: no excerpt just means the record ships metadata-only.
    const excerpt = await fetchDocumentExcerpt(canonicalUrl, { ledger: ctx.reads }).catch(
      () => null,
    );
    if (excerpt) payload.bodyExcerpt = excerpt;

    return {
      contentType: "CHURCH_DOCUMENT",
      slug,
      authorityLevel: "TRUSTED_PUBLISHER",
      citations,
      payload,
    };
  },
};

const doctorIngestor: StructuredIngestor = {
  contentType: "DOCTOR",
  id: "wikidata-doctors",
  authorityLevel: "TRUSTED_PUBLISHER",
  // The Doctors are the curated thirty-seven: Wikidata confirms them and names
  // a newly declared one for curation, but never publishes one (see the field).
  curatedSet: true,
  // Doctors of the Church — matched by the honorific label (position held P39
  // or award P166 containing "Doctor of the Church"), so it doesn't depend on a
  // single hard-coded QID. The schema is permissive (name + citations); the
  // biography comes verbatim + cited from Wikipedia when available.
  sparql: (limit, offset) =>
    `SELECT ?d (SAMPLE(?dLabel) AS ?label) (SAMPLE(?article) AS ?art) (SAMPLE(?website) AS ?site) WHERE {
  # "Doctor of the Church" (Q192499) as award received (P166), matched directly
  # via the index. The old "(P39|P166) ?honor . FILTER(CONTAINS(label,
  # 'doctor of the church'))" scanned every position/award label in Wikidata
  # (P39/P166 are among the most-used properties) and timed out at 60s+; the
  # 37-strong Doctors set is fully covered by curated content, so a fast,
  # precise query is what matters here.
  ?d wdt:P166 wd:Q192499 .
  ?d rdfs:label ?dLabel . FILTER(LANG(?dLabel) = "en")
  OPTIONAL { ?article schema:about ?d ; schema:isPartOf <https://en.wikipedia.org/> . }
  OPTIONAL { ?d wdt:P856 ?website . }
}
GROUP BY ?d
ORDER BY ?d
LIMIT ${limit} OFFSET ${offset}`,
  discoveredSources(row) {
    const site = bindingValue(row, "site");
    return site ? [site] : [];
  },
  identify(row) {
    const label = bindingValue(row, "label");
    if (!label || /^Q\d+$/.test(label)) return null;
    const base = slugify(label);
    return {
      qid: qidOf(bindingValue(row, "d")) ?? undefined,
      slug: base ? `doctor-${base}` : undefined,
      name: label,
    };
  },
  async map(row, ctx) {
    const entity = bindingValue(row, "d");
    const label = bindingValue(row, "label");
    if (!entity) return reject("missing_required_field", "d");
    if (!label) return reject("missing_required_field", "label");
    if (/^Q\d+$/.test(label)) return reject("no_english_label", label);

    const title = /\b(saint|st\.?|pope|blessed)\b/i.test(label) ? label : `Saint ${label}`;
    const citations = [wikidataEntityUrl(entity)];
    let summary: string | undefined;
    let summarySource: string | undefined;
    const article = bindingValue(row, "art");
    if (article) {
      const s = await fetchSummaryForArticleUrl(article, { ledger: ctx.reads });
      if (s) {
        summary = s.extract;
        summarySource = s.url;
        if (!citations.includes(s.url)) citations.push(s.url);
      } else if (!citations.includes(article)) {
        citations.push(article);
      }
    }

    const slug = `doctor-${slugify(label)}`;
    if (slug === "doctor-") return reject("slug_unresolvable", label);

    const payload: Record<string, unknown> = { slug, title, citations };
    if (summary && summarySource) {
      payload.summary = summary;
      payload.background = summary;
      payload.provenance = wikipediaTextProvenance(summarySource, ["summary", "background"]);
    }

    return {
      contentType: "DOCTOR",
      slug,
      authorityLevel: "TRUSTED_PUBLISHER",
      citations,
      payload,
    };
  },
};

const riteIngestor: StructuredIngestor = {
  contentType: "RITE",
  id: "wikidata-rites",
  authorityLevel: "TRUSTED_PUBLISHER",
  // The rite registry is curated (rites, uses and the Churches sui iuris), and
  // `riteCoreSlug` only lines up the labels it was written for: an unmatched
  // rite is held for curation, never published (see the field).
  curatedSet: true,
  // The recognized Catholic rites + the Eastern Catholic Churches sui iuris — a
  // fixed, factual, low-sensitivity set Wikidata covers well. The RITE schema is
  // permissive (name + citations; description optional), so a cited Wikipedia
  // abstract for the narrative is a complete, accurate record. The instance-of
  // filter requires "catholic"/"sui iuris"/"eastern catholic church" so no
  // non-Catholic rite is pulled, and a Wikipedia article is required for the
  // cited description.
  sparql: (limit, offset) =>
    `SELECT ?r (SAMPLE(?rLabel) AS ?label) (SAMPLE(?article) AS ?art) (SAMPLE(?website) AS ?site) WHERE {
  # "liturgical rite" (Q3937326) via the P31 index. The old label-CONTAINS scan
  # over every instance-of type ("sui iuris" / "eastern catholic church" / …)
  # timed out at 60s+ and published 0 rites.
  ?r wdt:P31 wd:Q3937326 .
  ?r rdfs:label ?rLabel . FILTER(LANG(?rLabel) = "en")
  ?article schema:about ?r ; schema:isPartOf <https://en.wikipedia.org/> .
  OPTIONAL { ?r wdt:P856 ?website . }
}
GROUP BY ?r
ORDER BY ?r
LIMIT ${limit} OFFSET ${offset}`,
  discoveredSources(row) {
    const site = bindingValue(row, "site");
    return site ? [site] : [];
  },
  identify(row) {
    const label = bindingValue(row, "label");
    if (!label || /^Q\d+$/.test(label)) return null;
    const core = riteCoreSlug(label);
    return {
      qid: qidOf(bindingValue(row, "r")) ?? undefined,
      slug: core ? `rite-${core}` : undefined,
      name: label,
    };
  },
  async map(row, ctx) {
    const entity = bindingValue(row, "r");
    const label = bindingValue(row, "label");
    if (!entity) return reject("missing_required_field", "r");
    if (!label) return reject("missing_required_field", "label");
    if (/^Q\d+$/.test(label)) return reject("no_english_label", label);

    // The cited descriptive narrative comes verbatim from Wikipedia; a rite with
    // only a name and no sourced description isn't publishable quality.
    const article = bindingValue(row, "art");
    if (!article) return reject("no_wikipedia_article", label);
    const summary = await fetchSummaryForArticleUrl(article, { ledger: ctx.reads });
    if (!summary) return reject("wikipedia_fetch_failed", article);
    if (summary.extract.length < 80) {
      return reject("description_too_short", `${article} (${summary.extract.length} chars)`);
    }

    // Accuracy guard: the generic "liturgical rite" class (Q3937326) also
    // contains non-Catholic rites (Orthodox / Anglican / Lutheran); only
    // publish ones that read as Catholic / in communion with Rome.
    if (!isCatholicRiteContext(`${label} ${summary.extract}`)) {
      return reject("not_catholic_context", label);
    }

    const core = riteCoreSlug(label);
    if (!core) return reject("slug_unresolvable", label);
    const slug = `rite-${core}`;

    const citations = [wikidataEntityUrl(entity), summary.url];
    const payload: Record<string, unknown> = {
      slug,
      title: label,
      summary: summary.extract,
      background: summary.extract,
      citations,
      provenance: wikipediaTextProvenance(summary.url, ["summary", "background"]),
    };

    return {
      contentType: "RITE",
      slug,
      authorityLevel: "TRUSTED_PUBLISHER",
      citations,
      payload,
    };
  },
};

/* ── Multi-source narrative resolution ──────────────────────────────────────
 * The descriptive content types (devotion, Marian title, spiritual practice)
 * carry narrative fields whose accuracy rules ask for authoritative sources —
 * not an encyclopedia. So their ingestors resolve the narrative from MULTIPLE
 * sources in priority order and cross-reference: the entity's official website
 * (P856) and "described at URL" (P973) FIRST — read verbatim with the same
 * conservative document extractor used for Church-document excerpts — and the
 * Wikipedia abstract only as the LAST resort. Every authoritative URL the entity
 * carries is cited, so each published record is cross-referenceable against more
 * than one source. A record with no sourced narrative from ANY source is
 * skipped, never invented. Network-gated + fail-open like the rest of the engine.
 */

interface SourcedNarrative {
  /** Narrative text, verbatim from the winning source. */
  text: string;
  /** URL the narrative text came from. */
  sourceUrl: string;
  /** Every authoritative URL for the entity (for multi-source citations). */
  citations: string[];
  /** True when the only narrative available was the Wikipedia fallback. */
  wikipediaFallback: boolean;
}

/** Normalise to a valid URL string, or null when the value isn't one. */
function validUrl(u: string | undefined | null): string | null {
  if (!u) return null;
  try {
    return new URL(u).toString();
  } catch {
    return null;
  }
}

/** First sentence(s) of a source text up to ~maxChars, cut on a boundary. */
export function leadText(text: string, maxChars: number): string {
  const t = text.trim().replace(/\s+/g, " ");
  if (t.length <= maxChars) return t;
  const slice = t.slice(0, maxChars);
  const stop = Math.max(slice.lastIndexOf(". "), slice.lastIndexOf("? "), slice.lastIndexOf("! "));
  if (stop > 40) return slice.slice(0, stop + 1);
  // No sentence ends in reach: end on the last whole word and mark the cut, never in the
  // middle of a word ("…on 13 May 1917, a").
  const words = /[\p{L}\p{N}]/u.test(t.charAt(maxChars - 1))
    ? slice.slice(0, maxChars - 1).replace(/[\p{L}\p{N}'’-]+$/u, "")
    : slice.slice(0, maxChars - 1);
  const ended = words.replace(/[\s,;:–—-]+$/u, "");
  return ended ? `${ended}…` : slice;
}

/**
 * Resolve the narrative for a descriptive entity from its row's sources, in
 * accuracy order: official website → described-at URL → Wikipedia (last). Reads
 * the authoritative pages verbatim via the document extractor; the Wikipedia
 * abstract is the final fallback but is always cited (when present) for
 * cross-reference.
 *
 * Returns an ATTRIBUTED rejection rather than null when no source yields
 * enough prose, and distinguishes the two failures the descriptive ingestors
 * kept confusing: an entity with NO source URL at all (`no_source_url` — a
 * Wikidata coverage gap the ingest can do nothing about) versus sources that
 * were read but were too thin (`narrative_too_short` — which, if it dominates,
 * usually means the extractor or the threshold is the problem). A source that
 * could not be read at all (timeout, 429, 5xx) is recorded in `opts.reads`,
 * and `mapSourceRow` reports the resulting rejection as `source_read_failed`.
 */
async function resolveSourcedNarrative(
  row: SparqlBinding,
  opts: { minChars?: number; reads?: SourceReadLedger } = {},
): Promise<SourcedNarrative | MapRejection> {
  const minChars = opts.minChars ?? 120;
  const site = validUrl(bindingValue(row, "site"));
  const desc = validUrl(bindingValue(row, "desc"));
  const art = bindingValue(row, "art");

  // 1) Authoritative sources first. fetchDocumentExcerpt is conservative (real
  //    prose only) and fail-open, so a flaky/empty official page just falls
  //    through to the next source.
  let text: string | null = null;
  let sourceUrl = "";
  for (const url of [site, desc].filter((u): u is string => Boolean(u))) {
    const excerpt = await fetchDocumentExcerpt(url, { ledger: opts.reads }).catch(() => null);
    if (excerpt && excerpt.trim().length >= minChars) {
      text = excerpt.trim();
      sourceUrl = url;
      break;
    }
  }

  // 2) Wikipedia — the LAST resort for the narrative, but always read + cite it
  //    (when present) so the record carries an independent cross-reference.
  let wikiUrl: string | null = null;
  if (art) {
    const summary = await fetchSummaryForArticleUrl(art, { ledger: opts.reads }).catch(() => null);
    if (summary) {
      wikiUrl = validUrl(summary.url) ?? validUrl(art);
      if (!text && summary.extract.trim().length >= minChars) {
        text = summary.extract.trim();
        sourceUrl = wikiUrl ?? "";
      }
    }
  }

  if (!text || !sourceUrl) {
    const tried = [site, desc, wikiUrl ?? art].filter(Boolean);
    return tried.length === 0
      ? reject("no_source_url", "no P856 / P973 / en.wikipedia article on the entity")
      : reject("narrative_too_short", `< ${minChars} chars from ${tried.join(" ")}`);
  }

  const citations: string[] = [];
  for (const u of [site, desc, wikiUrl].filter((u): u is string => Boolean(u))) {
    if (!citations.includes(u)) citations.push(u);
  }
  return { text, sourceUrl, citations, wikipediaFallback: sourceUrl === wikiUrl };
}

/** Common SPARQL projection of an entity's authoritative source URLs. */
function sourcedEntitySources(row: SparqlBinding): string[] {
  const out: string[] = [];
  const site = bindingValue(row, "site");
  const desc = bindingValue(row, "desc");
  if (site) out.push(site);
  if (desc) out.push(desc);
  return out;
}

/**
 * Classify a devotion's type from its name + sourced text into the schema's
 * free-text `devotionType`. Reads only the source text — never invents — and
 * falls back to the always-valid "Catholic devotion". A devotion NAMED for Saint
 * Joseph (his Chaste Heart, his Sorrows and Joys) is a devotion to a saint, however
 * much its text says of Mary, his spouse: the Chaste Heart of Joseph was filed as a
 * Marian devotion.
 */
export function classifyDevotionType(text: string, name = ""): string {
  if (/\bjoseph\b/i.test(name)) return "Devotion to a saint";
  const t = text.toLowerCase();
  if (/sacred heart/.test(t)) return "Devotion to the Sacred Heart";
  if (/immaculate heart/.test(t)) return "Devotion to the Immaculate Heart";
  if (/divine mercy/.test(t)) return "Divine Mercy devotion";
  if (/holy face/.test(t)) return "Devotion to the Holy Face";
  if (/precious blood/.test(t)) return "Devotion to the Precious Blood";
  if (/blessed sacrament|eucharist|adoration|forty hours|corpus christi/.test(t)) {
    return "Eucharistic devotion";
  }
  if (
    /rosary|scapular|our lady|blessed virgin|\bmary\b|marian|guadalupe|fátima|fatima|lourdes/.test(
      t,
    )
  ) {
    return "Marian devotion";
  }
  if (/\bsaint\b|\bst\.\s/.test(t)) return "Devotion to a saint";
  return "Catholic devotion";
}

const devotionIngestor: StructuredIngestor = {
  contentType: "DEVOTION",
  id: "wikidata-devotions",
  authorityLevel: "TRUSTED_PUBLISHER",
  // Catholic devotions — enumerated by an instance-of label containing
  // "devotion" (robust to QID drift, like the rite/church-document filters).
  // The narrative comes from the devotion's official source first and Wikipedia
  // only as a last resort; both source URLs are cited for cross-reference.
  sparql: (limit, offset) =>
    `SELECT ?d (SAMPLE(?dLabel) AS ?label) (GROUP_CONCAT(DISTINCT ?typeLabel; SEPARATOR="||") AS ?types) (SAMPLE(?site) AS ?site) (SAMPLE(?described) AS ?desc) (SAMPLE(?article) AS ?art) WHERE {
  # Marian devotion (Q1898047) + Catholic devotion (Q3054723) via the P31 index.
  # The old "?type rdfs:label ?l . FILTER(CONTAINS(?l,'devotion'))" scanned every
  # instance-of label in Wikidata and timed out at 60s+, publishing 0 devotions.
  VALUES ?type { wd:Q1898047 wd:Q3054723 }
  ?d wdt:P31 ?type .
  ?type rdfs:label ?typeLabel . FILTER(LANG(?typeLabel) = "en")
  ?d rdfs:label ?dLabel . FILTER(LANG(?dLabel) = "en")
  OPTIONAL { ?d wdt:P856 ?site . }
  OPTIONAL { ?d wdt:P973 ?described . }
  OPTIONAL { ?article schema:about ?d ; schema:isPartOf <https://en.wikipedia.org/> . }
}
GROUP BY ?d
ORDER BY ?d
LIMIT ${limit} OFFSET ${offset}`,
  discoveredSources: sourcedEntitySources,
  identify(row) {
    const label = bindingValue(row, "label");
    if (!label || /^Q\d+$/.test(label)) return null;
    return {
      qid: qidOf(bindingValue(row, "d")) ?? undefined,
      slug: slugify(label) || undefined,
      name: label,
    };
  },
  async map(row, ctx) {
    const entity = bindingValue(row, "d");
    const label = bindingValue(row, "label");
    if (!entity) return reject("missing_required_field", "d");
    if (!label) return reject("missing_required_field", "label");
    if (/^Q\d+$/.test(label)) return reject("no_english_label", label);

    // De-overlap with the MARIAN_TITLE ingestor: both draw from the
    // Marian-devotion class (Q1898047). A Marian-title-named entity ("Our Lady
    // …", a Marian "Litany …") is owned by the MARIAN_TITLE ingestor, so skip
    // it here — otherwise the same entity would publish as BOTH a DEVOTION and
    // a MARIAN_TITLE under the same slug.
    if (MARIAN_TITLE_LABEL_RE.test(label)) {
      return reject("owned_by_other_ingestor", `MARIAN_TITLE owns "${label}"`);
    }

    const narrative = await resolveSourcedNarrative(row, { reads: ctx.reads });
    if (isRejection(narrative)) return narrative;

    const slug = slugify(label);
    if (!slug) return reject("slug_unresolvable", label);

    const types = bindingValue(row, "types") ?? "";
    const citations = [...new Set([wikidataEntityUrl(entity), ...narrative.citations])];
    const payload: Record<string, unknown> = {
      slug,
      title: label,
      summary: leadText(narrative.text, 280),
      background: narrative.text,
      devotionType: classifyDevotionType(`${label} ${types} ${narrative.text}`, label),
      practiceInstructions: narrative.text,
      relatedPrayers: [],
      relatedSaints: [],
      citations,
    };
    if (narrative.wikipediaFallback) {
      payload.provenance = wikipediaTextProvenance(narrative.sourceUrl, [
        "summary",
        "background",
        "practiceInstructions",
      ]);
    }
    return {
      contentType: "DEVOTION",
      slug,
      authorityLevel: "TRUSTED_PUBLISHER",
      citations,
      payload,
    };
  },
};

const marianTitleIngestor: StructuredIngestor = {
  contentType: "MARIAN_TITLE",
  id: "wikidata-marian-titles",
  authorityLevel: "TRUSTED_PUBLISHER",
  // Titles / invocations of the Blessed Virgin Mary, enumerated by an
  // instance-of label naming a Marian title. Narrative + cross-reference resolve
  // exactly as for devotions (official source first, Wikipedia last).
  sparql: (limit, offset) =>
    `SELECT ?m (SAMPLE(?mLabel) AS ?label) (SAMPLE(?site) AS ?site) (SAMPLE(?described) AS ?desc) (SAMPLE(?article) AS ?art) WHERE {
  # Marian titles / invocations, taken from the Marian-devotion class (Q1898047)
  # and narrowed to title-like entities by name ("Our Lady …", "Madonna …",
  # "Virgin …", a Marian "Litany …"). The name FILTER is applied AFTER the P31
  # index has already reduced to the small Marian-devotion set, so it is fast —
  # unlike the old "?type rdfs:label ?l . FILTER(CONTAINS(?l,'title of mary'))"
  # scan over every instance-of label, which timed out at 60s+.
  ?m wdt:P31 wd:Q1898047 .
  ?m rdfs:label ?mLabel . FILTER(LANG(?mLabel) = "en")
  FILTER(CONTAINS(?mLabel, "Our Lady") || CONTAINS(?mLabel, "Madonna") || CONTAINS(?mLabel, "Virgin") || CONTAINS(?mLabel, "Blessed Virgin") || CONTAINS(?mLabel, "Litany"))
  OPTIONAL { ?m wdt:P856 ?site . }
  OPTIONAL { ?m wdt:P973 ?described . }
  OPTIONAL { ?article schema:about ?m ; schema:isPartOf <https://en.wikipedia.org/> . }
}
GROUP BY ?m
ORDER BY ?m
LIMIT ${limit} OFFSET ${offset}`,
  discoveredSources: sourcedEntitySources,
  identify(row) {
    const label = bindingValue(row, "label");
    if (!label || /^Q\d+$/.test(label)) return null;
    return {
      qid: qidOf(bindingValue(row, "m")) ?? undefined,
      slug: slugify(label) || undefined,
      name: label,
    };
  },
  async map(row, ctx) {
    const entity = bindingValue(row, "m");
    const label = bindingValue(row, "label");
    if (!entity) return reject("missing_required_field", "m");
    if (!label) return reject("missing_required_field", "label");
    if (/^Q\d+$/.test(label)) return reject("no_english_label", label);

    const narrative = await resolveSourcedNarrative(row, { reads: ctx.reads });
    if (isRejection(narrative)) return narrative;

    const slug = slugify(label);
    if (!slug) return reject("slug_unresolvable", label);

    const citations = [...new Set([wikidataEntityUrl(entity), ...narrative.citations])];
    const payload: Record<string, unknown> = {
      slug,
      title: label,
      summary: leadText(narrative.text, 280),
      origin: narrative.text,
      theologicalSignificance: narrative.text,
      associatedPrayers: [],
      citations,
    };
    if (narrative.wikipediaFallback) {
      payload.provenance = wikipediaTextProvenance(narrative.sourceUrl, [
        "summary",
        "origin",
        "theologicalSignificance",
      ]);
    }
    return {
      contentType: "MARIAN_TITLE",
      slug,
      authorityLevel: "TRUSTED_PUBLISHER",
      citations,
      payload,
    };
  },
};

type PracticeKind =
  | "contemplative_prayer"
  | "lectio_divina"
  | "examen"
  | "fasting"
  | "almsgiving"
  | "pilgrimage"
  | "stations_of_the_cross"
  | "spiritual_direction"
  | "discernment"
  | "vocation"
  | "mortification"
  | "other";

/**
 * Map a practice's name + sourced text to the schema's `practiceKind` enum, or
 * null when it is NOT a recognised Catholic practice — so the ingestor skips it
 * rather than publish a non-Catholic meditation technique (the schema's explicit
 * accuracy rule). Ordered most-specific first.
 */
/**
 * True only when the text reads as a Catholic/Christian practice. The generic
 * Wikidata "spiritual practice" class (Q2270606) also contains Islamic (ṣalāt,
 * ṣawm), Mandaean (ṣauma), Taoist (shijie), Buddhist (Vassa, deity yoga,
 * Ngöndro), Sikh (kesh) and New-Age (sound bath, reality shifting) practices —
 * every one of those was measured live on the first page of the corpus — and
 * `classifyPracticeKind` matches on the practice *kind*
 * (fasting / prayer / pilgrimage) which those share — so without this guard a
 * non-Catholic practice would publish as a Catholic one. Requires a positive
 * Christian signal AND the absence of another religion's signal (skip-on-doubt,
 * consistent with the worker's accuracy-first rule).
 */
/**
 * Label pattern for a Marian title/invocation ("Our Lady …", "Madonna …",
 * a Marian "Litany …", "Virgin …"). Shared so the MARIAN_TITLE ingestor's
 * SPARQL and the DEVOTION ingestor's de-overlap guard use the SAME definition:
 * a Marian-devotion-class entity matching this is published as a MARIAN_TITLE,
 * and the DEVOTION ingestor skips it, so the two never emit the same entity
 * (same slug) under two content types.
 */
export const MARIAN_TITLE_LABEL_RE = /our lady|madonna|blessed virgin|\bvirgin\b|\blitany\b/i;

/**
 * A label whose SUBJECT is Mary under one of her titles. Anchored at the start:
 * "Saint Gabriel of Our Lady of Sorrows" is a saint who took a Marian name.
 */
export const MARIAN_TITLE_SUBJECT_RE =
  /^(?:the\s+)?(?:our lady|madonna|blessed virgin|virgin of|virgen de|notre[- ]dame|nossa senhora|nuestra se[ñn]ora)\b/i;

/**
 * True only when the text reads as a *Catholic* liturgical rite. The generic
 * Wikidata "liturgical rite" class (Q3937326) also contains non-Catholic rites
 * (Eastern Orthodox, Oriental Orthodox, Anglican, Lutheran), so — exactly like
 * the spiritual-practice guard — the rite ingestor must screen for Catholicity
 * or it would publish a non-Catholic rite as a Catholic one (a doctrinal
 * accuracy violation). Accepts an explicit Catholic / in-communion marker;
 * rejects a clear non-Catholic tradition; skips on doubt (accuracy-first).
 */
export function isCatholicRiteContext(text: string): boolean {
  const t = text.toLowerCase();
  if (
    /catholic|sui iuris|sui juris|in full communion|in communion with (rome|the (roman )?catholic|the holy see)|holy see|\bvatican|latin (church|rite)|roman rite|eastern catholic/.test(
      t,
    )
  ) {
    return true;
  }
  // No Catholic marker: reject when it clearly belongs to another tradition;
  // otherwise skip (uncertain → not published).
  return false;
}

export function isCatholicPracticeContext(text: string): boolean {
  const t = text.toLowerCase();
  const otherReligion =
    /\bislam|islamic|muslim|sufi|qur'?an|\bhindu|hinduism|buddhis|\bzen\b|taoism|taoist|shinto|sikh|\bjain|mandaean|mandaeism|pagan|wicca|neopagan|new age|kabbalah|shaman/.test(
      t,
    );
  if (otherReligion) return false;
  // Separated Western/Eastern communions. The positive Christian signal below
  // is satisfied by any "church" / "scripture" / "worship" wording, so on its
  // own it reads a Reformed practice as Catholic: measured live, "exclusive
  // psalmody" (Q2078967 — "practised by several Protestant, especially
  // Reformed denominations") passed this guard and was stopped only by
  // `classifyPracticeKind` having no branch for it. One classifier branch away
  // from publishing a Calvinist practice as a Catholic devotion.
  //
  // It disqualifies only in the ABSENCE of an explicitly Catholic marker, and
  // that qualification is not a softening — it is what the measured text
  // requires. The flagship Catholic practices name the other communions
  // themselves: the Stations of the Cross "can be found in ... the Catholic,
  // Lutheran, Anglican and Methodist traditions", and Eucharistic adoration is
  // "primarily in Western Catholicism ... but also ... certain Lutheran and
  // Anglican traditions". Both carry "Catholic" and both must publish, so a
  // bare blacklist would throw away the best content this ingestor has. Nor
  // can the Catholic marker be required unconditionally: lectio divina ("In
  // Western Christianity …") and the novena ("in Christianity …") never say
  // the word.
  const separatedCommunion =
    /anglican|episcopal(ian)?\b|protestant|reformed (church|tradition|denomination|worship)|calvinis|presbyterian|lutheran|methodist|anabaptist|nonconformist|puritan|quaker|pentecostal|mormon|latter-day saint|jehovah's witness|old catholic|eastern orthodox|oriental orthodox|coptic orthodox|russian orthodox|greek orthodox/.test(
      t,
    );
  // `(?!os)` so "Catholicos" — the title of the Armenian Apostolic and Assyrian
  // primates — is not read as a Catholic marker that exempts the text from the
  // separated-communion veto. "Catholicism" / "Catholicity" still match.
  const catholicMarker =
    /\bcatholic(?!os)|holy see|\bvatican|magisterium|roman rite|latin church|\bpope\b|papal|\bmagisterial/.test(
      t,
    );
  if (separatedCommunion && !catholicMarker) return false;
  const christian =
    /catholic|christian|christ\b|\bchurch\b|\bgospel|\bliturg|sacrament|\bmonast|benedictine|ignatian|carmelite|franciscan|dominican|jesuit|\bmass\b|rosary|eucharist|scripture|\bbible|apostol|\bsaint|holy see|\bvatican|desert father/.test(
      t,
    );
  return christian;
}

export function classifyPracticeKind(text: string): PracticeKind | null {
  const t = text.toLowerCase();
  if (/lectio divina/.test(t)) return "lectio_divina";
  if (/examen|examination of conscience/.test(t)) return "examen";
  if (/stations of the cross|way of the cross|via crucis/.test(t)) return "stations_of_the_cross";
  if (/\bfasting\b|\bfast\b|abstinence/.test(t)) return "fasting";
  if (/almsgiving|\balms\b/.test(t)) return "almsgiving";
  if (/pilgrimage|\bpilgrim\b/.test(t)) return "pilgrimage";
  if (/spiritual direction|spiritual director/.test(t)) return "spiritual_direction";
  if (/\bdiscernment\b/.test(t)) return "discernment";
  if (
    /contemplative prayer|contemplation|eucharistic adoration|\badoration\b|mental prayer/.test(t)
  ) {
    return "contemplative_prayer";
  }
  if (/mortification|\bpenance\b|penitential/.test(t)) return "mortification";
  if (/\bvocation\b/.test(t)) return "vocation";
  return null;
}

const spiritualPracticeIngestor: StructuredIngestor = {
  contentType: "SPIRITUAL_PRACTICE",
  id: "wikidata-spiritual-practices",
  authorityLevel: "TRUSTED_PUBLISHER",
  // Catholic spiritual practices, enumerated broadly by instance-of label and
  // then narrowed by `classifyPracticeKind` (an unrecognised practice is
  // skipped, keeping non-Catholic techniques out). Multi-source narrative as
  // above; the practice's own approved source is preferred over Wikipedia.
  sparql: (limit, offset) =>
    `SELECT ?p (SAMPLE(?pLabel) AS ?label) (SAMPLE(?site) AS ?site) (SAMPLE(?described) AS ?desc) (SAMPLE(?article) AS ?art) WHERE {
  # "spiritual practice" (Q2270606) via the P31 index; map()'s
  # classifyPracticeKind then keeps only recognised Catholic practices and skips
  # the rest. The old label-CONTAINS scan over every instance-of type timed out
  # at 60s+ and published 0.
  ?p wdt:P31 wd:Q2270606 .
  ?p rdfs:label ?pLabel . FILTER(LANG(?pLabel) = "en")
  OPTIONAL { ?p wdt:P856 ?site . }
  OPTIONAL { ?p wdt:P973 ?described . }
  OPTIONAL { ?article schema:about ?p ; schema:isPartOf <https://en.wikipedia.org/> . }
}
GROUP BY ?p
ORDER BY ?p
LIMIT ${limit} OFFSET ${offset}`,
  discoveredSources: sourcedEntitySources,
  identify(row) {
    const label = bindingValue(row, "label");
    if (!label || /^Q\d+$/.test(label)) return null;
    return {
      qid: qidOf(bindingValue(row, "p")) ?? undefined,
      slug: slugify(label) || undefined,
      name: label,
    };
  },
  async map(row, ctx) {
    const entity = bindingValue(row, "p");
    const label = bindingValue(row, "label");
    if (!entity) return reject("missing_required_field", "p");
    if (!label) return reject("missing_required_field", "label");
    if (/^Q\d+$/.test(label)) return reject("no_english_label", label);

    // summary + instructions both require ≥50 chars, so demand a fuller source.
    const narrative = await resolveSourcedNarrative(row, { minChars: 140, reads: ctx.reads });
    if (isRejection(narrative)) return narrative;

    // Accuracy guard: the generic "spiritual practice" class contains other
    // religions' practices; only publish ones that read as Catholic/Christian.
    if (!isCatholicPracticeContext(`${label} ${narrative.text}`)) {
      return reject("not_catholic_context", label);
    }

    const practiceKind = classifyPracticeKind(`${label} ${narrative.text}`);
    if (!practiceKind) return reject("unrecognized_type", `practiceKind for "${label}"`);

    const slug = slugify(label);
    if (!slug) return reject("slug_unresolvable", label);

    const lead = leadText(narrative.text, 300);
    const summary = lead.length >= 50 ? lead : narrative.text;
    const citations = [...new Set([wikidataEntityUrl(entity), ...narrative.citations])];
    const payload: Record<string, unknown> = {
      slug,
      title: label,
      summary,
      practiceKind,
      instructions: narrative.text,
      relatedPrayers: [],
      relatedSaints: [],
      citations,
    };
    if (narrative.wikipediaFallback) {
      payload.provenance = wikipediaTextProvenance(narrative.sourceUrl, [
        "summary",
        "instructions",
      ]);
    }
    return {
      contentType: "SPIRITUAL_PRACTICE",
      slug,
      authorityLevel: "TRUSTED_PUBLISHER",
      citations,
      payload,
    };
  },
};

/**
 * All registered structured ingestors. Extend this to cover more types.
 *
 * There is deliberately NO council ingestor: the twenty-one ecumenical
 * councils are all curated (`knowledge/church-history.ts`), and on Wikidata
 * only Vatican I carries the inception (P571) the query required — so it could
 * never publish anything, yet took a Query-Service round-trip every time the
 * LRU tiebreak picked it. Loosening the query would only have produced
 * duplicates under Wikidata's differing labels ("First Council of Ephesus").
 */
export const STRUCTURED_INGESTORS: StructuredIngestor[] = [
  popeIngestor,
  saintIngestor,
  churchDocumentIngestor,
  doctorIngestor,
  riteIngestor,
  devotionIngestor,
  marianTitleIngestor,
  spiritualPracticeIngestor,
];

export function ingestorFor(contentType: string): StructuredIngestor | undefined {
  return STRUCTURED_INGESTORS.find((i) => i.contentType === contentType);
}
