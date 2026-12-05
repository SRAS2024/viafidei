/**
 * Structured facts about a saint, read from Wikidata BY QID — the shared
 * vocabulary of the SAINT ingestor (`ingestors.ts`) and the published-saint
 * repair sweep (`saint-repair.ts`).
 *
 * Why QIDs and not labels: the previous ingest mapped the P411 canonization
 * status by label substring, so every item whose English label contains
 * "saint" — the generic "saint" (Q43115, which Wikidata gives to Orthodox,
 * Anglican, Coptic and folk saints alike), "Eastern Orthodox saint", "Anglican
 * saint", "folk saint" — published as a Catholic `canonized`, and the Orthodox
 * monastic honorific "The Venerable" published as the Catholic pre-beatification
 * stage `venerable`. Every rule below is keyed to a specific Wikidata item, and
 * the generic "saint" only counts when the entity's own religion (P140) is the
 * Catholic Church. Nothing here reads prose for a status.
 *
 * Why not prose for the saint TYPE either: a keyword scan of the Wikipedia
 * abstract labelled St Patrick and St Ansgar "apostle" ("Apostle of Ireland"),
 * St John Vianney "virgin" (his abstract mentions the Virgin Mary) and every
 * modern saint "pope" ("canonized by Pope …"). The type is now derived from the
 * entity's positions (P39), occupations (P106), awards (P166), statuses (P411)
 * and the article's own infobox `titles`; prose is consulted only for the
 * unambiguous "martyr" / "Doctor of the Church" phrases, and never for
 * apostle / pope / virgin.
 *
 * Skip-on-doubt throughout: a null status means "cannot prove Catholic
 * veneration from the structured record" and the caller does not publish.
 */

import type { SparqlBinding } from "./wikidata";
import { bindingList, bindingValue, qidOf } from "./wikidata";

export type CanonizationStatus = "canonized" | "beatified" | "venerable" | "servant_of_god";

export type SaintType =
  | "martyr"
  | "doctor_of_the_church"
  | "virgin"
  | "confessor"
  | "religious"
  | "lay"
  | "bishop"
  | "pope"
  | "apostle"
  | "evangelist"
  | "founder"
  | "missionary"
  | "other";

/* ── Wikidata items (verified against the live graph on 2026-09-06) ─────── */

/** P411 items that are Catholic-specific canonization statuses. */
export const CATHOLIC_STATUS_QIDS: Record<CanonizationStatus, readonly string[]> = {
  // Catholic saint · canonized saint · pre-congregation saint · canonization
  canonized: ["Q3464126", "Q123110154", "Q18344276", "Q51621"],
  // blessed · beatification
  beatified: ["Q2369287", "Q51620"],
  // Venerable (shared with Orthodox/Protestant usage — see resolve rule)
  venerable: ["Q51619"],
  // Servant of God
  servant_of_god: ["Q869974"],
};

/** The generic "saint" item — Catholic only when P140 says so. */
export const GENERIC_SAINT_QID = "Q43115";

/**
 * P411 items that PROVE a non-Catholic (or non-ecclesial) veneration: the
 * Orthodox "The Venerable", Eastern Orthodox saint, Coptic saint, Anglican
 * saint, folk saint, "list of Eastern Orthodox saints", Right-Believing, New
 * Martyr. Deliberately NOT here: hieromartyr / great martyr / thaumaturge —
 * Orthodox-style titles that Wikidata also gives to pre-schism saints the
 * Catholic Church venerates (St Lawrence carries only "hieromartyr").
 */
export const NON_CATHOLIC_STATUS_QIDS: readonly string[] = [
  "Q12774503",
  "Q108801814",
  "Q108803172",
  "Q7402454",
  "Q5464477",
  "Q6569751",
  "Q4087714",
  "Q2389950",
];

/** P140 items meaning "Catholic". */
export const CATHOLIC_RELIGION_QIDS: readonly string[] = ["Q9592", "Q1841", "Q49376"];

