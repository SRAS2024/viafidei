/**
 * Offline (1.5, design A+): what this phone keeps so that it opens without the internet, besides
 * the pages the person opened (kept as they were read) and the downloads (downloads.ts):
 *
 * 1. Saved: every Saved item, the items the prayers of My Content pray (reminders), and My
 *    parish, on any connection. Asked again once a week: an unchanged page costs a 304, one that
 *    moved is followed (moves.ts), one marked "no longer listed" that answers is listed again.
 * 2. The section lists: the catalog and the first page of every Explore list, as the lists ask
 *    for them (lists.ts), on any connection. Every page a list reads is kept too (usePagedList).
 * 3. The everyday prayers: the 27 of CORE on any connection; then, on Wi-Fi (or a cable) only,
 *    the whole prayer library, in the language the app is read in. It was measured on 2026-12-18
 *    with public requests: 1,028 prayers in each of the 12 languages, about 6.4 KB a page, 6.5 to
 *    6.7 MB a language, under the 10 MB that decides between the library and CORE alone.
 *
 * Politely: two questions at a time, with a pause after each, only while the app is in front and
 * online, each saying that it is asked ahead of time (`X-VF-Prefetch`: the website files no
 * translation for it, as it does for a page a member opens). A refusal (too many requests, the
 * website down) stops it until later; one page that fails by itself (a 500 for it alone) rests,
 * longer each time, and the rest goes on. A page the website says is not there (a withdrawn
 * Saved item) is asked again once a day at most. Resumable: what this phone has in the language
 * is not asked for again until its time (the response cache says what it has, under each
 * language). The library goes on only while the phone is on Wi-Fi (looked at before each of its
 * questions), and again when it is back on it. Low Power Mode cannot be read without a native
 * module the app does not have: it is not followed (the library waits for Wi-Fi all the same).
 *
 * Kept in the language the app is read in: the library of a language it has not been read in for
 * a month is let go (letOtherLanguagesGo), but for what is Saved, prayed by a reminder, or
 * downloaded, and for every page the member opened: only a copy the keeper kept by itself goes.
 *
 * Only a change of what is kept starts it again (a heart pressed, a reminder that prays another
 * item, another language, My parish): its own marks ("no longer listed") change nothing it keeps.
 */
import { AppState } from "react-native";

import { getApiClient } from "@/api";
import { againInMs } from "@/api/again";
import type { ApiResult, GetOptions } from "@/api/client";
import { ApiError } from "@/api/errors";
import type { ItemAt } from "@/api/moves";
import type { Catalog, ItemDetail, ItemSummary, PageInfo } from "@/api/types";
import { deviceLocaleTags } from "@/i18n";
import { resolveLocale } from "@/i18n/locales";
import { learnFromPage } from "@/mycontent/titles";
import { appIsActive } from "@/onboarding/landingMode";
import { noteWithdrawn } from "@/screens/myParish";
import { SECTION_KEYS } from "@/screens/sections";
import { useFavorites } from "@/store/favorites";
import { storesRead, whenStoresRead } from "@/store/phone";
import type { PrayedItem, Reminder } from "@/reminders/model";
import { useReminders } from "@/store/reminders";
import { useSettings } from "@/store/settings";
import { useDownloads } from "./downloads";
import { HISTORY_LIST_PATH, historyListQuery, sectionListPath, sectionListQuery } from "./lists";
import { byIdPath, followMove } from "./moves";
import { networkNow, useConnection, useNetworkKind } from "./network";

const DAY_MS = 86_400_000;

/**
 * The everyday prayers kept on any connection (the map of lane app-data, v1.5): the prayers of
 * every day, and the three guides to the Rosary, the Divine Mercy Chaplet and Confession. Every
 * slug answered 200 on 2026-12-18.
 */
export const CORE: readonly ItemAt[] = [
  ...[
    "sign-of-the-cross",
    "our-father",
    "hail-mary",
    "glory-be",
    "apostles-creed",
    "nicene-creed",
    "act-of-contrition",
    "memorare",
    "salve-regina",
    "angelus",
    "regina-caeli",
    "prayer-to-saint-michael",
    "guardian-angel-prayer",
    "grace-before-meals",
    "eternal-rest",
    "morning-offering",
    "act-of-faith",
    "act-of-hope",
    "act-of-love",
    "fatima-prayer",
    "divine-praises",
    "anima-christi",
    "come-holy-spirit",
    "litany-of-humility",
  ].map((slug) => ({ type: "prayer", slug })),
  ...[
    "how-to-pray-the-rosary",
    "how-to-pray-the-divine-mercy-chaplet",
    "how-to-go-to-confession",
  ].map((slug) => ({ type: "guide", slug })),
];

