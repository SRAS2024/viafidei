/**
 * What this phone remembers of My Parish's website (1.5), kept on the phone only:
 *
 * - The site that showed here last, and when. A site that showed within TRUST_MS is trusted: the
 *   Parish tab shows it before the parish's page has answered (and while the phone has only an
 *   old copy of that page), and a refusal of its first page is taken for a passing one, which
 *   the tab tries again by itself instead of saying that the site cannot be shown.
 * - The last LOG_MAX times the website could not be shown (when, its host, what kind of failure
 *   and why, never a whole address), for Support: a member who writes to Support while signed
 *   in may send them with the request, by ticking the box that offers them (unticked as it
 *   comes: support.tsx, src/support/send.ts).
 *
 * All of it belongs to the parish that is My Parish now. Another parish, or none (removed, or
 * another member signed in on this phone), and it is gone; after Log out it stays, as the
 * parish does. Pure parts are tested in __tests__/parish-recovery.test.tsx.
 */
import { create } from "zustand";

import { changeKept, persist } from "@/store/phone";
import { useSettings } from "@/store/settings";
import { isText } from "@/store/stored";
import { SUPPORT_LIMITS } from "@/support/model";
import { parseUrl } from "./url";

/** How long a site that showed here is trusted. */
export const TRUST_MS = 30 * 24 * 60 * 60 * 1000;
/** The failures kept, newest last; a failure that repeats itself in a row is one entry. */
export const LOG_MAX = 20;
/** A time this far ahead of the phone's clock is a clock that was wrong: it is not believed. */
const AHEAD_MS = 24 * 60 * 60 * 1000;

/**
 * How the website could not be shown:
 * - blocked: by the app's own rules (its first page went to a site that is never shown here, or
 *   back to http): the tab says it cannot be shown in the app;
 * - unreachable: the site did not answer (an error, an HTTP 5xx, nothing in a minute);
 * - offline: the phone had no connection when it was tried.
 */
export type WebFailureKind = "blocked" | "unreachable" | "offline";

export type ParishWebFailure = {
  /** When it happened (ms), and when it happened last in a row (`times` in all). */
  at: number;
  last: number;
  times: number;
  /** The site's host ("btccjax.org"): never its paths or its pages. */
  host: string;
  kind: WebFailureKind;
  /** What went wrong, in a few words ("HTTP 503", "error NSURLErrorDomain -1001"). */
  why: string;
};

type Memory = {
  /** The parish all of this is about (My Parish's id); null: none. */
  parish: string | null;
  /** The site that showed here last: its address and when (ms). */
  shown: { url: string; at: number } | null;
  /** Oldest first. */
  failures: ParishWebFailure[];
};

const EMPTY: Memory = { parish: null, shown: null, failures: [] };
const KINDS: readonly WebFailureKind[] = ["blocked", "unreachable", "offline"];

const isTime = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v > 0;

/** Pure and tested: only well-formed parts of what was kept survive. */
export function cleanMemory(kept: unknown): Memory {
  const { parish, shown, failures } = (kept ?? {}) as Record<string, unknown>;
  const was = shown as { url?: unknown; at?: unknown } | null | undefined;
  const list = Array.isArray(failures) ? (failures as Partial<ParishWebFailure>[]) : [];
  return {
    parish: isText(parish) && parish ? parish : null,
    shown: was && isText(was.url) && isTime(was.at) ? { url: was.url, at: was.at } : null,
    failures: list
      .filter(
        (f): f is ParishWebFailure =>
          Boolean(f) &&
          isTime(f.at) &&
          isTime(f.last) &&
          typeof f.times === "number" &&
          f.times >= 1 &&
          isText(f.host) &&
          isText(f.why) &&
          KINDS.includes(f.kind as WebFailureKind),
      )
      .map(({ at, last, times, host, kind, why }) => ({ at, last, times, host, kind, why }))
      .slice(-LOG_MAX),
  };
}

export const useParishWeb = create<Memory>()(
  persist(() => EMPTY, {
    name: "viafidei-parish-web",
    version: 1,
    partialize: (s) => ({ parish: s.parish, shown: s.shown, failures: s.failures }),
    merge: (kept, current) => ({ ...current, ...cleanMemory(kept) }),
  }),
);

/** What is kept for `parish`: what was kept for another one is not. */
const of = (memory: Memory, parish: string): Memory =>
  memory.parish === parish ? memory : { ...EMPTY, parish };

/** A time that the phone's clock can stand behind. */
const believable = (at: number, now: number) => at <= now + AHEAD_MS;

/**
 * Pure and tested: the website that showed on this phone for `parish` within TRUST_MS of `now`;
 * null when none did.
 */
export function shownLately(memory: Memory, parish: string, now: number): string | null {
  const { shown } = of(memory, parish);
  if (!shown || !believable(shown.at, now) || now - shown.at > TRUST_MS) return null;
  return shown.url;
}

/** Pure and tested: the failures of the last TRUST_MS for `parish`, newest first. */
export function recentFailures(
  memory: Memory,
  parish: string,
  now: number,
): readonly ParishWebFailure[] {
  return of(memory, parish)
    .failures.filter((f) => believable(f.last, now) && now - f.last <= TRUST_MS)
    .reverse();
}

/**
 * An address in a reason, to the next space: its path may hold a ")" (1.5 review, PARISH-6: one
 * that stopped there kept the query and fragment after it).
 */