/** P140 items meaning an Orthodox / Anglican / Coptic / Protestant body. */
export const NON_CATHOLIC_RELIGION_QIDS: readonly string[] = [
  "Q3333484", // Eastern Orthodoxy
  "Q35032", // Eastern Orthodox Church
  "Q60995", // Russian Orthodox Church
  "Q7970362", // Greek Orthodoxy
  "Q211004", // Ecumenical Patriarchate of Constantinople
  "Q192173", // Georgian Orthodox Church
  "Q242758", // Bulgarian Orthodox Church
  "Q683724", // Armenian Apostolic Church
  "Q179829", // Ethiopian Orthodox Tewahedo Church
  "Q210540", // Syriac Orthodox Church
  "Q198998", // Coptic Orthodox Church
  "Q49377", // Oriental Orthodox churches
  "Q111464733", // Oriental Orthodoxy
  "Q6423963", // Anglicanism
  "Q82708", // Church of England
  "Q75809", // Lutheranism
];

/** Label fallback for religions whose QID is not enumerated above. */
const NON_CATHOLIC_RELIGION_LABEL_RE =
  /orthodox|anglican|coptic|lutheran|episcopal|protestant|presbyterian|methodist|calvinis|reformed church|church of (england|sweden|norway|denmark|ireland|scotland)/i;

const MARTYR_OCCUPATION_QIDS = ["Q6498826", "Q107013"]; // martyr · Christian martyr
// hieromartyr · great martyr · Reverend Martyr · New Martyr · passion bearer
const MARTYR_STATUS_QIDS = ["Q2993173", "Q3332786", "Q4377390", "Q2389950", "Q2032316"];
const DOCTOR_AWARD_QID = "Q192499";
/**
 * The Apostles, by their own items: the Twelve, Matthias, Paul and Barnabas, whom
 * Scripture calls Apostles, with John the Evangelist and James "brother of the Lord",
 * whom the Latin tradition holds to be John and James the Less. Wikidata also gives
 * the "apostle" position to the Seventy of the Eastern calendars (Crescens, Prochorus,
 * Apollos, Epaphroditus), whom the Church calls disciples, so the position is not
 * enough.
 */
const APOSTLE_PERSON_QIDS: ReadonlySet<string> = new Set([
  "Q33923", // Peter
  "Q9200", // Paul
  "Q43399", // Andrew
  "Q43999", // James the Greater
  "Q44015", // John the Apostle
  "Q328804", // John the Evangelist
  "Q43675", // Philip
  "Q43982", // Bartholomew
  "Q43600", // Matthew
  "Q43669", // Thomas
  "Q44047", // James, son of Alphaeus
  "Q26925", // James, brother of the Lord
  "Q43945", // Jude
  "Q12871", // Simon the Zealot
  "Q44020", // Matthias
  "Q185856", // Barnabas
]);
/** The Evangelists who were not of the Twelve: Mark and Luke. */
const EVANGELIST_PERSON_QIDS: ReadonlySet<string> = new Set(["Q31966", "Q128538"]);
const POPE_QID = "Q19546";
// bishop · Catholic bishop · archbishop · diocesan bishop
const BISHOP_QIDS = ["Q29182", "Q611644", "Q49476", "Q1144278"];
const FOUNDER_QID = "Q4479442";
const MISSIONARY_QID = "Q219477";
const CONSECRATED_VIRGIN_QID = "Q1520404";
const CONFESSOR_STATUS_QID = "Q2354129";
const RELIGIOUS_QIDS = [
  "Q733786", // monk
  "Q191808", // nun
  "Q42603", // priest
  "Q250867", // Catholic priest
  "Q1469535", // Latin Catholic priest
  "Q103163", // abbot
  "Q1646408", // abbess
  "Q548320", // friar
  "Q189829", // hermit
  "Q2138822", // regular cleric
  "Q2109894", // Christian monk
  "Q161944", // deacon
  "Q25393460", // Catholic deacon
  "Q105169902", // Latin Catholic deacon
  "Q831474", // presbyter
];

/** "Catholic Encyclopedia" (1907–1913), the work its Wikisource articles are `published in`. */
export const CATHOLIC_ENCYCLOPEDIA_QID = "Q302556";

/** Wikisource URL prefix of the Encyclopedia's articles. */
const CE_WIKISOURCE_PREFIX = "https://en.wikisource.org/wiki/Catholic_Encyclopedia_(1913)/";

/* ── SPARQL projection shared by the ingestor and the repair sweep ─────── */

/**
 * SELECT columns for the saint facts. `?s` must be the entity variable and the
 * caller must `GROUP BY ?s`.
 */
