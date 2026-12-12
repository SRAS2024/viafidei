import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, type RefObject } from "react";
import { AppState } from "react-native";

import type { ItemDetail, PrayerBody, PrayerText } from "@/api/types";
import { monotonicNow } from "@/audio/engine";
import { initialVariant, spokenLine } from "@/components/PrayerView";
import { CHAPLET_PATH, ROSARY_PATH } from "@/reminders/model";
import { todayHere } from "@/reminders/useToday";
import { useSettings } from "@/store/settings";
import { recordKeptOpen } from "./record";

/** A page that is a prayer, and how long it must stay open to have been prayed. */
export type PrayerPage = {
  /** The addresses it is known by: its own first, then the one it was opened with. */
  paths: readonly string[];
  /** Asked when the page comes to the front, never while it is drawn. */
  seconds: () => number;
  /** The civil day the page is for (the day's readings): it counts on that day only. */
  day?: string;
};

/** A novena, a devotion, the Rosary, the Chaplet, an Hour, the day's readings: a minute. */
export const WHOLE_PRAYER_SECONDS = 60;
const SHORTEST_SECONDS = 10;
/** Characters, not words: they measure a text in all 12 languages (Chinese has no spaces). */
const CHARACTERS_A_SECOND = 20;

/** Pure and tested: how long a prayer takes, from the length of its text as it opens. */
export function secondsToPray(prayer: PrayerText, preferred: string | null): number {
  const code = initialVariant(prayer, preferred);
  const variant = prayer.variants.find((v) => v.code === code) ?? prayer.variants[0];
  const lines = variant?.stanzas?.flatMap((s) => s.lines) ?? [];
  const words = lines.length ? lines.map(spokenLine).join(" ") : (variant?.text ?? "");
  const seconds = words.trim().length / CHARACTERS_A_SECOND;
  return Math.min(WHOLE_PRAYER_SECONDS, Math.max(SHORTEST_SECONDS, seconds));
}

/**
 * Pure and tested: the item's page as one to pray, or null. Prayers, novenas, devotions, the
 * Rosary and the Chaplet; other guides and the spiritual practices count only when they are
 * marked Complete or prayed along (narrower than Pray this daily's test, dailyTargetFor).
 */
export function prayerPageOf(
  d: Pick<ItemDetail, "type" | "body">,
  path: string,
  openedAt: string,
): PrayerPage | null {
  const paths = [path, openedAt];
  if (d.type === "prayer") {
    const prayer = (d.body as Partial<PrayerBody> | null)?.prayer;
    if (!prayer?.variants?.length) return null;
    return {
      paths,
      seconds: () => secondsToPray(prayer, useSettings.getState().prayerLanguage),
    };
  }
  const whole =
    d.type === "novena" ||
    d.type === "devotion" ||
    (d.type === "guide" && (path === ROSARY_PATH || path === CHAPLET_PATH));
  return whole ? { paths, seconds: () => WHOLE_PRAYER_SECONDS } : null;
}

/** One visit to a prayer's page, on one day. */
type Visit = {
  key: string;
  date: string;
  /** When it began (a clock that only moves forward). */
  since: number;
  /** How long the page has been in front so far (ms), up to the last time it was left. */
  open: number;
  counted: boolean;
};

/** Whether the app is in front. (Unknown for a moment at launch, and in tests: it is.) */
const inFront = () =>
  AppState.currentState !== "background" && AppState.currentState !== "inactive";

/** Counts the time the page is in front, until `stop`; the visit goes on where it was left. */
function follow(
  key: string,
  page: RefObject<PrayerPage | null>,
  visit: RefObject<Visit | null>,
): () => void {
  let running: { from: number; timer: ReturnType<typeof setTimeout> } | null = null;
  const go = () => {
    const p = page.current;
    if (running || !p) return;
    const date = todayHere();
    if (p.day !== undefined && p.day !== date) return;
    let v = visit.current;
    // Come back to on another day, the page is being prayed anew.
    if (!v || v.key !== key || v.date !== date) {
      v = { key, date, since: monotonicNow(), open: 0, counted: false };
      visit.current = v;
    }
    if (v.counted) return;
    const now = v;
    const startedAt = new Date();
    const left = Math.max(0, p.seconds() * 1000 - v.open);
    running = {
      from: monotonicNow(),
      timer: setTimeout(() => {
        running = null;
        now.counted = true;
        now.date = todayHere();
        recordKeptOpen(p.paths, { since: now.since, startedAt });
      }, left),
    };
  };
  const pause = () => {
    if (!running) return;
    clearTimeout(running.timer);
    if (visit.current) visit.current.open += monotonicNow() - running.from;
    running = null;
  };
  const quietly = (run: () => void) => {
    try {
      run();
    } catch {
      // The page is not counted; it stays as it is.
    }
  };
  if (inFront()) quietly(go);
  const app = AppState.addEventListener("change", (s) => quietly(s === "active" ? go : pause));
  return () => {
    quietly(pause);
    app.remove();
  };
}

/**
 * The third sign of a prayer (src/streak/record.ts): this page, kept open long enough to pray it,
 * counts for the streak. Only the time it is in front counts, with the app in front and its text
 * loaded (`page` is null until then, and for a page that is not a prayer). It counts once per
 * visit, in silence: nothing is drawn, said or redrawn for it.
 */
export function usePrayedHere(page: PrayerPage | null): void {
  const latest = useRef<PrayerPage | null>(page);
  useEffect(() => {
    latest.current = page;
  });
  const visit = useRef<Visit | null>(null);
  const key = page ? `${page.paths.join(" ")}@${page.day ?? ""}` : null;
  useFocusEffect(useCallback(() => (key === null ? undefined : follow(key, latest, visit)), [key]));
}