/**
 * How often what is kept is asked for again (each tier, in each language). Between these times
 * only what is missing is asked for. A page opened online is asked for again anyway.
 */
export const EVERY_MS = {
  saved: 7 * DAY_MS,
  lists: 7 * DAY_MS,
  core: 30 * DAY_MS,
  library: 30 * DAY_MS,
} as const;
type Tier = keyof typeof EVERY_MS;

/** Questions at once, and the pause after each one: about two a second, never more than four. */
export const AT_ONCE = 2;
export const BETWEEN_MS = 500;
/** After launch: the first pages ask first. */
const START_AFTER_MS = 8000;
/** After a change (a heart pressed, a reminder saved): what was pressed settles first. */
const CALM_MS = 1500;
/** The library's list, read a hundred at a time. */
const LIBRARY_PAGE = 100;
/** Nobody answers (the website down, no internet): asked again this much later at the latest. */
const LATER_MS = 10 * 60_000;
/**
 * A page that fails by itself (a 500 for it alone) rests this long before it is asked again, twice
 * as long after each failure, a day at most. So many failures in a row, of pages that each fail
 * by themselves, say that the website itself is in trouble: the pass stops until later.
 */
export const REST_MS = 10 * 60_000;
const REST_MAX_MS = DAY_MS;
export const FAILS_IN_A_ROW = 3;
/**
 * A page the website says is not there (withdrawn, not found, refused) is asked again at most this
 * often: a Saved item marked "no longer listed" is listed again a day after it is at the latest.
 */
export const NOT_THERE_EVERY_MS = DAY_MS;
/**
 * Polish lane data: the library of a language the app has not been read in for this long is let
 * go. Read in it again sooner, nothing of it has gone and nothing of it is asked for anew.
 */
export const LET_GO_AFTER_MS = 30 * DAY_MS;
/**
 * When each tier was last kept whole, in each language: a copy of its own in the response cache
 * (no store of the phone's: it is nobody's content, and goes with the copies it speaks of). Each
 * language that a pass has begun in is named in it, whatever it has kept there, with when the app
 * was last read in it (`used`: letOtherLanguagesGo).
 */
const STAMPS = "/offline/kept";
const STAMPS_AT = { noLang: true, keep: true } as const;
/** When each page (by its cache key) was last said not to be there, the same way. */
const NOT_THERE = "/offline/not-there";

/**
 * What says nothing of the page asked for: the others would fare no better now. (A server error
 * is the page's own: it rests, and the rest goes on.)
 */
const NOBODY_ANSWERS: ReadonlySet<string> = new Set(["offline", "rate_limited", "unavailable"]);

/** The language the website is asked in now (the client's own choice). */
function readerLocale(): string {
  return resolveLocale(useSettings.getState().locale, deviceLocaleTags());
}

const itemPath = ({ type, slug }: ItemAt) => `/items/${type}/${encodeURIComponent(slug)}`;

/** Pure and tested: whether a tier kept at `at` (ms, or nothing yet) is due again at `now`. */
export function dueAgain(at: number | undefined, every: number, now: number): boolean {
  return at === undefined || now - at >= every || now < at;
}

type Stamps = Record<string, Partial<Record<Tier | "used", number>>>;

async function readStamps(): Promise<Stamps> {
  const kept = await getApiClient()
    .cached<unknown>(STAMPS, STAMPS_AT)
    .catch(() => null);
  return kept && typeof kept === "object" && !Array.isArray(kept) ? (kept as Stamps) : {};
}

async function stamp(lang: string, tier: Tier, at: number): Promise<void> {
  const all = await readStamps();
  all[lang] = { ...all[lang], [tier]: at };
  await getApiClient().store(STAMPS, STAMPS_AT, all);
}

/** The pages the website said were not there, by cache key, and when (read once a run). */
let notThere: Map<string, number> | null = null;
let notThereChanged = false;

async function readNotThere(): Promise<Map<string, number>> {
  const kept = await getApiClient()
    .cached<unknown>(NOT_THERE, STAMPS_AT)
    .catch(() => null);
  const all = kept && typeof kept === "object" && !Array.isArray(kept) ? kept : {};
  return new Map(
    Object.entries(all).filter((e): e is [string, number] => typeof e[1] === "number"),
  );
}