export const SAINT_FACTS_SELECT = `?s (SAMPLE(?sLabel) AS ?label) (SAMPLE(?sDesc) AS ?description)
  (GROUP_CONCAT(DISTINCT ?feastKey; SEPARATOR="||") AS ?feasts)
  (GROUP_CONCAT(DISTINCT ?statusItem; SEPARATOR="||") AS ?statuses)
  (GROUP_CONCAT(DISTINCT ?religion; SEPARATOR="||") AS ?religions)
  (GROUP_CONCAT(DISTINCT ?religionLabel; SEPARATOR="||") AS ?religionLabels)
  (GROUP_CONCAT(DISTINCT ?position; SEPARATOR="||") AS ?positions)
  (GROUP_CONCAT(DISTINCT ?occupation; SEPARATOR="||") AS ?occupations)
  (GROUP_CONCAT(DISTINCT ?award; SEPARATOR="||") AS ?awards)
  (SAMPLE(?bishopSee) AS ?bishopSee) (SAMPLE(?founded) AS ?founded)
  (SAMPLE(?born) AS ?born) (SAMPLE(?died) AS ?died)
  (SAMPLE(?article) AS ?art) (GROUP_CONCAT(DISTINCT ?altArticle; SEPARATOR="||") AS ?altArts)
  (SAMPLE(?website) AS ?site)
  (GROUP_CONCAT(DISTINCT ?ceId; SEPARATOR="||") AS ?ceIds)
  (GROUP_CONCAT(DISTINCT ?ceArticle; SEPARATOR="||") AS ?ceArts)`;

/**
 * WHERE patterns for the saint facts (all OPTIONAL except the English label).
 * Feast values are projected as their English calendar-date label when the
 * value is an item ("23 August") and as the raw literal otherwise.
 *
 * COST NOTE — why `bishopSee` / `founded` are `EXISTS` and not OPTIONAL joins.
 * Every OPTIONAL here joins on the same `?s`, so one saint's intermediate
 * result is the CROSS PRODUCT of its statement counts. For John Paul II
 * (Q989: 7 positions × 15 occupations × 29 awards × 11 founded organisations ×
 * 7 episcopal sees × 3 religions × 5 alt articles) that is millions of rows for
 * a single entity, and the Query Service hit its 60s cap and returned HTTP 504
 * even when he was the ONLY entity bound — measured. Both of these facts are
 * read as booleans (`SaintFacts.bishopSee` / `.founded`), never as lists, so
 * asking `EXISTS` instead of joining removes two whole factors from that
 * product and leaves the answer identical. Measured on the same page:
 * 504 after 65s → HTTP 200 in 3.1s for Q989 alone, 8.9s for the 59-entity page
 * containing him. Do NOT turn either back into an OPTIONAL join.
 *
 * The two Catholic Encyclopedia patterns are lists, so they are joined — but
 * each is (almost always) single-valued: one Catholic Encyclopedia ID (P3241)
 * and at most one Wikisource article whose `main subject` (P921) is the saint
 * and which was `published in` (P1433) the Encyclopedia (Q302556). Both stay
 * factors of ~1 in the product above.
 */
export const SAINT_FACTS_PATTERNS = `?s rdfs:label ?sLabel . FILTER(LANG(?sLabel) = "en")
  BIND(EXISTS { ?s wdt:P39 ?seeItem . ?seeItem wdt:P279* wd:Q29182 } AS ?bishopSee)
  BIND(EXISTS { ?foundedOrg wdt:P112 ?s } AS ?founded)
  OPTIONAL { ?s schema:description ?sDesc . FILTER(LANG(?sDesc) = "en") }
  OPTIONAL { ?s wdt:P841 ?feast . OPTIONAL { ?feast rdfs:label ?feastName0 . FILTER(LANG(?feastName0) = "en") } BIND(COALESCE(?feastName0, STR(?feast)) AS ?feastKey) }
  OPTIONAL { ?s wdt:P411 ?statusItem . }
  OPTIONAL { ?s wdt:P140 ?religion . OPTIONAL { ?religion rdfs:label ?religionLabel . FILTER(LANG(?religionLabel) = "en") } }
  OPTIONAL { ?s wdt:P39 ?position . }
  OPTIONAL { ?s wdt:P106 ?occupation . }
  OPTIONAL { ?s wdt:P166 ?award . }
  OPTIONAL { ?s wdt:P569 ?born . }
  OPTIONAL { ?s wdt:P570 ?died . }
  OPTIONAL { ?article schema:about ?s ; schema:isPartOf <https://en.wikipedia.org/> . }
  OPTIONAL { ?altArticle schema:about ?s ; schema:isPartOf ?altWiki . VALUES ?altWiki { <https://it.wikipedia.org/> <https://es.wikipedia.org/> <https://fr.wikipedia.org/> <https://de.wikipedia.org/> <https://pl.wikipedia.org/> } }
  OPTIONAL { ?s wdt:P856 ?website . }
  OPTIONAL { ?s wdt:P3241 ?ceId . }
  OPTIONAL { ?ceItem wdt:P921 ?s ; wdt:P1433 wd:${CATHOLIC_ENCYCLOPEDIA_QID} . ?ceArticle schema:about ?ceItem ; schema:isPartOf <https://en.wikisource.org/> . }`;

