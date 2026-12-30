/**
 * `router.refresh()` for the admin console, with a way out when it sticks.
 *
 * Why this exists: in the production build (Next 15.5 and the React it
 * bundles), a refresh in the console sometimes never lands. The server's new
 * render arrives in full, but the transition that should show it stays
 * suspended inside the root `loading.tsx` boundary, so the page keeps showing
 * what it showed before — a reply that was sent is missing from the
 * conversation, a status pill keeps its old word. It happens on a second or
 * later refresh of the same page, every few tries, never in `next dev`, and it
 * reproduced on the release before the Support desk too (2026-10-26, the
 * Overview page). A soft navigation to the same address commits where the
 * stuck refresh did not, and a full load always does.
 *
 * So: the admin layout stamps every server render on its root element
 * (`data-admin-render`, a value that only ever changes). After asking for a
 * refresh, this waits for the server's answer to arrive — watched as a
 * resource entry for the page's own `?_rsc=` request, so a slow render on a
 * busy server is waited for rather than mistaken for a stuck one — and then
 * gives React `SETTLE_MS` to show it. If the stamp has still not changed, the
 * page is replaced with itself (`router.replace`, without scrolling), and the
 * same wait applies to that. Only then is it loaded again in full.
 *
 * Never over unsaved work: a full load throws away what is only in the
 * browser — a reply or note being written, a note being edited, a "Send
 * again" offer — and sends VoiceOver back to the top of the page. Anything
 * holding such work marks itself `data-unsaved` (`UNSAVED_ATTRIBUTE`); while
 * one is on the page the last step is skipped and `onStuck` is called
 * instead, so the page can say it could not update. A page that can always
 * say so itself passes `reload: false`, and is never loaded again in full:
 * on the Support desk's ticket page a reload, even with nothing unsaved,
 * would leave the outcome line empty, so nothing would say why VoiceOver had
 * started again from the top. The stamp is compared, never displayed or sent
 * anywhere.
 *
 * Imports types only, so any client component may use it.
 */

import type { useRouter } from "next/navigation";

type ConsoleRouter = Pick<ReturnType<typeof useRouter>, "refresh" | "replace">;

/** The attribute the admin layout writes on its root, once per server render. */
export const RENDER_ATTRIBUTE = "data-admin-render";

/** The attribute anything holding work the server does not have yet carries: no full reload while it is on the page. */
export const UNSAVED_ATTRIBUTE = "data-unsaved";

/** How long React is given to show an answer that has arrived, before the next step is tried. */
export const SETTLE_MS = 1500;

/** How long the server's answer is waited for before the request is treated as lost. */
export const ANSWER_WAIT_MS = 15_000;

/** Where the answer cannot be watched (no resource timing), how long a refresh is given in all. */
export const FALLBACK_SETTLE_MS = 4000;

export interface RefreshOptions {
  /** Called instead of the full reload when something on the page is unsaved (`UNSAVED_ATTRIBUTE`), or when `reload` is false. */
  onStuck?: () => void;
  /** False: never load the page again in full, and call `onStuck` instead (for a page that can say it is behind). */
  reload?: boolean;
}

function stamp(): string | null {
  return document.querySelector(`[${RENDER_ATTRIBUTE}]`)?.getAttribute(RENDER_ATTRIBUTE) ?? null;
}

function here(): string {
  return `${window.location.pathname}${window.location.search}${window.location.hash}`;
}

function unsaved(): boolean {
  return document.querySelector(`[${UNSAVED_ATTRIBUTE}]`) !== null;
}

function now(): number {
  return typeof window.performance?.now === "function" ? window.performance.now() : 0;
}

/** Whether a resource entry is the router's own request for this page's server components. */
function isAnswerFor(name: string, pathname: string): boolean {
  try {
    const url = new URL(name, window.location.href);
    return url.pathname === pathname && url.searchParams.has("_rsc");
  } catch {
    return false;
  }
}

/**
 * Run `next` once the server has answered a request for this page that
 * started at `since` (or after `ANSWER_WAIT_MS`, when no answer is seen).
 * A request still on its way is not a stuck one, however slow the server.
 */
function afterAnswer(since: number, next: () => void): void {
  const Observer = window.PerformanceObserver;
  const watchable =
    typeof Observer === "function" &&
    Array.isArray(Observer.supportedEntryTypes) &&
    Observer.supportedEntryTypes.includes("resource");
  if (!watchable) {
    window.setTimeout(next, FALLBACK_SETTLE_MS - SETTLE_MS);
    return;
  }
  const pathname = window.location.pathname;
  let done = false;
  let observer: PerformanceObserver | null = null;
  const finish = () => {
    if (done) return;
    done = true;
    observer?.disconnect();
    window.clearTimeout(timer);
    next();
  };
  // At the latest: a request whose answer is never seen is not waited for forever.
  const timer = window.setTimeout(finish, ANSWER_WAIT_MS);
  try {
    observer = new Observer((list) => {
      if (
        list
          .getEntries()
          .some((entry) => entry.startTime >= since && isAnswerFor(entry.name, pathname))
      )
        finish();
    });
    observer.observe({ type: "resource" });
  } catch {
    // Resource timing refused after all: the fixed wait instead.
    done = true;
    window.clearTimeout(timer);
    window.setTimeout(next, FALLBACK_SETTLE_MS - SETTLE_MS);
  }
}

/** Refresh the page's server components; recover if the refresh never lands. */
export function refreshConsole(router: ConsoleRouter, options: RefreshOptions = {}): void {
  if (typeof window === "undefined" || typeof document === "undefined") {
    router.refresh();
    return;
  }
  const before = stamp();
  const address = here();
  const started = now();
  router.refresh();
  // A page outside the console's layout carries no stamp: nothing to watch.
  if (before === null) return;

  // Landed, or the person has moved on to another page: nothing more to do.
  const settled = () => stamp() !== before || here() !== address;
  afterAnswer(started, () => {
    window.setTimeout(() => {
      if (settled()) return;
      const replaced = now();
      router.replace(address, { scroll: false });
      afterAnswer(replaced, () => {
        window.setTimeout(() => {
          if (settled()) return;
          if (unsaved() || options.reload === false) {
            options.onStuck?.();
            return;
          }
          window.location.reload();
        }, SETTLE_MS);
      });
    }, SETTLE_MS);
  });
}