/** What is told of the pages that are not there is kept for the next run (a day's worth). */
async function keepNotThere(now: number): Promise<void> {
  if (!notThere || !notThereChanged) return;
  notThereChanged = false;
  const recent = [...notThere].filter(([, at]) => !dueAgain(at, NOT_THERE_EVERY_MS, now));
  await getApiClient().store(NOT_THERE, STAMPS_AT, Object.fromEntries(recent));
}

/** Whether the website said, less than a day ago, that the page under `key` is not there. */
const saidNotThere = (key: string): boolean => {
  const at = notThere?.get(key);
  return at !== undefined && !dueAgain(at, NOT_THERE_EVERY_MS, Date.now());
};

/** Pages that failed by themselves (a 500 for them alone), by cache key: how often, and until when. */
const resting = new Map<string, { fails: number; until: number }>();
let failsInARow = 0;
/** A page of the tier that is going was not kept (it failed, or rests): the tier is not whole. */
let unfinished = false;

/** The page under `key` is there, or (`there` false) the website says it is not. */
function answered(key: string, there: boolean): void {
  resting.delete(key);
  if (there ? notThere?.delete(key) : notThere?.set(key, Date.now())) notThereChanged = true;
}

/** The page under `key` failed by itself: it rests, longer each time. */
function failed(key: string): void {
  failsInARow += 1;
  unfinished = true;
  const fails = (resting.get(key)?.fails ?? 0) + 1;
  const rest = Math.min(REST_MAX_MS, REST_MS * 2 ** (fails - 1));
  resting.set(key, { fails, until: Date.now() + rest });
}

const rests = (key: string): boolean => (resting.get(key)?.until ?? 0) > Date.now();

/** Whether the page under `key` may be asked for now: it does not rest, and is not said to be gone. */
const mayAsk = (key: string): boolean => !rests(key) && !saidNotThere(key);

/** Something saved on this phone whose page is kept, with what is known of it. */
type SavedThing = ItemAt & { id?: string; withdrawn?: boolean };

/** The items a prayer of My Content prays. */
const prayed = (reminders: readonly Reminder[]): PrayedItem[] =>
  reminders.flatMap((r) => (r.kind === "prayer" && r.prayer ? [r.prayer] : []));

/**
 * Pure: what `items` are, as one key that changes only when the items do (not their marks, titles
 * or order): the keeper starts again only for that.
 */
export const keyOfItems = (items: readonly ItemAt[]): string =>
  items
    .map(({ type, slug }) => `${type}:${slug}`)
    .sort()
    .join("\n");

