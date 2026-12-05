/**
 * The history timeline (docs/api-v1.md §4.3): the 1,427-event spine merged with the
 * published Church documents, filtered, searched and ordered as the /history page
 * does (same themes, eras, search tiers and year jump).
 */
import {
  eventAtYear,
  FILTER_KEYS,
  historyThemeLabel,
  matchesHistoryFilter,
  type HistoryFilterKey,
} from "@/app/history/historyView";
import { historyHref } from "@/app/history/historyUrl";
import type { HistoryEvent } from "@/lib/content-shared/church-history/timeline";
import { searchTier, type SearchFields } from "@/lib/content-shared/list-search";
import { loadHistoryTimeline } from "@/lib/data/history-timeline";
import type { Locale } from "@/lib/i18n/locales";
import { createTranslator } from "@/lib/i18n/translator";

import { absoluteUrl } from "./types";

function searchFieldsOf(event: HistoryEvent): SearchFields {
  return {
    title: event.title,
    secondary: [event.location, event.kindLabel, event.dateLabel],
    prose: [event.context, event.significance, event.excerpt],
  };
}

export interface HistoryRequest {
  theme?: string | null;
  era?: string | null;
  q?: string;
  order?: "oldest" | "newest";
  year?: number | null;
  page: number;
  pageSize: number;
}

/** A link the timeline gives an event, as the app needs it. */
function presentLink(link: HistoryEvent["links"][number]) {
  return {
    label: link.label,
    url: link.external ? link.href : absoluteUrl(link.href),
    external: link.external === true,
    ...(link.asDoctor ? { asDoctor: true } : {}),
  };
}

export function presentHistoryEvent(event: HistoryEvent, eraLabel: string | null) {
  return {
    slug: event.slug,
    type: "history-event" as const,
    title: event.title,
    year: event.year,
    dateLabel: event.dateLabel,
    precision: event.precision,
    era: event.era,
    eraLabel,
    kind: event.kind,
    kindLabel: event.kindLabel,
    tags: event.tags,
    location: event.location ?? null,
    context: event.context ?? null,
    significance: event.significance ?? null,
    excerpt: event.excerpt ?? null,
    document: event.href ? { url: absoluteUrl(event.href) } : null,
    fullTextUrl: event.canonicalUrl ?? null,
    links: event.links.map(presentLink),
    url: absoluteUrl(historyHref({ event: event.slug }, `history-event-${event.slug}`)),
    // History is not machine-translated: English, always.
    lang: "en",
  };
}

function themeOf(raw: string | null | undefined): HistoryFilterKey {
  return FILTER_KEYS.includes(raw as HistoryFilterKey) ? (raw as HistoryFilterKey) : "all";
}

export async function listHistory(req: HistoryRequest) {
  const timeline = await loadHistoryTimeline();
  const theme = themeOf(req.theme);
  const q = req.q ?? "";
  const searched = q
    ? timeline.events.filter((e) => searchTier(searchFieldsOf(e), q) !== null)
    : timeline.events;
  const inTheme =
    theme === "all" ? searched : searched.filter((e) => matchesHistoryFilter(e, theme));
  const era = timeline.eras.find((e) => e.key === req.era) ?? null;
  const inEra = era ? inTheme.filter((e) => e.era === era.key) : inTheme;
  const ordered = req.order === "newest" ? [...inEra].reverse() : inEra;

  let page = req.page;
  if (req.year != null) {
    const target = eventAtYear(ordered, req.year, req.order ?? "oldest");
    const at = target ? ordered.indexOf(target) : -1;
    if (at >= 0) page = Math.floor(at / req.pageSize) + 1;
  }
  const eraCounts: Record<string, number> = {};
  for (const e of inTheme) eraCounts[e.era] = (eraCounts[e.era] ?? 0) + 1;
  const themeCounts: Record<string, number> = {};
  const searchedInEra = era ? searched.filter((e) => e.era === era.key) : searched;
  for (const key of FILTER_KEYS) {
    themeCounts[key] =
      key === "all"
        ? searchedInEra.length
        : searchedInEra.filter((e) => matchesHistoryFilter(e, key)).length;
  }
  const eraLabels = new Map(timeline.eras.map((e) => [e.key, e.label]));
  const shown = ordered.slice((page - 1) * req.pageSize, page * req.pageSize);
  return {
    theme: theme === "all" ? null : theme,
    era: era?.key ?? null,
    items: shown.map((e) => presentHistoryEvent(e, eraLabels.get(e.era) ?? null)),
    page: {
      number: page,
      size: req.pageSize,
      total: ordered.length,
      count: Math.max(1, Math.ceil(ordered.length / req.pageSize)),
    },
    eraCounts,
    themeCounts,
    eras: timeline.eras.map((e) => ({
      key: e.key,
      label: e.label,
      from: e.from,
      to: e.to,
      count: e.count,
    })),
  };
}

/** The theme chips, each named in the reader's language (English without one). */
export async function historyFilters(locale?: Locale) {
  const timeline = await loadHistoryTimeline();
  const t = locale ? createTranslator(locale) : undefined;
  return FILTER_KEYS.filter((k) => k !== "all")
    .map((key) => ({
      key,
      label: historyThemeLabel(key, t),
      count: timeline.events.filter((e) => matchesHistoryFilter(e, key)).length,
    }))
    .filter((f) => f.count > 0);
}

export async function historyCount(): Promise<number> {
  return (await loadHistoryTimeline()).events.length;
}
