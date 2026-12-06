/**
 * Which sources one item used, read from its stored record: its citations, the
 * provenance the ingest wrote (text quoted from, or reworded from, a Wikipedia article;
 * a public-domain text), and the full-text links a page shows. Pure: no I/O.
 *
 * This is what an item's own sources page (/sources/for/<id>) shows, and what the notices
 * at the foot of the item's own page are drawn from (item-notices.ts): a Wikipedia text
 * keeps its article, the licence and that it was changed; a source that asks for a credit
 * gets it where its words are shown.
 */
import { publicDomainTextSource } from "@/lib/content-shared/public-domain-attribution";
import { wikipediaTextSource } from "@/lib/content-shared/wikipedia-attribution";
import { matchForm, resolveSource, sourceByKey, sortForm, type Source } from "./catalogue";

export type SourceUseRole = "quoted" | "adapted" | "facts" | "location";

export interface WikipediaArticleRef {
  title: string;
  url: string;
  historyUrl: string;
}

export interface ItemSourceUse {
  source: Source;
  role: SourceUseRole;
  /** The pages of the source that were read (deep links), most specific first. */
  pages: string[];
  /** For a Wikipedia text: the article, so its authors and licence are credited. */
  article?: WikipediaArticleRef;
}

/** Prayers whose English wording is the 2010 Roman Missal's (ICEL's notice goes with them). */
export const ROMAN_MISSAL_TEXTS: ReadonlySet<string> = new Set([
  "nicene-creed",
  "apostles-creed",
  "confiteor",
]);

/** Prose fields the ingest records provenance for. */
const PROSE_FIELDS = [
  "biography",
  "background",
  "summary",
  "origin",
  "theologicalSignificance",
  "practiceInstructions",
  "instructions",
] as const;

const ROLE_ORDER: Record<SourceUseRole, number> = { quoted: 0, adapted: 1, location: 2, facts: 3 };

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
}

function articleRef(url: string): WikipediaArticleRef | null {
  try {
    const u = new URL(url);
    if (!/(^|\.)wikipedia\.org$/.test(u.hostname)) return null;
    const m = /^\/wiki\/(.+)$/.exec(u.pathname);
    if (!m) return null;
    const raw = m[1]!;
    const title = decodeURIComponent(raw).replace(/_/g, " ");
    return {
      title,
      url: `${u.origin}/wiki/${raw}`,
      historyUrl: `${u.origin}/w/index.php?title=${raw}&action=history`,
    };
  } catch {
    return null;
  }
}

/** True when the URL is only a site's home page (it says nothing about what was read). */
function isBareRoot(url: string, source: Source): boolean {
  const form = matchForm(url);
  if (!form) return true;
  const root = matchForm(source.url);
  return !form.includes("/") || form === root;
}

export function sourcesForItem(
  contentType: string,
  slug: string,
  payload: Record<string, unknown>,
): ItemSourceUse[] {
  const uses = new Map<string, ItemSourceUse>();
  const add = (
    source: Source,
    role: SourceUseRole,
    page?: string,
    article?: WikipediaArticleRef,
  ) => {
    const id = `${source.key}:${role}:${article?.url ?? ""}`;
    let use = uses.get(id);
    if (!use) {
      use = { source, role, pages: [], ...(article ? { article } : {}) };
      uses.set(id, use);
    }
    if (page && !use.pages.includes(page) && !isBareRoot(page, source)) use.pages.push(page);
  };

  // Text taken from a Wikipedia article, word for word (still credited in the article too).
  const quotedWiki = wikipediaTextSource(contentType, payload);
  const wikipedia = sourceByKey("wikipedia")!;
  const articlesUsedForText = new Set<string>();
  if (quotedWiki) {
    const ref = articleRef(quotedWiki.url);
    if (ref) {
      add(wikipedia, "quoted", ref.url, ref);
      articlesUsedForText.add(ref.url);
    }
  }

  // Text reworded from a Wikipedia article (migration 0086): an adaptation, credited here.
  const provenance =
    payload.provenance &&
    typeof payload.provenance === "object" &&
    !Array.isArray(payload.provenance)
      ? (payload.provenance as Record<string, unknown>)
      : null;
  if (provenance && typeof provenance.article === "string") {
    const reworded = PROSE_FIELDS.some((f) => provenance[f] === "rewritten");
    const ref = articleRef(provenance.article);
    if (reworded && ref && !articlesUsedForText.has(ref.url)) {
      add(wikipedia, "adapted", ref.url, ref);
      articlesUsedForText.add(ref.url);
    }
  }

  // A public-domain text (the Catholic Encyclopedia, the 1916 Roman Martyrology).
  const pd = publicDomainTextSource(payload);
  if (pd) {
    const source = resolveSource(pd.url);
    if (source) add(source, "quoted", pd.url);
  }

  if (contentType === "PRAYER" && ROMAN_MISSAL_TEXTS.has(slug)) {
    add(sourceByKey("roman-missal-icel-2010")!, "quoted");
  }

  const composedFromWikidata =
    provenance !== null && PROSE_FIELDS.some((f) => provenance[f] === "structured-facts");
  const cited = [
    ...strings(payload.citations),
    ...(typeof payload.canonicalUrl === "string" ? [payload.canonicalUrl] : []),
    ...(typeof payload.officialDocumentUrl === "string" ? [payload.officialDocumentUrl] : []),
  ];
  for (const url of cited) {
    const source = resolveSource(url);
    if (!source) continue;
    // A Wikidata entity is the record's identity (the import matches on it); it is a
    // source only of a text composed from its facts.
    if (source.key === "wikidata" && !composedFromWikidata) continue;
    if (source.key === "wikipedia") {
      const ref = articleRef(url);
      if (ref && articlesUsedForText.has(ref.url)) continue;
      add(source, "facts", url, ref ?? undefined);
      continue;
    }
    add(source, source.key === "openstreetmap" ? "location" : "facts", url);
  }

  return [...uses.values()].sort(
    (a, b) =>
      ROLE_ORDER[a.role] - ROLE_ORDER[b.role] ||
      sortForm(a.source.title).localeCompare(sortForm(b.source.title)),
  );
}

/** True when the item's page still owes a licence credit that only a link can carry. */
export function itemOwesCredit(uses: readonly ItemSourceUse[]): boolean {
  return uses.some(
    (u) => (u.role === "quoted" || u.role === "adapted") && u.source.licence === "cc-by-sa-4",
  );
}
