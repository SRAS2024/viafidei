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
 * online; a refusal (too many requests, the website down) stops it until later. Resumable: what
 * this phone has in the language is not asked for again until its time (the response cache says
 * what it has, under each language). Low Power Mode cannot be read without a native module the
 * app does not have: it is not followed (the library waits for Wi-Fi all the same).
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
import { appIsActive } from "@/onboarding/landingMode";
import { noteWithdrawn } from "@/screens/myParish";
import { SECTION_KEYS } from "@/screens/sections";
import { useFavorites } from "@/store/favorites";
import { storesRead, whenStoresRead } from "@/store/phone";
import { useReminders } from "@/store/reminders";
import { useSettings } from "@/store/settings";
import { HISTORY_LIST_PATH, historyListQuery, sectionListPath, sectionListQuery } from "./lists";
import { byIdPath, followMove } from "./moves";
import { networkNow, useConnection } from "./network";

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
 * When each tier was last kept whole, in each language: a copy of its own in the response cache
 * (no store of the phone's: it is nobody's content, and goes with the copies it speaks of).
 */
const STAMPS = "/offline/kept";
const STAMPS_AT = { noLang: true, keep: true } as const;

/** What says nothing of the page asked for: the others would fare no better now. */
const NOBODY_ANSWERS: ReadonlySet<string> = new Set([
  "offline",
  "rate_limited",
  "unavailable",
  "server_error",
]);

/** The language the website is asked in now (the client's own choice). */
function readerLocale(): string {
  return resolveLocale(useSettings.getState().locale, deviceLocaleTags());
}

const itemPath = ({ type, slug }: ItemAt) => `/items/${type}/${encodeURIComponent(slug)}`;

/** Pure and tested: whether a tier kept at `at` (ms, or nothing yet) is due again at `now`. */
export function dueAgain(at: number | undefined, every: number, now: number): boolean {
  return at === undefined || now - at >= every || now < at;
}

type Stamps = Record<string, Partial<Record<Tier, number>>>;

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

