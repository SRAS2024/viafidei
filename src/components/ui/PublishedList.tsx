/**
 * Generic list renderer for published checklist items of one content type.
 *
 * Every card leads with the item's title, then a brief label and short facts, then
 * a description preview (see ContentCard).
 *
 * Accepts either shape the data layer returns:
 *   - `PublishedItem`     — the full row, payload included (small types, and
 *                           cards whose body is payload prose such as a
 *                           guide's summary or a rite's history);
 *   - `PublishedListItem` — the payload-free projection `listPublishedPage`
 *                           returns for the types that grow without bound.
 *
 * The caller decides which; this component never assumes a payload is there.
 */

import { cardLineText, type CardLine } from "@/lib/content-shared/card-line";
import { wholeWordExcerpt } from "@/lib/content-shared/excerpt";
import { formatEnumValue } from "@/lib/content-shared/field-presenters";
import type { PublishedItem, PublishedListItem } from "@/lib/data/published";
import { DEFAULT_LOCALE } from "@/lib/i18n/locales";
import { requestLocale } from "@/lib/i18n/request-locale";
import { createTranslator } from "@/lib/i18n/translator";
import { displayItem } from "@/lib/translation/display";
import { englishWhereUntranslated, markEnglish } from "@/lib/translation/shown-language";

import { ContentCard } from "./ContentCard";
import { PaginatedGrid, type GridColumns } from "./PaginatedGrid";

export type PublishedListEntry = PublishedItem | PublishedListItem;

/** The projection carries no payload; the full row does. */
function payloadOf(item: PublishedListEntry): Record<string, unknown> | null {
  return "payload" in item ? item.payload : null;
}

/**
 * The payload of a list entry, or `{}` for a projected row. Lets an
 * `eyebrowFor` callback keep using the payload helpers (`guideEyebrow`,
 * `apparitionEyebrow`) without having to narrow the union itself.
 */
export function entryPayload(item: PublishedListEntry): Record<string, unknown> {
  return payloadOf(item) ?? {};
}

export interface PublishedListProps {
  items: readonly PublishedListEntry[];
  baseHref: string;
  /** What an empty list says, in the reader's language. */
  emptyMessage?: string;
  /**
   * Payload field (or, for a projected row, the indexed `subtype`) shown as the
   * brief label under the card's title. The raw value is ALWAYS run through
   * `formatEnumValue`, so a stored enum such as `lent_preparation` or
   * `contemplative_prayer` can never reach a reader as-is.
   */
  eyebrowField?: string;
  summaryField?: string;
  /**
   * Show `summaryField` from a full row as the card body (default). Off for a
   * card whose lines say everything it should — a saint's name, patronage and
   * feast day, never a clipped biography beneath them.
   */
  showSummary?: boolean;
  /** Optional comparator to order items (payload rows only; SQL orders the rest). */
  sortItems?: (a: PublishedItem, b: PublishedItem) => number;
  /** Optional computed label; overrides `eyebrowField` when provided. */
  eyebrowFor?: (item: PublishedListEntry) => string | undefined;
  /**
   * Show the stored one-line subtitle as the card body for projected rows.
   * Off by default: for the big catalogues the subtitle is a type label
   * ("A saint of the Catholic Church"), which is noise on 30 cards at once.
   */
  showSubtitle?: boolean;
  /**
   * Short facts shown directly beneath the title, one per line and in the order
   * given — a saint's patronage, then feast day. The caller supplies the text,
   * so this works for projected rows that carry no payload.
   */
  detailLinesFor?: (item: PublishedListEntry) => ReadonlyArray<CardLine> | undefined;
  /** A thematic sentence for under the title, in English as stored (a novena's intention). */
  themeFor?: (item: PublishedListEntry) => string | undefined;
  /** The language of the lines under the title when it differs from the page's. */
  metaLang?: string;
  /** The collection's grid: 3 (default) for long entries, 4 for short ones. */
  columns?: GridColumns;
  /** The card's quiet action on its bottom line ("Open"). */
  action?: string;
  /** The card's heading level: "h3" when the list sits under a section's h2. */
  titleAs?: "h2" | "h3";
}

export function PublishedList({
  items,
  baseHref,
  emptyMessage,
  eyebrowField,
  summaryField = "summary",
  showSummary = true,
  sortItems,
  eyebrowFor,
  showSubtitle = false,
  detailLinesFor,
  themeFor,
  metaLang,
  columns = 3,
  action,
  titleAs,
}: PublishedListProps) {
  const locale = requestLocale();
  if (items.length === 0) {
    return (
      <div className="vf-card col-span-full rounded-sm px-6 py-8 text-center font-serif text-ink-soft">
        {emptyMessage ?? createTranslator(locale ?? DEFAULT_LOCALE)("list.empty")}
      </div>
    );
  }

  // Sorting is only meaningful for full rows; a projected page is already
  // ordered by the database and re-sorting it would only shuffle one page.
  const ordered =
    sortItems && items.every((i) => "payload" in i)
      ? [...(items as PublishedItem[])].sort(sortItems)
      : [...items];

  // A card's title and description shown as published are English: on a page in another
  // language they are marked so (src/lib/translation/shown-language.ts). A parish is
  // named in its own country's language.
  const cards = ordered.map((item) => {
    // Labels and ordering read the stored (English) fields; the card shows the
    // reader's language when the item carries a translation overlay.
    const shown = displayItem(item);
    const payload = payloadOf(item);
    const shownPayload = payloadOf(shown);
    const rawEyebrow = eyebrowField
      ? payload
        ? payload[eyebrowField]
        : (item as PublishedListItem).subtype
      : undefined;
    const eyebrow = eyebrowFor
      ? eyebrowFor(item)
      : typeof rawEyebrow === "string" && rawEyebrow.trim()
        ? formatEnumValue(eyebrowField ?? "", rawEyebrow)
        : undefined;
    // A summary the import cut from a longer field ends on a whole word ("…").
    const summary = !showSummary
      ? ""
      : shownPayload
        ? wholeWordExcerpt(
            typeof shownPayload[summaryField] === "string"
              ? (shownPayload[summaryField] as string)
              : "",
            shownPayload,
          )
        : showSubtitle
          ? shown.subtitle
          : "";
    const marks = item.contentType === "PARISH" ? undefined : locale;
    const storedSummary = payload
      ? payload[summaryField]
      : showSubtitle
        ? (item as PublishedListItem).subtitle
        : "";
    const shownSummary = shownPayload ? shownPayload[summaryField] : shown.subtitle;
    const details = (detailLinesFor?.(item) ?? []).filter((line) => cardLineText(line).trim());
    // The title leads; a brief category label and the facts follow it.
    return (
      <ContentCard
        key={item.id}
        href={`${baseHref}/${item.slug}`}
        title={shown.title}
        lang={englishWhereUntranslated(marks, shown.title, item.title)}
        titleAs={titleAs}
        meta={[eyebrow, ...details]}
        metaLang={metaLang}
        theme={themeFor?.(item)}
        themeLang={markEnglish(marks)}
        summary={summary}
        summaryLang={englishWhereUntranslated(marks, shownSummary, storedSummary)}
        action={action}
      />
    );
  });
  return <PaginatedGrid items={cards} columns={columns} />;
}