/** What is saved here, each once: a Saved item, the item a prayer of My Content prays, My parish. */
export function savedThings(): SavedThing[] {
  const seen = new Set<string>();
  const out: SavedThing[] = [];
  const add = (t: SavedThing) => {
    const key = `${t.type}:${t.slug}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push(t);
  };
  for (const f of useFavorites.getState().items) {
    add({ type: f.type, slug: f.slug, id: f.id, withdrawn: Boolean(f.withdrawn) });
  }
  for (const prayer of prayed(useReminders.getState().items)) {
    add({ type: prayer.type, slug: prayer.slug, ...(prayer.id ? { id: prayer.id } : null) });
  }
  const mine = useSettings.getState().myParish;
  if (mine?.slug) add({ type: "parish", slug: mine.slug, id: mine.id });
  return out;
}

/** Why a pass ended before its end: asked again (`again`), or nobody answers now. */
class Stop extends Error {
  constructor(readonly after: ApiError | null) {
    super("stop");
  }
}

let again = false;
let going: Promise<void> | null = null;
/** Counts the runs (resetKeeping): a pass of an earlier one ends at its next question. */
let run = 0;
/** The run of the pass that is going. */
let passOf = 0;
let later: ReturnType<typeof setTimeout> | undefined;
/** When a pass last went through everything (the app coming to the front looks again after a while). */
let lastWhole = 0;
const LOOK_AGAIN_MS = 30 * 60_000;

const inFront = () => appIsActive(AppState.currentState);

/** Stops the pass when it should not go on: asked again, the app left, the phone offline. */
function goOn(): void {
  if (again || passOf !== run) throw new Stop(null);
  if (!inFront() || useConnection.getState().offline) throw new Stop(null);
}

/**
 * The library goes on only while the phone is on Wi-Fi (or a cable): the network is looked at
 * again before each of its questions, and one that cannot be read counts as a phone network.
 */
async function onWifi(): Promise<void> {
  if (!(await networkNow()).unmetered) throw new Stop(null);
  goOn();
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Whether a question went out to the website (a copy young enough is the answer by itself). */
const wentOut = (r: ApiResult<unknown> | null): boolean => r?.source !== "recent";

/**
 * What one question came to: an answer; the website's own word that the page is not there; or a
 * failure of the page's own (a 500), after which it rests.
 */
type Asked<T> = { result: ApiResult<T> } | { gone: ApiError } | { failed: ApiError };

/**
 * One question, kept, and asked ahead of time (`prefetch`): the website's answer (or this phone's
 * copy, when it is younger than the `maxAgeMs` asked for), or why the website has none for the
 * page. A refusal that says nothing of the page stops the pass (Stop), and so do FAILS_IN_A_ROW
 * failures in a row. `wifi`: a question of the library, asked only while the phone is on Wi-Fi.
 */
async function question<T>(path: string, opts: GetOptions, wifi = false): Promise<Asked<T>> {
  goOn();
  if (wifi) await onWifi();
  const key = keyOf(path, opts);
  try {
    const result = await getApiClient().get<T>(path, {
      keep: true,
      patienceMs: 0,
      ...opts,
      prefetch: true,
    });
    if (result.why) throw result.why;
    // Only an answer of the website's says that it answers again.
    if (result.source !== "recent") failsInARow = 0;
    answered(key, true);
    return { result };
  } catch (e) {
    if (e instanceof Stop) throw e;
    const error = e instanceof ApiError ? e : new ApiError("offline", 0);
    if (NOBODY_ANSWERS.has(error.code)) throw new Stop(error);
    if (error.code === "server_error") {
      failed(key);
      if (failsInARow >= FAILS_IN_A_ROW) throw new Stop(error);
      return { failed: error };
    }
    failsInARow = 0;
    answered(key, false);
    return { gone: error };
  }
}

/** The answer alone: null where the website has none for the page (or it failed). */
async function ask<T>(
  path: string,
  opts: GetOptions = {},
  wifi = false,
): Promise<ApiResult<T> | null> {
  const asked = await question<T>(path, opts, wifi);
  return "result" in asked ? asked.result : null;
}

/**
 * `jobs`, AT_ONCE at a time, with a pause after each one that asked the website. One that stops
 * (Stop) stops the others after the question they have out: the first reason is thrown once
 * every lane has ended, so that nothing is still asking when the pass is over.
 */
async function inTurn<J>(jobs: readonly J[], run: (job: J) => Promise<boolean>): Promise<void> {
  let next = 0;
  let stopped = false;
  const lane = async () => {
    while (!stopped && next < jobs.length) {
      const job = jobs[next++]!;
      try {
        if (await run(job)) await sleep(BETWEEN_MS);
      } catch (e) {
        stopped = true;
        throw e;
      }
    }
  };
  const ends = await Promise.allSettled(Array.from({ length: AT_ONCE }, lane));
  const failed = ends.find((end): end is PromiseRejectedResult => end.status === "rejected");
  if (failed) throw failed.reason;
}

/**
 * A saved thing's page, kept; one that answers is listed again, one that has moved is followed,
 * one whose slug is gone is looked for by its id, one withdrawn is marked so. Whether the website
 * was asked.
 */
async function keepSaved(thing: SavedThing): Promise<boolean> {
  const lang = readerLocale();
  // One marked "no longer listed" is asked whatever its copy's age: only the website lists it again.
  const asked = await question<ItemDetail>(
    itemPath(thing),
    thing.withdrawn ? {} : { maxAgeMs: EVERY_MS.saved },
  );
  if ("result" in asked) {
    if (thing.withdrawn) useFavorites.getState().clearWithdrawn(thing.type, thing.slug);
    // 1.5 round 5: Saved names it as its page does in this language (src/mycontent/titles.ts).
    if (readerLocale() === lang) {
      learnFromPage(thing, asked.result.data, lang, asked.result.source !== "cache");
    }
    return wentOut(asked.result);
  }
  // It failed by itself: it rests, and is asked again after that.
  if ("failed" in asked) return true;
  const { gone } = asked;
  if (gone.code === "withdrawn") {
    noteWithdrawn(thing.type, thing.slug, gone.reason ?? null);
    return true;
  }
  // The website no longer knows the slug: the item, by its id, may live at another now.
  if (gone.code !== "not_found" || !thing.id) return true;
  await sleep(BETWEEN_MS);
  const found = await ask<ItemDetail>(byIdPath(thing.id), { keep: false });
  const d = found?.data;
  if (!d?.slug || !d.type || (d.slug === thing.slug && d.type === thing.type)) return true;
  // Kept by the keeper itself, as what it asks for is (CachedResponse.keeper).
  await getApiClient().store(itemPath(d), { keep: true, prefetch: true }, d);
  followMove(thing, { id: d.id, type: d.type, slug: d.slug, title: d.title }, d);
  return true;
}

/**
 * What a pass has to go by: the copies this phone has (`have`, as the cache keys them), and those
 * asked for in this pass already (`asked`: a page in two tiers, a Saved prayer that is in CORE as
 * well, is asked for once).
 */
type Seen = { have: ReadonlySet<string>; asked: Set<string> };
/**
 * The pass over one tier of what is kept. `due`: its time has come (or it was never kept whole),
 * and every page of it whose copy is older than the tier's time is asked for; else only what this
 * phone does not have. A pass cut short goes on where it was: what it kept is young enough.
 */
type Pass = (seen: Seen, due: boolean) => Promise<void>;

const keyOf = (path: string, opts?: GetOptions) => getApiClient().cacheKey(path, opts);

/**
 * Whether the page under `key` is to be asked for now; if so, it counts as asked. Not one that
 * failed by itself and still rests (its tier is not whole then), nor one that the website said
 * less than a day ago is not there.
 */
function toAsk({ have, asked }: Seen, key: string, due: boolean): boolean {
  if (asked.has(key) || (!due && have.has(key))) return false;
  asked.add(key);
  if (rests(key)) {
    unfinished = true;
    return false;
  }
  return !saidNotThere(key);
}

const savedPass: Pass = async (seen, due) => {
  const things = savedThings().filter((t) =>
    toAsk(seen, keyOf(itemPath(t)), due || Boolean(t.withdrawn)),
  );
  await inTurn(things, keepSaved);
};

const listsPass: Pass = async (seen, due) => {
  const asked = (path: string, query?: GetOptions["query"]) =>
    toAsk(seen, keyOf(path, query ? { query } : {}), due);
  const maxAgeMs = EVERY_MS.lists;
  let catalog: Catalog | null | undefined;
  if (asked("/catalog")) {
    const r = await ask<Catalog>("/catalog", { maxAgeMs });
    catalog = r?.data;
    if (wentOut(r)) await sleep(BETWEEN_MS);
  } else {
    catalog = await getApiClient().cached<Catalog>("/catalog");
  }
  const lists: { path: string; query: GetOptions["query"] }[] = [];
  for (const s of catalog?.sections ?? []) {
    if (!SECTION_KEYS.has(s.key) || s.key === "parishes") continue;
    if (s.key === "history") {
      lists.push({ path: HISTORY_LIST_PATH, query: historyListQuery(null, "oldest") });
    } else {
      lists.push({
        path: sectionListPath(s.key),
        query: sectionListQuery(s.key, s.defaultFilter ?? null),
      });
    }
  }
  await inTurn(
    lists.filter((l) => asked(l.path, l.query)),
    async (l) => wentOut(await ask(l.path, { query: l.query, maxAgeMs })),
  );
};

/** The prayers of the library, from its list (a copy younger than its time is the answer). */
async function libraryList(): Promise<ItemAt[]> {
  const all: ItemAt[] = [];
  for (let page = 1; ; page++) {
    const opts = {
      query: { page, pageSize: LIBRARY_PAGE },
      keep: false,
      maxAgeMs: EVERY_MS.library,
    };
    const path = sectionListPath("prayers");
    // A page of the list that failed rests too: the library is not whole until it has been read.
    if (!mayAsk(keyOf(path, opts))) {
      unfinished = true;
      break;
    }
    const r = await ask<{ items: ItemSummary[]; page: PageInfo }>(path, opts, true);
    for (const i of r?.data.items ?? []) {
      if (i.type && i.slug) all.push({ type: i.type, slug: i.slug });
    }
    if (!r) unfinished = true;
    if (!r || r.data.page.number >= r.data.page.count) break;
    if (wentOut(r)) await sleep(BETWEEN_MS);
  }
  return all;
}

/** The pages at `items` that are to be asked for now, kept (`wifi`: while on Wi-Fi only). */
async function keepPages(
  seen: Seen,
  items: readonly ItemAt[],
  due: boolean,
  maxAgeMs: number,
  wifi = false,
): Promise<void> {
  await inTurn(
    items.filter((at) => toAsk(seen, keyOf(itemPath(at)), due)),
    async (at) => wentOut(await ask(itemPath(at), { maxAgeMs }, wifi)),
  );
}

/** The everyday prayers of CORE, on any connection. */
const corePass: Pass = (seen, due) => keepPages(seen, CORE, due, EVERY_MS.core);

/**
 * The rest of the prayer library (on Wi-Fi only: keepNow), when its time has come: a prayer added
 * to the website meanwhile comes then (or as soon as it is opened).
 */
const libraryPass: Pass = async (seen, due) => {
  if (!due) return;
  const core = new Set(CORE.map((at) => `${at.type}:${at.slug}`));
  const library = (await libraryList()).filter((at) => !core.has(`${at.type}:${at.slug}`));
  await keepPages(seen, library, due, EVERY_MS.library, true);
};

/** CORE's guides (the rest of the library is the prayers). */
const CORE_GUIDES: ReadonlySet<string> = new Set(
  CORE.filter((at) => at.type !== "prayer").map(itemPath),
);

/**
 * Pure and tested: whether `key` (a cache key) is a page of the prayer library (CORE with it) in
 * one of `langs`, which is not among the pages that `stay`.
 */
export function libraryCopyIn(
  key: string,
  langs: ReadonlySet<string>,
  stay: ReadonlySet<string>,
): boolean {
  const q = key.indexOf("?");
  const path = q < 0 ? key : key.slice(0, q);
  const lang = new URLSearchParams(q < 0 ? "" : key.slice(q + 1)).get("lang");
  if (lang === null || !langs.has(lang) || stay.has(path)) return false;
  return /^\/items\/prayer\/[^/?]+$/.test(path) || CORE_GUIDES.has(path);
}

/**
 * Pure and tested: the stamps as of `now`, read in `lang`, and the languages whose library is to
 * be let go: those the app has not been read in for LET_GO_AFTER_MS. One without a time (kept so
 * by an earlier 1.5), or with one after `now` (a clock put back), counts from now.
 */
export function languagesToLetGo(
  stamps: Stamps,
  lang: string,
  now: number,
): { stamps: Stamps; others: Set<string> } {
  const next: Stamps = {};
  const others = new Set<string>();
  for (const [l, tiers] of Object.entries(stamps)) {
    const used = tiers?.used;
    const known = typeof used === "number" && Number.isFinite(used) && used <= now;
    if (l !== lang && known && now - used >= LET_GO_AFTER_MS) others.add(l);
    else next[l] = { ...tiers, used: l === lang || !known ? now : used };
  }
  next[lang] ??= { used: now };
  return { stamps: next, others };
}

/**
 * The prayer library is kept in the language the app is read in (`lang`). That of a language it
 * has not been read in for a month (languagesToLetGo) is let go: the copies the keeper kept of it
 * by itself go as other copies go (src/api/cache.ts); every page the member opened stays, and so
 * does what is Saved, prayed by a reminder, My parish, or downloaded, in every language. The
 * stamps of that language go with it: read in it again, its library is kept anew, and the copies
 * that are still here are taken as they are (nothing is asked for them). Read in it again within
 * the month, nothing of it has gone (polish lane data: 1.5 let it go at once, opened pages too).
 */
async function letOtherLanguagesGo(lang: string, now: number): Promise<void> {
  const client = getApiClient();
  const { stamps, others } = languagesToLetGo(await readStamps(), lang, now);
  if (others.size) {
    const stay = new Set(
      [...savedThings(), ...useDownloads.getState().items].map((at) => itemPath(at)),
    );
    const keys = [
      ...(await client.copies("/items/prayer/")),
      ...(await client.copies("/items/guide/")),
    ];
    await client.release(keys.filter((key) => libraryCopyIn(key, others, stay)));
  }
  await client.store(STAMPS, STAMPS_AT, stamps);
}

/**
 * One pass over everything that is kept, in the language the app is read in now. Never throws;
 * stops by itself when the app leaves the front, the phone goes offline, or nobody answers.
 */
export async function keepNow(now: () => number = Date.now): Promise<void> {
  // One that stopped early comes to the front again at the next look.
  lastWhole = 0;
  // Each pass counts its own failures in a row: two at the end of the last one are not two of this.
  failsInARow = 0;
  if (!storesRead() || !inFront()) return;
  passOf = run;
  const lang = readerLocale();
  // Also offline: what is let go needs no answer.
  await letOtherLanguagesGo(lang, now()).catch(() => undefined);
  const net = await networkNow();
  if (!net.online) return;
  clearTimeout(later);
  const client = getApiClient();
  try {
    notThere ??= await readNotThere();
    const stamps = (await readStamps())[lang] ?? {};
    const have = new Set([
      ...(await client.copies("/items/")),
      ...(await client.copies("/sections/")),
      ...(await client.copies("/history/")),
      ...(await client.copies("/catalog")),
    ]);
    const seen: Seen = { have, asked: new Set() };
    const tiers: [Tier, Pass][] = [
      ["saved", savedPass],
      ["lists", listsPass],
      ["core", corePass],
      // The whole library waits for Wi-Fi (or a cable): it is some 6.6 MB a language.
      ...(net.unmetered ? [["library", libraryPass] as [Tier, Pass]] : []),
    ];
    for (const [tier, pass] of tiers) {
      const due = dueAgain(stamps[tier], EVERY_MS[tier], now());
      unfinished = false;
      await pass(seen, due);
      // A tier with a page that failed is not whole: the next pass looks at it again.
      if (due && !unfinished && readerLocale() === lang) await stamp(lang, tier, now());
    }
    lastWhole = now();
  } catch (e) {
    if (!(e instanceof Stop)) return;
    if (e.after) {
      // Too many at once: when the website says; else a while later (or when the internet is back).
      const ms = againInMs(e.after) ?? LATER_MS;
      later = setTimeout(() => void keepSoon(0), ms);
    }
  } finally {
    await keepNotThere(now()).catch(() => undefined);
  }
}

/**
 * Keeps what is to be kept, after `calmMs`; asked again meanwhile, the pass that is going stops
 * and begins anew (another language, another Saved item).
 */
export function keepSoon(calmMs: number = CALM_MS): Promise<void> {
  again = true;
  const mine = run;
  going ??= (async () => {
    await sleep(calmMs);
    while (again && mine === run) {
      again = false;
      await keepNow().catch(() => undefined);
    }
  })().finally(() => {
    if (mine === run) going = null;
  });
  return going;
}

/** What startKeeping listens to, to be let go (resetKeeping); null before it has begun. */
let started: (() => void)[] | null = null;

/**
 * Once per run, from the root layout: what is kept follows what is saved from then on. Only what
 * is kept starts it again (keyOfItems): not the marks it makes itself, nor a title that changed.
 */
export function startKeeping(): void {
  if (started) return;
  const front = AppState.addEventListener("change", (state) => {
    if (state === "active" && Date.now() - lastWhole > LOOK_AGAIN_MS) void keepSoon();
  });
  started = [
    whenStoresRead(() => void keepSoon(START_AFTER_MS)),
    useFavorites.subscribe((s, prev) => {
      if (s.items !== prev.items && keyOfItems(s.items) !== keyOfItems(prev.items)) {
        void keepSoon();
      }
    }),
    useReminders.subscribe((s, prev) => {
      if (
        s.items !== prev.items &&
        keyOfItems(prayed(s.items)) !== keyOfItems(prayed(prev.items))
      ) {
        void keepSoon();
      }
    }),
    useSettings.subscribe((s, prev) => {
      if (s.locale !== prev.locale || s.myParish?.slug !== prev.myParish?.slug) void keepSoon();
    }),
    useConnection.subscribe((s, prev) => {
      if (prev.offline && !s.offline) void keepSoon();
    }),
    // Back on Wi-Fi: the library goes on where it was.
    useNetworkKind.subscribe((s, prev) => {
      if (s.unmetered && !prev.unmetered) void keepSoon();
    }),
    () => front.remove(),
  ];
}

/** Tests: as at launch (a new run: what the last one listened to, and its pass, are let go). */
export function resetKeeping(): void {
  for (const stop of started ?? []) stop();
  started = null;
  run += 1;
  going = null;
  clearTimeout(later);
  again = false;
  lastWhole = 0;
  notThere = null;
  notThereChanged = false;
  resting.clear();
  failsInARow = 0;
  unfinished = false;
}