const ADDRESS = /[a-z][a-z0-9+.-]*:\/\/\S+/gi;
/** Its host, when the address itself cannot be read. */
const HOST = /^[a-z][a-z0-9+.-]*:\/\/(?:[^/?#@\s]*@)?([^/?#:\s()]+)/i;
/**
 * A query or a fragment that is left of an address (as 1.5's first builds kept some), with all
 * that follows it to the next space. A lone "?" (an address that could not be read: "(?)", "to ?
 * stays") is no query, and stays.
 */
const LEFT_OVER = /[?#](?=[^\s)])\S*/g;
/** The longest reason kept. */
export const WHY_MAX = 80;

const count = (text: string, char: string) => text.split(char).length - 1;

/**
 * An address by its host alone. What ends it and is not of it stays: the ")" of brackets opened
 * before it (its own close in its path), and a sentence's stop.
 */
function hostOf(token: string): string {
  const tail = /[).,;:!]*$/.exec(token)?.[0] ?? "";
  const address = token.slice(0, token.length - tail.length);
  let open = count(address, "(") - count(address, ")");
  let after = "";
  for (const c of tail) {
    if (c === ")" && open > 0) open -= 1;
    else after += c;
  }
  return `${parseUrl(address)?.hostname || HOST.exec(address)?.[1] || "?"}${after}`;
}

/**
 * Pure and tested: a reason as it is kept and sent: an address in it by its host alone (never its
 * path, query or fragment), and short.
 */
export function plainWhy(why: string): string {
  const plain = why.replace(ADDRESS, hostOf).replace(LEFT_OVER, "").replace(/\s+/g, " ").trim();
  return plain.length > WHY_MAX ? `${plain.slice(0, WHY_MAX - 1)}…` : plain;
}

/** "2026-12-18T16:02Z": to the minute, in UTC, which the desk reads in any zone. */
const minute = (ms: number) => `${new Date(ms).toISOString().slice(0, 16)}Z`;

/**
 * Pure and tested: the failures as Support receives them, newest first, one a line, in the
 * words of a log (the same in every language): "[parish-web] 2026-12-18T16:02Z btccjax.org
 * unreachable: HTTP 503", with the first and last time and how often for one that repeated.
 */
export function failureLines(failures: readonly ParishWebFailure[]): string[] {
  return failures.map((f) => {
    const when = f.times > 1 ? `${minute(f.at)}..${minute(f.last)} x${f.times}` : minute(f.at);
    // Made plain again as it is sent: a reason kept by an earlier build may hold more.
    return `[parish-web] ${when} ${f.host} ${f.kind}: ${plainWhy(f.why)}`;
  });
}

/** The site at `url` showed on this phone for `parish` (it is trusted from now). */
export function noteShown(parish: string, url: string, now = Date.now()): void {
  useParishWeb.setState((s) => ({ ...of(s, parish), shown: { url, at: now } }));
}

/**
 * The website of `parish` could not be shown. One that fails again the same way, right after,
 * is counted in the same entry; the oldest go past LOG_MAX.
 */
export function noteFailure(
  parish: string,
  failure: Pick<ParishWebFailure, "host" | "kind" | "why">,
  now = Date.now(),
): void {
  const why = plainWhy(failure.why);
  useParishWeb.setState((s) => {
    const mine = of(s, parish);
    const last = mine.failures.at(-1);
    const again =
      last &&
      last.host === failure.host &&
      last.kind === failure.kind &&
      last.why === why &&
      believable(last.last, now);
    const failures = again
      ? [...mine.failures.slice(0, -1), { ...last, last: now, times: last.times + 1 }]
      : [...mine.failures, { ...failure, why, at: now, last: now, times: 1 }].slice(-LOG_MAX);
    return { ...mine, failures };
  });
}

/** Nothing of a parish's website stays on this phone (and nothing kept comes back). */
export function forgetParishWeb(): void {
  changeKept(useParishWeb, () => EMPTY);
}

// The memory follows My Parish: another parish, or none, and it is gone (sign-out keeps the
// parish, and with it this; another member signing in, or Delete account, clears it).
useSettings.subscribe((now, before) => {
  const was = before.myParish?.id ?? null;
  if (was !== null && was !== (now.myParish?.id ?? null)) forgetParishWeb();
});

/**
 * Pure and tested: a request's message with the lines under it, after an empty line: as many as
 * fit within `max` (the desk's limit), the newest first. The member's own words are never cut.
 */
export function messageWith(
  message: string,
  lines: readonly string[],
  max: number = SUPPORT_LIMITS.message,
): string {
  const kept: string[] = [];
  let length = message.length + 2;
  for (const line of lines) {
    const more = (kept.length ? 1 : 0) + line.length;
    if (length + more > max) break;
    kept.push(line);
    length += more;
  }
  return kept.length ? `${message}\n\n${kept.join("\n")}` : message;
}

/** The lines each request to Support was given: sent again, it carries the same ones. */
const given = new Map<string, readonly string[]>();

/**
 * The lines a request to Support carries under its message (`id`: the request's own, so that a
 * request sent again after a lost answer is the same request, line for line). Only My Parish's.
 */
export function supportLinesFor(id: string, now = Date.now()): readonly string[] {
  const had = given.get(id);
  if (had) return had;
  const parish = useSettings.getState().myParish?.id ?? null;
  const lines = parish ? failureLines(recentFailures(useParishWeb.getState(), parish, now)) : [];
  given.set(id, lines);
  return lines;
}

/** Whether there is anything for Support about My Parish's website (re-renders when it changes). */
export function useHasSupportLines(): boolean {
  const parish = useSettings((s) => s.myParish?.id ?? null);
  return useParishWeb((s) => (parish ? recentFailures(s, parish, Date.now()).length > 0 : false));
}
