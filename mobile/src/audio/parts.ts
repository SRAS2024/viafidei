/**
 * Where a prayer goes on when its language changes while it is prayed (1.5, PrayAlongEngine
 * follow), as the website's player does it (src/components/pray-along/player.ts switchLanguage):
 * at the start of the part of the prayer it has reached, said in the new language. Pure and
 * tested (__tests__/prayer-language.test.ts).
 *
 * The website names the part each clip belongs to (`part`: the opening Sign of the Cross, then
 * each prayer, announcement or bead as it comes; the same parts in the same order in every
 * language). A playlist from a website that does not name them yet goes on at the same item when
 * the two languages' playlists are made alike, else at the part its longer pauses mark.
 */
import type { PlaylistItem } from "./engine";

/** A pause this long or longer stands between two parts (the website's PRAYER_PAUSE_MS). */
export const PART_PAUSE_MS = 1100;

type Clip = Extract<PlaylistItem, { type: "clip" }>;

type Parts = {
  /** The part each item belongs to: a pause, the part of the clip after it (the last at the end). */
  of: number[];
  /** Where each part's first clip stands, by part. */
  starts: number[];
};

const isClip = (i: PlaylistItem): i is Clip => i.type === "clip";

/**
 * Every item's part, `partOf` each clip (`afterLongPause`: a pause of PART_PAUSE_MS or more stands
 * just before it); a pause takes the part of the clip after it, trailing pauses the last clip's.
 */
function partsBy(
  items: readonly PlaylistItem[],
  partOf: (clip: Clip, afterLongPause: boolean) => number,
): Parts {
  const of: number[] = new Array<number>(items.length);
  const starts: number[] = [];
  let pending: number[] = [];
  let last = 0;
  let longBefore = false;
  items.forEach((item, i) => {
    if (item.type === "pause") {
      if (item.ms >= PART_PAUSE_MS) longBefore = true;
      pending.push(i);
      return;
    }
    const part = partOf(item, longBefore);
    longBefore = false;
    if (starts[part] === undefined) starts[part] = i;
    for (const p of pending) of[p] = part;
    pending = [];
    of[i] = part;
    last = part;
  });
  for (const p of pending) of[p] = last;
  return { of, starts };
}

/** The parts the website names, or null when not every clip names one. */
function namedParts(items: readonly PlaylistItem[]): Parts | null {
  const clips = items.filter(isClip);
  const named = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n >= 0;
  if (!clips.length || !clips.every((c) => named(c.part))) return null;
  return partsBy(items, (clip) => clip.part as number);
}

/** The parts as the longer pauses mark them: the first clip, and each after one, begins a part. */
function pausedParts(items: readonly PlaylistItem[]): Parts {
  let part = -1;
  return partsBy(items, (_clip, afterLongPause) => {
    if (part < 0 || afterLongPause) part++;
    return part;
  });
}

/** What a playlist is made of: its clips, and the length of each pause. */
function shape(items: readonly PlaylistItem[]): string {
  return items.map((i) => (i.type === "clip" ? "c" : `~${i.ms}`)).join("|");
}

/** Where the part of `old` that item `at` belongs to starts in `next`, or null: not the same parts. */
function startOfSamePart(old: Parts, at: number, next: Parts): number | null {
  if (!old.starts.length || old.starts.length !== next.starts.length) return null;
  const part = old.of[at];
  return part === undefined ? null : (next.starts[part] ?? null);
}

/**
 * Pure and tested: where a prayer that has come to item `at` of `old` goes on in `next`, the same
 * prayer in another language. With the parts the website names (as many in both): the start of
 * the same part. Without them: the same item when the two playlists are made alike (their clips
 * and pauses one for one), else the start of the same part as the longer pauses mark them, else
 * the beginning.
 */
export function followFrom(
  old: readonly PlaylistItem[],
  at: number,
  next: readonly PlaylistItem[],
): number {
  if (!old.length || !next.length) return 0;
  const here = Math.min(Math.max(0, at), old.length - 1);
  const namedOld = namedParts(old);
  const namedNew = namedParts(next);
  if (namedOld && namedNew) return startOfSamePart(namedOld, here, namedNew) ?? 0;
  if (shape(old) === shape(next)) return here;
  return startOfSamePart(pausedParts(old), here, pausedParts(next)) ?? 0;
}

/** Pure: the words and pauses a playlist says (a clip by its address without the version). */
export function scriptSignature(items: readonly PlaylistItem[]): string {
  return items.map((i) => (i.type === "clip" ? i.url.split("?")[0] : `~${i.ms}`)).join("|");
}

/** Pure: a line from `from` on can never be said (its audio could not be made). */
export function missingFrom(items: readonly PlaylistItem[], from: number): boolean {
  return items.slice(Math.max(0, from)).some((i) => i.type === "clip" && i.missing === true);
}

/**
 * Pure: every clip from `from` on can be played now: on the phone, or made and the phone online.
 * The prayer goes on in another language only so, as it begins only once all of it is made.
 */
export function readyFrom(
  items: readonly PlaylistItem[],
  from: number,
  localClip: (url: string) => string | null,
  offline: boolean,
): boolean {
  return items
    .slice(Math.max(0, from))
    .filter(isClip)
    .every((c) => Boolean(localClip(c.url)) || (!offline && c.ready));
}