/** Something saved on this phone whose page is kept, with what is known of it. */
type SavedThing = ItemAt & { id?: string; withdrawn?: boolean };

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
  for (const r of useReminders.getState().items) {
    if (r.kind === "prayer" && r.prayer) {
      add({
        type: r.prayer.type,
        slug: r.prayer.slug,
        ...(r.prayer.id ? { id: r.prayer.id } : null),
      });
    }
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
let later: ReturnType<typeof setTimeout> | undefined;
/** When a pass last went through everything (the app coming to the front looks again after a while). */
let lastWhole = 0;
const LOOK_AGAIN_MS = 30 * 60_000;

const inFront = () => appIsActive(AppState.currentState);

/** Stops the pass when it should not go on: asked again, the app left, the phone offline. */
function goOn(): void {
  if (again) throw new Stop(null);
  if (!inFront() || useConnection.getState().offline) throw new Stop(null);
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Whether a question went out to the website (a copy young enough is the answer by itself). */
const wentOut = (r: ApiResult<unknown> | null): boolean => r?.source !== "recent";

/** What one question came to: an answer, or the website's own word that the page is not there. */
type Asked<T> = { result: ApiResult<T> } | { gone: ApiError };

/**
 * One question, kept: the website's answer (or this phone's copy, when it is younger than the
 * `maxAgeMs` asked for), or why the website has none for the page. A refusal that says nothing of
 * the page stops the pass (Stop).
 */
async function question<T>(path: string, opts: GetOptions): Promise<Asked<T>> {
  goOn();
  try {
    const result = await getApiClient().get<T>(path, { keep: true, patienceMs: 0, ...opts });
    if (result.why) throw result.why;
    return { result };
  } catch (e) {
    if (e instanceof Stop) throw e;
    const error = e instanceof ApiError ? e : new ApiError("offline", 0);
    if (NOBODY_ANSWERS.has(error.code)) throw new Stop(error);
    return { gone: error };
  }
}

/** The answer alone: null where the website has none for the page. */
async function ask<T>(path: string, opts: GetOptions = {}): Promise<ApiResult<T> | null> {
  const asked = await question<T>(path, opts);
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
  // One marked "no longer listed" is asked whatever its copy's age: only the website lists it again.
  const asked = await question<ItemDetail>(
    itemPath(thing),
    thing.withdrawn ? {} : { maxAgeMs: EVERY_MS.saved },
  );
  if ("result" in asked) {
    if (thing.withdrawn) useFavorites.getState().clearWithdrawn(thing.type, thing.slug);
    return wentOut(asked.result);
  }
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
  await getApiClient().store(itemPath(d), { keep: true }, d);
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

/** Whether the page under `key` is to be asked for now; if so, it counts as asked. */
function toAsk({ have, asked }: Seen, key: string, due: boolean): boolean {
  if (asked.has(key) || (!due && have.has(key))) return false;
  asked.add(key);
  return true;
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
    const r = await ask<{ items: ItemSummary[]; page: PageInfo }>(sectionListPath("prayers"), {
      query: { page, pageSize: LIBRARY_PAGE },
      keep: false,
      maxAgeMs: EVERY_MS.library,
    });
    for (const i of r?.data.items ?? []) {
      if (i.type && i.slug) all.push({ type: i.type, slug: i.slug });
    }
    if (!r || r.data.page.number >= r.data.page.count) break;
    if (wentOut(r)) await sleep(BETWEEN_MS);
  }
  return all;
}

/** The pages at `items` that are to be asked for now, kept. */
async function keepPages(
  seen: Seen,
  items: readonly ItemAt[],
  due: boolean,
  maxAgeMs: number,
): Promise<void> {
  await inTurn(
    items.filter((at) => toAsk(seen, keyOf(itemPath(at)), due)),
    async (at) => wentOut(await ask(itemPath(at), { maxAgeMs })),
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
  await keepPages(seen, library, due, EVERY_MS.library);
};

/**
 * One pass over everything that is kept, in the language the app is read in now. Never throws;
 * stops by itself when the app leaves the front, the phone goes offline, or nobody answers.
 */
export async function keepNow(now: () => number = Date.now): Promise<void> {
  // One that stopped early comes to the front again at the next look.
  lastWhole = 0;
  if (!storesRead() || !inFront()) return;
  const net = await networkNow();
  if (!net.online) return;
  clearTimeout(later);
  const lang = readerLocale();
  const client = getApiClient();
  try {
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
      await pass(seen, due);
      if (due && readerLocale() === lang) await stamp(lang, tier, now());
    }
    lastWhole = now();
  } catch (e) {
    if (!(e instanceof Stop)) return;
    if (e.after) {
      // Too many at once: when the website says; else a while later (or when the internet is back).
      const ms = againInMs(e.after) ?? LATER_MS;
      later = setTimeout(() => void keepSoon(0), ms);
    }
  }
}

/**
 * Keeps what is to be kept, after `calmMs`; asked again meanwhile, the pass that is going stops
 * and begins anew (another language, another Saved item).
 */
export function keepSoon(calmMs: number = CALM_MS): Promise<void> {
  again = true;
  going ??= (async () => {
    await sleep(calmMs);
    while (again) {
      again = false;
      await keepNow().catch(() => undefined);
    }
  })().finally(() => {
    going = null;
  });
  return going;
}

let started = false;

/** Once per run, from the root layout: what is kept follows what is saved from then on. */
export function startKeeping(): void {
  if (started) return;
  started = true;
  whenStoresRead(() => void keepSoon(START_AFTER_MS));
  useFavorites.subscribe((s, prev) => {
    if (s.items !== prev.items) void keepSoon();
  });
  useReminders.subscribe((s, prev) => {
    if (s.items !== prev.items) void keepSoon();
  });
  useSettings.subscribe((s, prev) => {
    if (s.locale !== prev.locale || s.myParish?.slug !== prev.myParish?.slug) void keepSoon();
  });
  useConnection.subscribe((s, prev) => {
    if (prev.offline && !s.offline) void keepSoon();
  });
  AppState.addEventListener("change", (state) => {
    if (state === "active" && Date.now() - lastWhole > LOOK_AGAIN_MS) void keepSoon();
  });
}

/** Tests: as at launch. */
export function resetKeeping(): void {
  clearTimeout(later);
  again = false;
  lastWhole = 0;
}