/**
 * One SPARQL query for the full facts of an EXPLICIT set of entities.
 *
 * This is the hydration half of the two-phase saint ingest: the entity set is
 * bounded by `VALUES`, so the aggregate work is proportional to the page rather
 * than to the whole corpus. The projection and patterns are the ones above, so
 * the row shape `parseSaintFacts` consumes is exactly the one it always was.
 */
export function saintFactsSparqlForQids(qids: string[]): string {
  return `SELECT ${SAINT_FACTS_SELECT} WHERE {
  VALUES ?s { ${qids.map((q) => `wd:${q}`).join(" ")} }
  ${SAINT_FACTS_PATTERNS}
}
GROUP BY ?s
ORDER BY ?s`;
}

/** Preference order for a non-English article when there is no enwiki one. */
export const ALT_ARTICLE_LANGS = ["it", "es", "fr", "de", "pl"] as const;

export interface SaintFacts {
  qid: string;
  entityUri: string;
  label: string;
  description: string | null;
  /** Raw feast values ("23 August" labels or date literals). */
  feasts: string[];
  /** P411 items (QIDs). */
  statuses: string[];
  /** P140 items (QIDs) + their English labels. */
  religions: string[];
  religionLabels: string[];
  positions: string[];
  occupations: string[];
  awards: string[];
  bishopSee: boolean;
  founded: boolean;
  birthYear: number | null;
  deathYear: number | null;
  enArticle: string | null;
  altArticles: string[];
  website: string | null;
  /** Catholic Encyclopedia IDs (P3241, New Advent's "08201c"). */
  ceIds: string[];
  /** Wikisource pages of the Catholic Encyclopedia articles about the saint. */
  ceArticles: string[];
}

/**
 * Truthiness of a binding that may be an `EXISTS` boolean literal ("true" /
 * "false") or — from an older projection that joined the value — a bound entity
 * URI. Both forms must read the same way: unbound and the literal "false" are
 * false, anything else is true. (`Boolean("false")` is `true` in JS, which is
 * exactly the trap this closes.)
 */
function truthy(value: string | undefined): boolean {
  if (!value) return false;
  return value.toLowerCase() !== "false" && value !== "0";
}

function yearOf(literal: string | undefined): number | null {
  if (!literal) return null;
  const m = literal.match(/^([+-]?)(\d{1,4})-/);
  if (!m) return null;
  const y = Number(m[2]);
  if (!Number.isFinite(y) || y === 0) return null;
  return m[1] === "-" ? -y : y;
}

/** Parse one SPARQL row (projected with SAINT_FACTS_SELECT) into facts. */
export function parseSaintFacts(row: SparqlBinding): SaintFacts | null {
  const entityUri = bindingValue(row, "s");
  const qid = qidOf(entityUri);
  const label = bindingValue(row, "label");
  if (!entityUri || !qid || !label || /^Q\d+$/.test(label)) return null;
  const qids = (key: string) =>
    bindingList(row, key)
      .map((v) => qidOf(v))
      .filter((v): v is string => Boolean(v));
  return {
    qid,
    entityUri,
    label,
    description: bindingValue(row, "description") ?? null,
    feasts: bindingList(row, "feasts"),
    statuses: qids("statuses"),
    religions: qids("religions"),
    religionLabels: bindingList(row, "religionLabels"),
    positions: qids("positions"),
    occupations: qids("occupations"),
    awards: qids("awards"),
    bishopSee: truthy(bindingValue(row, "bishopSee")),
    founded: truthy(bindingValue(row, "founded")),
    birthYear: yearOf(bindingValue(row, "born")),
    deathYear: yearOf(bindingValue(row, "died")),
    enArticle: bindingValue(row, "art") ?? null,
    altArticles: bindingList(row, "altArts"),
    website: bindingValue(row, "site") ?? null,
    ceIds: bindingList(row, "ceIds")
      .map((id) => id.toLowerCase())
      .filter((id) => /^\d{5}[a-z]$/.test(id)),
    ceArticles: bindingList(row, "ceArts").filter((u) => u.startsWith(CE_WIKISOURCE_PREFIX)),
  };
}

