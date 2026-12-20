import { useEffect } from "react";
import { create } from "zustand";

import { getApiClient } from "@/api";
import type { ItemDetail } from "@/api/types";
import { deviceLocaleTags, useLocale } from "@/i18n";
import { resolveLocale } from "@/i18n/locales";
import { useConnection } from "@/offline/network";
import { useSettings } from "@/store/settings";

/**
 * 1.5 round 5 (lane bell, Pixel r2 F-stale-language-titles): what a saved page is called in each
 * language the app has been read in, as its own page says it (title and subtitle). A favorite and
 * a reminder keep the words they were saved with (src/store/favorites.ts, src/store/reminders.ts):
 * after a change of the app's language, Saved's cards, their Remove and every question about them
 * kept those words (German titles under Vietnamese) until a restart, whatever came from the
 * account meanwhile. The saved things themselves never change here (nothing of them can be lost):
 * only what is shown of them is looked up, in the language the app is read in now.
 *
 * Where the words come from, in that language only: this phone's copy of the page (the offline
 * keeper keeps every saved page in the language the app is read in, and every page opened is
 * kept), so offline too; else the page itself, asked once (online); and the keeper's own answers
 * as it keeps the saved pages (src/offline/keep.ts). Until then the words the item was saved with
 * stand. Held in memory only: the copies on the phone are where it is kept, so nothing here says,
 * after a restart, what a member saved.
 */
export type ShownTitle = { title: string; subtitle?: string };

type Titles = Record<string, Record<string, ShownTitle>>;

export const useItemTitles = create<{ titles: Titles }>(() => ({ titles: {} }));

const keyOf = (type: string, slug: string) => `${type}:${slug}`;

/** The language the website is asked in now (the client's own choice). */
function readerLocale(): string {
  return resolveLocale(useSettings.getState().locale, deviceLocaleTags());
}

/** What `type`/`slug` is called in `lang` (its page said so): kept, unless it is known so already. */
export function learnItemTitle(
  type: string,
  slug: string,
  lang: string,
  title: string | undefined,
  subtitle?: string | null,
): void {
  const name = title?.trim();
  if (!name) return;
  const key = keyOf(type, slug);
  const now: ShownTitle = subtitle?.trim() ? { title: name, subtitle } : { title: name };
  const was = useItemTitles.getState().titles[key]?.[lang];
  if (was && was.title === now.title && was.subtitle === now.subtitle) return;
  useItemTitles.setState((s) => ({
    titles: { ...s.titles, [key]: { ...s.titles[key], [lang]: now } },
  }));
}

/**
 * An item's page as an answer: its words in the language it was asked in, when the page says that
 * language (`language.requested`); a page that says no language is taken only as `fresh` (the
 * website's own answer, not a copy put back under every language's key).
 */
export function learnFromPage(
  at: { type: string; slug: string },
  page: Pick<ItemDetail, "title" | "subtitle" | "language"> | null | undefined,
  lang: string,
  fresh: boolean,
): boolean {
  if (!page?.title) return false;
  const said = page.language?.requested;
  if (said ? said !== lang : !fresh) return false;
  learnItemTitle(at.type, at.slug, lang, page.title, page.subtitle);
  return true;
}

/** Pure and tested: what is shown of a saved item in `lang`: its page's words there, else its own. */
export function shownTitle(
  titles: Titles,
  item: { type: string; slug: string; title: string; subtitle?: string },
  lang: string,
): ShownTitle {
  const known = titles[keyOf(item.type, item.slug)]?.[lang];
  if (known) return known;
  return item.subtitle !== undefined
    ? { title: item.title, subtitle: item.subtitle }
    : { title: item.title };
}

/** `${lang}|type:slug` already looked up in this run (asked again only once back online). */
const tried = new Set<string>();
const going = new Set<string>();

/**
 * Looks up what `type`/`slug` is called in `lang`: this phone's copy first (offline too), then the
 * page itself while online. Asked once per language in a run; a look that found nothing offline is
 * made again when the phone is back online.
 */
export async function nameItem(type: string, slug: string, lang: string): Promise<void> {
  const key = `${lang}|${keyOf(type, slug)}`;
  if (useItemTitles.getState().titles[keyOf(type, slug)]?.[lang]) return;
  if (tried.has(key) || going.has(key)) return;
  going.add(key);
  const path = `/items/${type}/${encodeURIComponent(slug)}`;
  const client = getApiClient();
  try {
    const kept = await client.cached<ItemDetail>(path);
    if (readerLocale() !== lang) return;
    if (learnFromPage({ type, slug }, kept, lang, false)) {
      tried.add(key);
      return;
    }
    if (useConnection.getState().offline) return;
    const r = await client.get<ItemDetail>(path, { keep: true });
    if (readerLocale() === lang) learnFromPage({ type, slug }, r.data, lang, r.source !== "cache");
    tried.add(key);
  } catch {
    // Offline or gone: the words it was saved with stay.
  } finally {
    going.delete(key);
  }
}

let watchingConnection = false;
/** Back online: what was looked up in vain offline is looked up again. */
function watchConnection(): void {
  if (watchingConnection) return;
  watchingConnection = true;
  useConnection.subscribe((s, prev) => {
    if (prev.offline && !s.offline) {
      for (const k of [...tried]) {
        const [lang, rest] = [k.slice(0, k.indexOf("|")), k.slice(k.indexOf("|") + 1)];
        if (!useItemTitles.getState().titles[rest]?.[lang]) tried.delete(k);
      }
    }
  });
}

/**
 * What a saved item is called in the language the app is read in now: its page's words there as
 * soon as they are known (a copy on the phone, or the page), else the words it was saved with.
 * Null for no item. `ask` false: nothing is looked up (a page withdrawn).
 */
export function useShownTitle(
  item: { type: string; slug: string; title: string; subtitle?: string } | null,
  ask = true,
): ShownTitle | null {
  const lang = useLocale();
  const known = useItemTitles((s) =>
    item ? s.titles[keyOf(item.type, item.slug)]?.[lang] : undefined,
  );
  const offline = useConnection((s) => s.offline);
  const type = item?.type;
  const slug = item?.slug;
  useEffect(() => {
    if (!ask || !type || !slug || known) return;
    watchConnection();
    void nameItem(type, slug, lang);
  }, [ask, type, slug, lang, known, offline]);
  if (!item) return null;
  return known ?? shownTitle({}, item, lang);
}

/**
 * The same for a list (a picker of saved prayers): what each is called in the language the app is
 * read in now, each looked up once.
 */
export function useShownTitles(
  items: readonly { type: string; slug: string }[],
): (item: { type: string; slug: string; title: string; subtitle?: string }) => ShownTitle {
  const lang = useLocale();
  const titles = useItemTitles((s) => s.titles);
  const offline = useConnection((s) => s.offline);
  const wanted = items
    .map((i) => keyOf(i.type, i.slug))
    .filter((k) => !titles[k]?.[lang])
    .join("\n");
  useEffect(() => {
    if (!wanted) return;
    watchConnection();
    for (const k of wanted.split("\n")) {
      const at = k.indexOf(":");
      void nameItem(k.slice(0, at), k.slice(at + 1), lang);
    }
  }, [wanted, lang, offline]);
  return (item) => shownTitle(titles, item, lang);
}

/** Tests: nothing is known or looked up yet. */
export function resetItemTitlesForTests(): void {
  useItemTitles.setState({ titles: {} });
  tried.clear();
  going.clear();
}
