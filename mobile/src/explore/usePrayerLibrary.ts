import { useCallback, useEffect, useState } from "react";

import { againInMs, PAGE_WAITS_MS } from "@/api/again";
import { ApiError } from "@/api/errors";
import { getApiClient } from "@/api/index";
import type { ItemSummary, SectionPage } from "@/api/types";
import { useLocale } from "@/i18n";

/** The prayer list, in the API's largest pages. */
const PATH = "/sections/prayers/items";
export const LIBRARY_PAGE_SIZE = 100;

export type PrayerLibrary = {
  /** Every published prayer (id, title, category line); null until all of it is read. */
  items: ItemSummary[] | null;
  /** Nothing could be read: no network and no copy on this phone. */
  failed: boolean;
  reload: () => void;
};

const pageOf = (page: number) => ({ query: { pageSize: LIBRARY_PAGE_SIZE, page } });
const rest = (count: number) => Array.from({ length: Math.max(0, count - 1) }, (_, i) => i + 2);

/**
 * The whole prayer library, page 1 to the last: the pool the website's featured prayers come
 * from (listFeaturedPrayers orders every published prayer). This phone's copy first, drawn at
 * once when every page is kept. The website is asked once for each of its days (`dayKey`,
 * homeWords.ts), however often the app is opened: a page read since that day began is the answer.
 * Refresh asks again. Refused because too many ask at once, it goes on by itself as soon as it
 * may, with the pages that are still missing.
 */
export function usePrayerLibrary(dayKey: string): PrayerLibrary {
  const locale = useLocale();
  const [nonce, setNonce] = useState(0);
  // Another language starts again; Refresh keeps what is shown until the new answer.
  const [state, setState] = useState<{
    locale: string;
    items: ItemSummary[] | null;
    failed: boolean;
  }>({ locale, items: null, failed: false });

  useEffect(() => {
    let live = true;
    let later: ReturnType<typeof setTimeout> | null = null;
    const api = getApiClient();
    const shown = (s: typeof state) => s.locale === locale && s.items !== null;
    const draw = async () => {
      const first = await api.cached<SectionPage>(PATH, pageOf(1)).catch(() => null);
      if (!first) return;
      const more = await Promise.all(
        rest(first.page.count).map((n) =>
          api.cached<SectionPage>(PATH, pageOf(n)).catch(() => null),
        ),
      );
      if (!live || !more.every(Boolean)) return;
      const items = [first, ...more].flatMap((p) => p?.items ?? []);
      setState((s) => (shown(s) ? s : { locale, items, failed: false }));
    };
    const read = async (refresh: boolean) => {
      const maxAgeMs = refresh ? undefined : Date.now() - Date.parse(`${dayKey}T00:00:00Z`);
      const page = (n: number) =>
        api.get<SectionPage>(PATH, { ...pageOf(n), maxAgeMs, patienceMs: PAGE_WAITS_MS });
      try {
        const one = await page(1);
        const all = [one, ...(await Promise.all(rest(one.data.page.count).map(page)))];
        if (!live) return;
        const news = all.some((r) => r.source === "network");
        const items = all.flatMap((r) => r.data.items);
        setState((s) => (shown(s) && !news ? s : { locale, items, failed: false }));
      } catch (e) {
        // Offline with no copy (or a page refused): keep what is shown, else say so.
        if (!live) return;
        setState((s) => (shown(s) ? s : { locale, items: null, failed: true }));
        const ms = againInMs(e instanceof ApiError ? e : null);
        if (ms !== null) later = setTimeout(() => void read(false), ms);
      }
    };
    void draw()
      .catch(() => undefined)
      .then(() => read(nonce > 0));
    return () => {
      live = false;
      if (later) clearTimeout(later);
    };
  }, [locale, nonce, dayKey]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  const current = state.locale === locale ? state : null;
  return { items: current?.items ?? null, failed: current?.failed ?? false, reload };
}
