"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";

// Import the leaf components directly, NOT through "@/components/ui".
// The barrel also re-exports PublishedDetail / PublishedList /
// RelatedContentLinks, which import values from "@/lib/data/published";
// that module uses Prisma.sql for search, so a client component pulling
// the barrel drags the Prisma client into the browser bundle and every
// page dies at hydration with "sqltag is unable to run in this browser
// environment". Caught by the e2e smoke suite.
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ContentCard } from "@/components/ui/ContentCard";
import { FilterChips } from "@/components/ui/FilterChips";
import { ListControls } from "@/components/ui/ListSearch";
import { PaginatedGrid } from "@/components/ui/PaginatedGrid";
import { isLoggedOut, LoggedOut } from "@/components/profile/logged-out";
import { noteSaved } from "@/components/profile/saved-here";
import { fill } from "@/lib/i18n/fill";
import { pluralCategory } from "@/lib/i18n/plural";
import { colon } from "@/lib/i18n/typography";
import { useDeleted } from "../useLastRead";

export type FavoriteItem = {
  id: string;
  /** Any saveable content type (every detail page has Save). */
  contentType: string;
  /** The /api/saved/<kind> route that removes it. */
  kind: string;
  /** The filter chip it is counted under; the content type when not given. */
  group?: string;
  slug: string;
  title: string;
  /** The language of the title when it differs from the page's. */
  lang?: string;
  href: string;
  typeLabel: string;
  savedAt: string;
};

type Filter = string;

export type FavoriteFilter = { key: Filter; label: string };

const FILTERS: FavoriteFilter[] = [
  { key: "ALL", label: "All" },
  { key: "PRAYER", label: "Prayers" },
  { key: "SAINT", label: "Saints" },
  { key: "APPARITION", label: "Our Lady" },
  { key: "DEVOTION", label: "Devotions" },
  { key: "NOVENA", label: "Novenas" },
  { key: "PARISH", label: "Parishes" },
];

const DEFAULT_LABELS = {
  /** The chips' group, and the folded filter's button while nothing is chosen. */
  filter: "Filter favorites by type",
  trigger: "Filter",
  remove: "Remove",
  cancel: "Cancel",
  removeTitle: "Remove saved item",
  removeBody: "Remove “{name}” from your saved items?",
  removeFailed: "Could not remove that favorite. Please try again.",
  signedOut:
    "You have been logged out, so nothing was changed. Log in again in a new tab, then come back and try again.",
  logInNewTab: "Log in (opens in a new tab)",
  /** "{count} favorites", in each plural form the reader's language has. */
  counts: { one: "{count} favorite", other: "{count} favorites" } as Record<string, string>,
  locale: "en",
  /** Every type with a Favorite control is named, parishes and novenas included: left out,
      they would read as things that cannot be favorited. */
  empty:
    "You have not favorited anything yet. Press “Favorite” on any prayer, saint, devotion, apparition, novena or parish to keep it here.",
  emptyFilter: "No favorites of this type.",
};

/** The address of the favorites with this filter: `?type=SAINT`, or none for "All". */
export function favoritesFilterHref(path: string, search: string, filter: Filter): string {
  const params = new URLSearchParams(search);
  if (filter === "ALL") params.delete("type");
  else params.set("type", filter);
  const qs = params.toString();
  return qs ? `${path}?${qs}` : path;
}