/** Pick the preferred non-English article (it → es → fr → de → pl). */
export function preferredAltArticle(altArticles: string[]): { url: string; lang: string } | null {
  for (const lang of ALT_ARTICLE_LANGS) {
    const url = altArticles.find((u) => u.startsWith(`https://${lang}.wikipedia.org/`));
    if (url) return { url, lang };
  }
  return null;
}

/* ── Status resolution ─────────────────────────────────────────────────── */

const STATUS_RANK: CanonizationStatus[] = ["canonized", "beatified", "venerable", "servant_of_god"];

function hasAny(list: readonly string[], wanted: readonly string[]): boolean {
  return wanted.some((q) => list.includes(q));
}

/** True when P140 carries a Catholic body. */
export function hasCatholicReligion(
  facts: Pick<SaintFacts, "religions" | "religionLabels">,
): boolean {
  return (
    hasAny(facts.religions, CATHOLIC_RELIGION_QIDS) ||
    facts.religionLabels.some((l) => /catholic/i.test(l) && !/old catholic/i.test(l))
  );
}

/** True when P140 carries an Orthodox / Anglican / Coptic / Protestant body. */
export function hasNonCatholicReligion(
  facts: Pick<SaintFacts, "religions" | "religionLabels">,
): boolean {
  return (
    hasAny(facts.religions, NON_CATHOLIC_RELIGION_QIDS) ||
    facts.religionLabels.some((l) => NON_CATHOLIC_RELIGION_LABEL_RE.test(l))
  );
}

/** True when P411 carries a Catholic-specific status item (any rank). */
export function hasCatholicStatus(facts: Pick<SaintFacts, "statuses">): boolean {
  return STATUS_RANK.some((s) => hasAny(facts.statuses, CATHOLIC_STATUS_QIDS[s]));
}

export interface StatusResolution {
  status: CanonizationStatus;
  /** Which rule produced it (for logs / repair reasons). */
  basis: "catholic-status" | "generic-saint-catholic-religion" | "hand-checked";
}

/**
 * The stage of a cause where Wikidata contradicts the Church, checked by hand against the
 * Holy See and the Catholic Encyclopedia (migration 0082 stores the same). The import and
 * the repair sweep read the stage only through `resolveCanonizationStatus`, so a record
 * listed here is never re-titled from the stale one. `null`: no Catholic source records
 * the person at any stage, so the record proves none.
 */
