import { useSyncExternalStore } from "react";
import { AccessibilityInfo, Platform } from "react-native";

/**
 * 1.5 round 4, round 3 (Pixel, verify r4-polish r2): the app out of TalkBack's reach for a moment.
 * Set as my parish takes away the page it was pressed on, and TalkBack's cursor with it; the
 * Parish tab comes, and while it waits for its parish's details (and the heading that comes with
 * them: naming.ts `coming`), TalkBack puts its cursor on the first thing it finds and says it
 * (the header's Back and what it does, cut off when the name came). Meanwhile nothing of the app
 * can be stood on (app/_layout.tsx), so TalkBack says nothing until the page is named. Android
 * only: VoiceOver says nothing of its own then.
 *
 * 1.5 round 5 (polish leftover 3): only while a screen reader is on. Out of reach is out of reach
 * of every accessibility service, Switch Access and Voice Access too, and with no screen reader
 * nothing would be said that the hush keeps away: the whole app, the tabs included, was out of
 * their reach for up to 1.4 s after Set as my parish (and, since round 5, as a sheet closes).
 */
const holds = new Set<object>();
const hearing = new Set<() => void>();

const told = () => {
  for (const heard of [...hearing]) heard();
};

/**
 * Whether a screen reader is on, as the system last said (read as the app's root starts to listen
 * to the hush, app/_layout.tsx, and kept as it changes).
 */
let readerOn = false;
let listeners = 0;
let readerSub: { remove: () => void } | null = null;

const readerIs = (on: boolean) => {
  readerOn = on;
  // Turned off while the app is out of reach: in reach again at once.
  if (!on && holds.size) {
    holds.clear();
    told();
  }
};

function watchReader(): void {
  listeners += 1;
  if (listeners > 1) return;
  try {
    AccessibilityInfo.isScreenReaderEnabled()
      .then((on) => listeners > 0 && readerIs(Boolean(on)))
      .catch(() => undefined);
    readerSub = AccessibilityInfo.addEventListener("screenReaderChanged", (on: boolean) =>
      readerIs(Boolean(on)),
    );
  } catch {
    // Not known here: no screen reader is taken to be on, and nothing is ever hushed.
  }
}

function unwatchReader(): void {
  listeners = Math.max(0, listeners - 1);
  if (listeners) return;
  readerSub?.remove();
  readerSub = null;
  // Nobody listens (the app's root has gone): read afresh when one does.
  readerIs(false);
}

/**
 * Out of TalkBack's reach until the returned end is called (once is enough), and `maxMs` at most.
 * Android only, and only while a screen reader is on (elsewhere nothing happens).
 */
export function hush(maxMs: number): () => void {
  if (Platform.OS !== "android" || !readerOn) return () => undefined;
  const hold = {};
  holds.add(hold);
  if (holds.size === 1) told();
  let id: ReturnType<typeof setTimeout> | undefined;
  const end = () => {
    clearTimeout(id);
    if (!holds.delete(hold)) return;
    if (holds.size === 0) told();
  };
  id = setTimeout(end, maxMs);
  return end;
}

/** Holds handed on to the next page that comes in front (`hushUntilNamed`). */
let handed: (() => void)[] = [];

/**
 * 1.5 round 7 (Android final N1): out of TalkBack's reach from a press that takes the reader to
 * a page in another tab (Set as my parish) until that page has taken over (naming.ts `open`,
 * `endHandedHush`), and `maxMs` at most. The tab bar's own change (the My Parish tab now chosen)
 * came 70 ms after the press, before the page came in front and held the app out of reach, and
 * TalkBack said "My Parish" before the parish's name. Android with a screen reader only.
 */
export function hushUntilNamed(maxMs: number): void {
  if (Platform.OS !== "android" || !readerOn) return;
  handed.push(hush(maxMs));
}

/**
 * The page that came in front has taken over the hold a press handed on (naming.ts `open`): it
 * ends after `afterMs` (at once for 0, the page holding the app out of reach by itself; else just
 * before the page is named).
 */
export function endHandedHush(afterMs: number): void {
  if (!handed.length) return;
  const ends = handed;
  handed = [];
  const end = () => ends.forEach((one) => one());
  if (afterMs <= 0) end();
  else setTimeout(end, afterMs);
}

/** Whether the app is out of TalkBack's reach now. */
export function hushedNow(): boolean {
  return holds.size > 0;
}

const listen = (heard: () => void) => {
  hearing.add(heard);
  watchReader();
  return () => {
    hearing.delete(heard);
    unwatchReader();
  };
};

/** For a component: whether the app is out of TalkBack's reach now; it draws again as that changes. */
export function useHushed(): boolean {
  return useSyncExternalStore(listen, hushedNow, hushedNow);
}

/** Tests only: nothing holds the app out of reach. */
export function forgetHushes(): void {
  handed = [];
  if (!holds.size) return;
  holds.clear();
  told();
}