export function FavoritesBrowser({
  items: read,
  labels = DEFAULT_LABELS,
  filters = FILTERS,
  initialFilter = "ALL",
}: {
  items: FavoriteItem[];
  labels?: typeof DEFAULT_LABELS;
  /** "ALL" first, then one chip per group, in the reader's language. */
  filters?: FavoriteFilter[];
  /**
   * The filter the server read in the address (`?type=`), for a render with no address
   * to read (tests). In the browser the address itself decides (useSearchParams).
   */
  initialFilter?: Filter;
}) {
  // What is removed here leaves the list the page was read with, also when Back brings that
  // list again; one read anew takes its place.
  const { isDeleted, markDeleted } = useDeleted(read);
  const items = read.filter((item) => !isDeleted(item.id));
  const { refresh } = useRouter();
  const known = (key: string | null | undefined): Filter =>
    key && filters.some((f) => f.key === key) ? key : "ALL";
  // The chosen filter lives in the address (`?type=`), so Back from a favorite, Forward,
  // a reload and a shared link all come back to it. It is read from the address, not
  // from what the server rendered: Back restores the page Next keeps for that entry,
  // rendered for the address it was first opened at, before a chip rewrote it.
  const params = useSearchParams();
  // What the address says (null: no filter, "All"); undefined only with no address to read.
  const addressed = params ? params.get("type") : undefined;
  const [filter, setFilter] = useState<Filter>(() =>
    known(addressed === undefined ? initialFilter : addressed),
  );
  // The address changed under the page (Back or Forward to an entry of this page with
  // another filter): the filter follows it.
  const seenAddress = useRef(addressed);
  useEffect(() => {
    if (addressed === undefined || seenAddress.current === addressed) return;
    seenAddress.current = addressed;
    setFilter(known(addressed));
    // `known` reads `filters`, which only grows with the items it was rendered with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addressed]);

  function choose(next: Filter) {
    setFilter(next);
    // In place, not a new entry: Back still leaves the page, as it did before a chip.
    const { pathname, search } = window.location;
    const href = favoritesFilterHref(pathname, search, next);
    seenAddress.current = new URLSearchParams(href.split("?")[1] ?? "").get("type");
    window.history.replaceState(null, "", href);
  }
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<FavoriteItem | null>(null);
  const [failed, setFailed] = useState<"failed" | "logged_out" | null>(null);
  const [, startTransition] = useTransition();
  const frameRef = useRef<HTMLDivElement>(null);
  // Which card to land on once a removed one has gone from the page.
  const focusAfterRemoval = useRef<number | null>(null);

  // The chip the reader has chosen stays while they are here, also when the last favorite
  // under it has gone and the page, read again, no longer offers it.
  const chosen = useRef<FavoriteFilter>(undefined);
  const offered = filters.find((f) => f.key === filter);
  if (offered) chosen.current = offered;
  const chips = offered || !chosen.current ? filters : [...filters, chosen.current];

  const counts: Record<Filter, number> = { ALL: items.length };
  for (const f of chips) if (f.key !== "ALL") counts[f.key] = 0;
  for (const it of items) {
    const key = it.group ?? it.contentType;
    counts[key] = (counts[key] ?? 0) + 1;
  }

  const visible =
    filter === "ALL" ? items : items.filter((i) => (i.group ?? i.contentType) === filter);

  // The Remove button a reader just used is gone with its card, so focus moves to
  // the card that took its place, or to the filter when none is left.
  useEffect(() => {
    const index = focusAfterRemoval.current;
    if (index === null) return;
    focusAfterRemoval.current = null;
    const frame = frameRef.current;
    if (!frame) return;
    const links = frame.querySelectorAll<HTMLElement>(".vf-entry-link");
    const target = links[Math.min(index, links.length - 1)] ?? frame.querySelector("button");
    target?.focus();
  }, [items.length]);

  function remove(item: FavoriteItem) {
    setConfirming(null);
    setFailed(null);
    setPendingId(item.id);
    const index = visible.findIndex((i) => i.id === item.id);
    startTransition(async () => {
      try {
        const res = await fetch(`/api/saved/${item.kind}?id=${encodeURIComponent(item.slug)}`, {
          method: "DELETE",
        });
        if (res.ok) {
          focusAfterRemoval.current = Math.max(index, 0);
          markDeleted(item.id);
          // For the pages Back leads to: the item's own still says "Favorited".
          noteSaved(item.kind, item.slug, false);
          refresh();
        } else {
          setFailed(isLoggedOut(res) ? "logged_out" : "failed");
        }
      } catch {
        setFailed("failed");
      } finally {
        setPendingId(null);
      }
    });
  }

  return (
    <div ref={frameRef}>
      <ListControls>
        <FilterChips
          ariaLabel={labels.filter}
          triggerLabel={labels.trigger}
          activeKey={filter}
          resetKey="ALL"
          onSelect={(k) => choose(k as Filter)}
          items={chips.map((f) => ({ key: f.key, label: f.label, count: counts[f.key] ?? 0 }))}
        />
      </ListControls>

      {/* The count of what remains, said aloud, after a removal or a new filter. */}
      <p role="status" aria-live="polite" className="sr-only">
        {failed
          ? ""
          : fill(
              labels.counts[pluralCategory(labels.locale, visible.length)] ??
                labels.counts.other ??
                "",
              { count: new Intl.NumberFormat([labels.locale, "en"]).format(visible.length) },
            )}
      </p>

      {failed ? (
        <p role="alert" className="vf-notice vf-notice-error vf-column mb-4">
          {failed === "logged_out" ? <LoggedOut labels={labels} /> : labels.removeFailed}
        </p>
      ) : null}

      {visible.length === 0 ? (
        <p className="vf-section-lede text-center">
          {items.length === 0 ? labels.empty : labels.emptyFilter}
        </p>
      ) : (
        <PaginatedGrid
          columns={3}
          items={visible.map((item) => (
            <ContentCard
              key={item.id}
              href={item.href}
              title={item.title}
              lang={item.lang}
              titleAs="h2"
              meta={[item.typeLabel]}
            >
              <div className="vf-entry-foot vf-entry-control">
                <button
                  type="button"
                  onClick={() => {
                    if (pendingId !== item.id) setConfirming(item);
                  }}
                  aria-disabled={pendingId === item.id}
                  aria-busy={pendingId === item.id}
                  aria-label={`${labels.remove}${colon(labels.locale)}${item.title}`}
                  className="vf-link-danger"
                >
                  {labels.remove}
                </button>
              </div>
            </ContentCard>
          ))}
        />
      )}

      <ConfirmDialog
        open={confirming !== null}
        title={labels.removeTitle}
        body={labels.removeBody}
        entityName={confirming?.title}
        cancelLabel={labels.cancel}
        confirmLabel={labels.remove}
        destructive
        onCancel={() => setConfirming(null)}
        onConfirm={() => {
          if (confirming) remove(confirming);
        }}
      />
    </div>
  );
}