export const STAGE_CORRECTIONS: ReadonlyMap<string, CanonizationStatus | null> = new Map([
  // Nikola Tavelić, canonized by Paul VI on 21 June 1970 (his homily of that day on
  // vatican.va); Wikidata still gives "Venerable".
  ["Q48252", "canonized"],
  // "Saint Arthur" of Glastonbury, whom Wikidata calls a Catholic saint. He was never
  // canonized: the Glastonbury martyrs of 1539 beatified in 1895 are Richard Whiting, John
  // Thorne and Roger James (Catholic Encyclopedia, "Ven. Richard Whiting"). Nominis gives
  // Arthur as John Thorne's name in religion, but the record does not say it is him, so no
  // stage is printed until the owner decides (migration 0082).
  ["Q4070328", null],
  // Franciszka Siedliska (Mary of Jesus the Good Shepherd), whom Wikidata gives both
  // "blessed" and "Catholic saint". Saint John Paul II beatified her in St Peter's
  // Square on 23 April 1989 (his homily of that day, and the Holy See's list of his
  // beatifications, both on vatican.va); she has not been canonized (migration 0190).
  ["Q1094869", "beatified"],
  // Louise-Thérèse de Montaignac, founder of the Oblates of the Sacred Heart of Jesus:
  // beatified by Saint John Paul II on 4 November 1990 (the Holy See's list of his
  // beatifications on vatican.va, and the Dicastery for the Causes of Saints,
  // causesanti.va); not canonized. She was live as "Saint" (migration 0126).
  ["Q456410", "beatified"],
  // Tiburcio Arnáiz Muñoz, S.J.: declared Venerable on 10 October 2016 and beatified at
  // Málaga on 20 October 2018, both under Pope Francis (causesanti.va). He was live as
  // "Venerable" (migration 0126).
  ["Q28740754", "beatified"],
  // Jean-Baptiste Fouque, priest of Marseille: declared Venerable on 21 December 2016 and
  // beatified at Marseille on 30 September 2018 under Pope Francis (causesanti.va). He was
  // live as "Venerable" (migration 0128).
  ["Q3164090", "beatified"],
  // María Emilia Riquelme y Zayas, founder of the Missionaries of the Most Holy Sacrament
  // and Immaculate Mary: beatified at Granada on 9 November 2019 under Pope Francis
  // (causesanti.va). She was live as "Venerable" (migration 0133).
  ["Q55837909", "beatified"],
  // Franciszek Rogaczewski, priest of Gdańsk, one of the 108 Polish martyrs of the Second
  // World War beatified by Saint John Paul II in Warsaw on 13 June 1999 (causesanti.va, "108
  // martiri polacchi della II guerra mondiale"); not canonized. He was live as "Saint"
  // (migration 0138).
  ["Q445645", "beatified"],
  // Peter (Peerke) Donders, Redemptorist missionary in Suriname: beatified by Saint John
  // Paul II in St Peter's Square on 23 May 1982 (the Apostolic Letter Ex quo Christus on
  // vatican.va); not canonized (migration 0140; he was live as "Saint").
  ["Q2528626", "beatified"],
  // Nikolaus Gross, layman and martyr: beatified by Saint John Paul II on 7 October 2001
  // (causesanti.va); not canonized (migration 0140; he was live as "Saint").
  ["Q68294", "beatified"],
  // Teresio Olivelli, layman and martyr: beatified at Vigevano on 3 February 2018 under
  // Pope Francis (causesanti.va; migration 0140; he was live as "Venerable").
  ["Q3984333", "beatified"],
  // Beatrice II d'Este, Benedictine nun of Ferrara (d. 1262): honoured as Blessed. Her
  // monastery at Ferrara records her proclamation as Blessed by the bishop of Ferrara in
  // 1270 and Pope Clement XIV's confirmation of her cult on 23 July 1774; the Holy See has
  // no online record of it. Not canonized. She was live as "Saint" (migration 0142).
  ["Q3822690", "beatified"],
  // Michał Kozal, auxiliary bishop of Włocławek, martyr of Dachau: beatified by Saint John
  // Paul II in 1987 (the Holy See's list of his beatifications on vatican.va); not
  // canonized. He was live as "Saint" (migration 0144).
  ["Q936256", "beatified"],
  // Maria Domenica Mantovani, co-founder of the Little Sisters of the Holy Family:
  // beatified by Saint John Paul II on 27 April 2003 and canonized by Pope Francis on
  // 15 May 2022 (press.vatican.va bulletin of that day; causesanti.va). She was live as
  // "Blessed" (migration 0146).
  ["Q3847250", "canonized"],
  // Maria Helena Stollenwerk, co-founder of the Missionary Sisters Servants of the Holy
  // Spirit: beatified by Saint John Paul II on 7 May 1995 (causesanti.va); not canonized.
  // She was live as "Saint" (migration 0146).
  ["Q71103", "beatified"],
]);

/**
 * The Catholic canonization status proven by the structured record, or null.
 * Multi-valued P411 (e.g. "blessed" kept alongside "Catholic saint" after a
 * canonization) resolves to the HIGHEST rank, never an arbitrary sample.
 */
