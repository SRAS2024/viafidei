/**
 * The days of the saved readings, kept on this phone so that each opens without internet: however
 * long ago it was saved, in whatever time zone the phone is by then, and also when it was saved
 * on another device.
 *
 * The calendar asks the website for a day together with the phone's time zone, which decides the
 * country's calendar (docs/api-v1.md §4.6). Its answers are found again under that same address
 * only, and go with the other days. A saved reading therefore has copies of its own, under names
 * without the time zone: its day, and the readings of its Mass when it was saved for one Mass.
 * The calendar shows them when this phone has no answer (useApiResource's `spare`).
 *
 * - What the calendar draws of a saved reading is its copy from then on (useSavedDay).
 * - A copy that is missing is asked for: once the account's list is here, after a change of the
 *   app's language, at launch, as soon as the internet is back, and as soon as it may be after
 *   too many requests.
 * - A reading that is no longer saved loses its copies: removed here or on another device, or
 *   with the whole list (log out, another member, the account deleted).
 */
import * as Network from "expo-network";
import { useEffect } from "react";

import { getApiClient } from "@/api";
import type { ReadingRef } from "@/api/account";
import { againInMs } from "@/api/again";
import type { Query } from "@/api/client";
import { ApiError } from "@/api/errors";
import type { ReadingsResponse, Today } from "@/api/types";
import { isOnline } from "@/parish/online";
import { deviceTimeZone } from "@/screens/time";
import { answered, whenStoresRead } from "@/store/phone";
import { readingKey, useSavedReadings } from "@/store/savedReadings";
import { useSettings } from "@/store/settings";

const COPIES = "/saved-readings/";

/** The name of the copy of a day. */
export const savedDayCopy = (r: Pick<ReadingRef, "date" | "church">): string =>
  `${COPIES}${r.date}/${r.church}`;

/** The name of the copy of one Mass's readings. */
export const savedMassCopy = (r: ReadingRef): string =>
  `${savedDayCopy(r)}/${r.mass ?? "day"}${r.variant ? `/${r.variant}` : ""}`;

/** The name in a copy's key: what stands before its language. */
const nameIn = (key: string): string => key.slice(0, key.indexOf("?"));

type Copy = { name: string; path: string; query: Query };

/** What a saved reading needs to open, and where the website has it. */
function copiesOf(r: ReadingRef): Copy[] {
  const { date, church, mass, variant } = r;
  const day = { name: savedDayCopy(r), path: "/today", query: { date, church } };
  if (!mass && !variant) return [day];
  const query = { date, church, mass, variant };
  return [day, { name: savedMassCopy(r), path: "/readings", query }];
}

const isSaved = (r: ReadingRef): boolean =>
  useSavedReadings.getState().items.some((i) => readingKey(i) === readingKey(r));

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** After a change, so that a press of Save has put here what the page draws. */
const CALM_MS = 1000;
/** Between two questions: everybody behind one internet address shares the website's limit. */
const BETWEEN_MS = 250;
/** So many readings in a row without an answer: it is the website, and not those readings. */
const IN_A_ROW = 3;
/** What says nothing about the reading asked for: the others would fare no better. */
const NOBODY_ANSWERS: ReadonlySet<string> = new Set(["offline", "rate_limited", "unavailable"]);

let going: Promise<void> | null = null;
let again = false;
/** Copies are missing because the website could not be asked. */
let missing = false;
/** Refused because too many ask at once, it goes on by itself then (src/api/again.ts). */
let later: ReturnType<typeof setTimeout> | undefined;
/** The copies the website had no answer for: they come after the others from then on. */
const refused = new Set<string>();

/**
 * Makes the copies on this phone those of the saved readings: what is no longer saved goes, and
 * what is missing is asked for, one after another. Asked again meanwhile, it looks once more.
 */
export function keepSavedDays(): Promise<void> {
  again = true;
  going ??= (async () => {
    while (again) {
      await sleep(CALM_MS);
      again = false;
      await look().catch(() => undefined);
    }
  })().finally(() => {
    going = null;
  });
  return going;
}

async function look(): Promise<void> {
  // A list that could not be read yet is not an empty one.
  if (!answered(useSavedReadings)) return;
  missing = false;
  clearTimeout(later);
  const client = getApiClient();
  const { items } = useSavedReadings.getState();
  const copies = new Map(items.flatMap(copiesOf).map((c) => [c.name, c]));
  const here = await client.copies(COPIES);
  for (const key of here) if (!copies.has(nameIn(key))) await client.forget(key);
  const has = new Set(here);
  const lacking = [...copies.values()]
    .filter((c) => !has.has(client.cacheKey(c.name)))
    .sort((a, b) => Number(refused.has(a.name)) - Number(refused.has(b.name)));
  let inARow = 0;
  for (const { name, path, query } of lacking) {
    try {
      const { data, why } = await client.get<unknown>(path, {
        query: { ...query, tz: deviceTimeZone() },
      });
      if (why) throw why;
      // The list, or the language, is another one by now: the next look begins with that.
      if (again) return;
      // A phone that takes nothing more is asked again at the next look, with one reading.
      if (!(await client.store(name, { keep: true }, data))) return;
      refused.delete(name);
      inARow = 0;
    } catch (e) {
      const unasked = !(e instanceof ApiError) || NOBODY_ANSWERS.has(e.code);
      if (!unasked) refused.add(name);
      inARow += 1;
      if (unasked || inARow === IN_A_ROW) {
        missing = true;
        const ms = againInMs(e instanceof ApiError ? e : null);
        if (ms !== null) later = setTimeout(() => void keepSavedDays(), ms);
        return;
      }
    }
    await sleep(BETWEEN_MS);
  }
}

async function keepDrawn(r: ReadingRef, day: Today, mass: ReadingsResponse | null): Promise<void> {
  const client = getApiClient();
  const its = (a: Today | ReadingsResponse) => a.date === r.date && a.calendar?.church === r.church;
  const name = savedDayCopy(r);
  // A day out of the reminder's week (src/reminders/readings.ts) has its readings, and neither
  // saints nor a prayer: it never takes the place of a whole one.
  if (its(day) && (day.saints || !(await client.cached(name)))) {
    await client.store(name, { keep: true }, day);
  }
  if (mass && r.mass && its(mass)) await client.store(savedMassCopy(r), { keep: true }, mass);
  // Taken out of the list meanwhile: its copies go again.
  if (!isSaved(r)) void keepSavedDays();
}

/**
 * While `r` is saved (null: it is not), what the calendar draws of it is its copy: the day, and
 * the readings of the Mass chosen.
 */
export function useSavedDay(r: ReadingRef | null, day: Today, mass: ReadingsResponse | null): void {
  useEffect(() => {
    if (r) void keepDrawn(r, day, mass);
  }, [r, day, mass]);
}

let started = false;

/** Once per run, from the root layout: the copies follow the list from then on. */
export function startSavedDays(): void {
  if (started) return;
  started = true;
  useSavedReadings.subscribe((now, was) => {
    if (now.items !== was.items) void keepSavedDays();
  });
  useSettings.subscribe((now, was) => {
    if (now.locale !== was.locale) void keepSavedDays();
  });
  Network.addNetworkStateListener((now) => {
    if (missing && isOnline(now)) void keepSavedDays();
  });
  whenStoresRead(() => void keepSavedDays());
}
