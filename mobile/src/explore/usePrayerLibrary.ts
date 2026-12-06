import { useCallback, useEffect, useState } from "react";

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
 * once when every page is kept; then the network, where an unchanged page costs a 304.
 */
export function usePrayerLibrary(): PrayerLibrary {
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
    const api = getApiClient();
    const shown = (s: typeof state) => s.locale === locale && s.items !== null;
    void (async () => {
      const first = await api.cached<SectionPage>(PATH, pageOf(1)).catch(() => null);
      if (first) {
        const more = await Promise.all(
          rest(first.page.count).map((n) =>
            api.cached<SectionPage>(PATH, pageOf(n)).catch(() => null),
          ),
        );
        if (live && more.every(Boolean)) {
          const items = [first, ...more].flatMap((p) => p?.items ?? []);
          setState((s) => (shown(s) ? s : { locale, items, failed: false }));
        }
      }
      try {
        const one = await api.get<SectionPage>(PATH, pageOf(1));
        const more = await Promise.all(
          rest(one.data.page.count).map((n) => api.get<SectionPage>(PATH, pageOf(n))),
        );
        if (live) {
          const items = [one, ...more].flatMap((r) => r.data.items);
          setState({ locale, items, failed: false });
        }
      } catch {
        // Offline with no copy (or a page refused): keep what is shown, else say so.
        if (live) setState((s) => (shown(s) ? s : { locale, items: null, failed: true }));
      }
    })();
    return () => {
      live = false;
    };
  }, [locale, nonce]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  const current = state.locale === locale ? state : null;
  return { items: current?.items ?? null, failed: current?.failed ?? false, reload };
}