export function resolveCanonizationStatus(facts: SaintFacts): StatusResolution | null {
  if (STAGE_CORRECTIONS.has(facts.qid)) {
    const corrected = STAGE_CORRECTIONS.get(facts.qid) ?? null;
    return corrected ? { status: corrected, basis: "hand-checked" } : null;
  }
  const nonCatholic = hasNonCatholicReligion(facts) && !hasCatholicReligion(facts);
  for (const status of STATUS_RANK) {
    if (!hasAny(facts.statuses, CATHOLIC_STATUS_QIDS[status])) continue;
    // "Venerable" (Q51619) is also used by Orthodox and Protestant bodies —
    // it only proves the Catholic stage when the record isn't Orthodox-only.
    if (status === "venerable" && nonCatholic) continue;
    return { status, basis: "catholic-status" };
  }
  if (facts.statuses.includes(GENERIC_SAINT_QID) && hasCatholicReligion(facts)) {
    return { status: "canonized", basis: "generic-saint-catholic-religion" };
  }
  return null;
}

/**
 * True when the structured record PROVES the veneration is not Catholic: an
 * explicitly Orthodox / Anglican / Coptic / folk status, or a generic status
 * with an Orthodox / Anglican / Coptic religion — and no Catholic status or
 * religion anywhere on the entity. This is the only condition under which the
 * repair sweep unpublishes; everything weaker is left alone (skip-on-doubt).
 */
export function isProvenNonCatholic(facts: SaintFacts): boolean {
  if (hasCatholicStatus(facts) || hasCatholicReligion(facts)) return false;
  if (hasAny(facts.statuses, NON_CATHOLIC_STATUS_QIDS)) return true;
  return hasNonCatholicReligion(facts);
}

/* ── Saint type ────────────────────────────────────────────────────────── */

export interface SaintTypeContext {
  /** Wikipedia abstract (English); only its first sentence is consulted. */
  abstract?: string;
  /** Infobox `titles` value ("Virgin and Martyr", "Bishop and Confessor"). */
  infoboxTitles?: string;
}

function firstSentence(text: string | undefined): string {
  if (!text) return "";
  const t = text.replace(/\s+/g, " ").trim();
  const m = t.match(/^(.+?[.!?])(?:\s|$)/);
  return (m ? m[1] : t).toLowerCase();
}

/**
 * Derive the schema `saintType` from the structured record (most specific
 * first). Prose is consulted ONLY for "martyr" in the first sentence and the
 * exact phrase "Doctor of the Church"; apostle / pope / virgin never come from
 * prose. Falls back to the always-valid "other".
 */
export function deriveSaintType(facts: SaintFacts, ctx: SaintTypeContext = {}): SaintType {
  const titles = (ctx.infoboxTitles ?? "").toLowerCase();
  const lead = firstSentence(ctx.abstract);
  const roles = [...facts.positions, ...facts.occupations];

  if (
    hasAny(facts.occupations, MARTYR_OCCUPATION_QIDS) ||
    hasAny(facts.statuses, MARTYR_STATUS_QIDS) ||
    /\bmartyr/.test(titles) ||
    /\bmartyr/.test(lead)
  ) {
    return "martyr";
  }
  if (facts.awards.includes(DOCTOR_AWARD_QID) || /doctor of the church/.test(lead)) {
    return "doctor_of_the_church";
  }
  // "Apostle" is also an honorific position ("Apostle of the Indies" on
  // Francis Xavier) and Wikidata's word for the Seventy, so only the Apostles'
  // and Evangelists' own items count.
  if (APOSTLE_PERSON_QIDS.has(facts.qid)) return "apostle";
  if (EVANGELIST_PERSON_QIDS.has(facts.qid)) return "evangelist";
  if (facts.positions.includes(POPE_QID)) return "pope";
  // The infobox names a see Wikidata often lacks: Dubricius is only a "priest" there.
  if (hasAny(roles, BISHOP_QIDS) || facts.bishopSee || /\b(?:arch)?bishop\b/.test(titles)) {
    return "bishop";
  }
  if (facts.founded || facts.occupations.includes(FOUNDER_QID)) return "founder";
  if (facts.occupations.includes(MISSIONARY_QID)) return "missionary";
  if (facts.statuses.includes(CONSECRATED_VIRGIN_QID) || /\bvirgin\b/.test(titles)) {
    return "virgin";
  }
  if (hasAny(facts.occupations, RELIGIOUS_QIDS)) return "religious";
  if (facts.statuses.includes(CONFESSOR_STATUS_QID) || /\bconfessor\b/.test(titles)) {
    return "confessor";
  }
  // Low-risk prose fallbacks for the descriptive kinds only.
  if (/\b(founder|foundress|co-founder)\b|\bfounded the\b/.test(lead)) return "founder";
  if (/\bmissionar/.test(lead)) return "missionary";
  if (/\b(priest|monk|nun|friar|abbot|abbess|hermit|religious order)\b/.test(lead)) {
    return "religious";
  }
  return "other";
}

