/**
 * The public list of sources (/sources and GET /api/v1/sources): every source in the
 * catalogue, plus every website cited anywhere in the published content (curated
 * knowledge, the history timeline, and the published records themselves), each listed
 * once, alphabetically, 50 to a page.
 *
 * Parish records are left out of the database scan: a parish's own website is shown on
 * that parish's sources page, and all parish locations come from OpenStreetMap, which is
 * in the catalogue.
 */
import { prisma } from "@/lib/db/client";
import { withCacheTags } from "@/lib/cache/cached-data";
import { ALL_CURATED_ENTRIES } from "@/lib/checklist/knowledge";
import { CHURCH_HISTORY_EVENTS } from "@/lib/content-shared/church-history-events";
import {
  CATALOGUE,
  letterOf,
  resolveSource,
  sortForm,
  type Source,
} from "@/lib/content-shared/sources/catalogue";

export const SOURCES_PER_PAGE = 50;
export const SOURCE_LETTERS = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ", "#"] as const;

function codeCitedUrls(): string[] {
  const urls: string[] = [];
  for (const entry of ALL_CURATED_ENTRIES) urls.push(...(entry.citations ?? []));
  for (const event of CHURCH_HISTORY_EVENTS) urls.push(event.citation);
  return urls;
}

/** Distinct cited hosts of published records (one URL per host is enough to name it). */
async function readPublishedCitationHosts(): Promise<string[]> {
  const rows = await prisma.$queryRaw<Array<{ url: string }>>`
    SELECT DISTINCT ON (host) url FROM (
      SELECT c AS url, lower(substring(c from '^https?://(?:www\\.)?([^/:?#]+)')) AS host
      FROM "PublishedContent" p, jsonb_array_elements_text(
        CASE WHEN jsonb_typeof(p.payload->'citations') = 'array' THEN p.payload->'citations' ELSE '[]'::jsonb END
      ) AS c
      WHERE p."isPublished" = true AND p."contentType" <> 'PARISH'
    ) cited
    WHERE host IS NOT NULL`;
  return rows.map((r) => r.url);
}

export function buildSourceList(urls: readonly string[]): Source[] {
  const byKey = new Map<string, Source>();
  for (const source of CATALOGUE) byKey.set(source.key, source);
  for (const url of urls) {
    const source = resolveSource(url);
    if (source && !byKey.has(source.key)) byKey.set(source.key, source);
  }
  return [...byKey.values()].sort(
    (a, b) =>
      sortForm(a.title).localeCompare(sortForm(b.title), "en") || a.key.localeCompare(b.key),
  );
}

export async function listAllSources(): Promise<Source[]> {
  const read = await withCacheTags({
    keyParts: ["source-hosts", "v1"],
    tags: ["sources"],
    revalidateSeconds: 6 * 60 * 60,
    fn: readPublishedCitationHosts,
  });
  const dbUrls = await read().catch(() => [] as string[]);
  return buildSourceList([...codeCitedUrls(), ...dbUrls]);
}

export interface SourcePage {
  letter: string | null;
  page: number;
  pages: number;
  total: number;
  letters: Array<{ letter: string; count: number }>;
  items: Source[];
}

export function pageOfSources(
  all: readonly Source[],
  letter: string | null,
  page: number,
): SourcePage {
  const counts = new Map<string, number>();
  for (const s of all) counts.set(letterOf(s.title), (counts.get(letterOf(s.title)) ?? 0) + 1);
  const filtered = letter ? all.filter((s) => letterOf(s.title) === letter) : all;
  const pages = Math.max(1, Math.ceil(filtered.length / SOURCES_PER_PAGE));
  const current = Math.min(Math.max(1, page), pages);
  return {
    letter,
    page: current,
    pages,
    total: filtered.length,
    letters: SOURCE_LETTERS.map((l) => ({ letter: l, count: counts.get(l) ?? 0 })),
    items: filtered.slice((current - 1) * SOURCES_PER_PAGE, current * SOURCES_PER_PAGE),
  };
}

/** "?letter=r&page=2" values, read safely. */
export function parseSourceQuery(
  letter: unknown,
  page: unknown,
): { letter: string | null; page: number } {
  const l = typeof letter === "string" ? letter.trim().toUpperCase() : "";
  const p = typeof page === "string" ? Number.parseInt(page, 10) : NaN;
  return {
    letter: (SOURCE_LETTERS as readonly string[]).includes(l) ? l : null,
    page: Number.isFinite(p) && p > 0 && p < 10_000 ? p : 1,
  };
}