/* ── Display title ─────────────────────────────────────────────────────── */

const HONORIFIC_PREFIX_RE =
  /^(saint|st\.?|blessed|bl\.?|venerable|ven\.?|servant of god|pope|antipope|blessed virgin)\b/i;

/**
 * "Saint" in another language, which a Wikidata English label sometimes keeps ("Sankt
 * Villehad af Danmark"): it is dropped and the honorific the status earns written in its
 * place, instead of a second one beside it ("Saint Sankt Villehad af Danmark").
 */
const FOREIGN_SAINT_PREFIX_RE = /^(?:sankt|sainte|san|santa|santo|são|sint)\s+(?=\p{Lu})/iu;

/**
 * The Coptic style of a patriarch of Alexandria ("Pope Dionysius of Alexandria"). On this
 * site "Pope" is the Bishop of Rome, and the Roman Martyrology calls these men bishops of
 * Alexandria, so the word is dropped.
 */
const ALEXANDRIAN_POPE_RE = /^pope\s+(?=.+\bof\s+alexandria$)/i;

/**
 * A label that names a group of saints rather than one person: "Uganda
 * Martyrs", "103 Korean martyrs", "Seven Holy Founders of the Servite Order",
 * "Two Ewalds". A person's name with "and Companions" keeps the singular
 * honorific ("Saint Paul Miki and Companions"), so it is not a group label.
 */
const GROUP_COUNT_RE =
  /^(?:the\s+)?(?:\d{1,3}|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred)(?:-[a-z]+)?\b/i;

export function isSaintGroupLabel(label: string): boolean {
  const name = label.trim();
  if (/\bcompanions\b/i.test(name)) return false;
  return GROUP_COUNT_RE.test(name) || /\bmartyrs\b/i.test(name);
}

const TITLE_SMALL_WORDS = new Set([
  "of",
  "the",
  "and",
  "in",
  "at",
  "on",
  "for",
  "from",
  "de",
  "la",
  "del",
  "di",
  "da",
]);

/**
 * "Saint" is one person's honorific, so a canonized group is titled by its
 * own name ("Uganda Martyrs", "Martyrs of Otranto"); "Blessed" and
 * "Venerable" read as plurals and stay. The name is a proper noun, so each
 * word but the small ones is capitalized ("103 Korean martyrs" → "103 Korean
 * Martyrs"), and a leading "The" is dropped as it is for every other title.
 */
function groupDisplayTitle(label: string, status: CanonizationStatus): string {
  const name = label
    .replace(/^the\s+/i, "")
    .split(/\s+/)
    .map((w, i) =>
      i > 0 && TITLE_SMALL_WORDS.has(w.toLowerCase()) ? w : w.charAt(0).toUpperCase() + w.slice(1),
    )
    .join(" ");
  switch (status) {
    case "canonized":
      return name;
    case "beatified":
      return `Blessed ${name}`;
    case "venerable":
      return `Venerable ${name}`;
    case "servant_of_god":
      return `Servants of God ${name}`;
  }
}

/**
 * The display title for a structured saint: the bare Wikidata label prefixed
 * with the honorific its canonization status earns ("Saint Rose of Lima",
 * "Blessed Anne of Saint Bartholomew"), unless the label already carries one.
 * The bare label stays in `canonicalName` for dedup (normalizeName strips the
 * prefix anyway).
 */
export function saintDisplayTitle(label: string, status: CanonizationStatus): string {
  const name = label.trim().replace(FOREIGN_SAINT_PREFIX_RE, "").replace(ALEXANDRIAN_POPE_RE, "");
  if (HONORIFIC_PREFIX_RE.test(name)) return name;
  if (isSaintGroupLabel(name)) return groupDisplayTitle(name, status);
  switch (status) {
    case "canonized":
      return `Saint ${name}`;
    case "beatified":
      return `Blessed ${name}`;
    case "venerable":
      return `Venerable ${name}`;
    case "servant_of_god":
      return `Servant of God ${name}`;
  }
}
