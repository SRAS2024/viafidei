/**
 * The Parish tab's quiet tries (1.5): while the parish's website (or, before anything of the
 * parish's page is on this phone, that page) has not answered, it is tried again by itself, a
 * little less often each time, as the tab is shown again, as the app comes back to the front, and
 * as soon as the internet is back. Never while the tab is hidden or the app is in the back, and
 * never aloud: a try that fails changes nothing on the screen. 1.5 review (owner, PARISH-1): the
 * gaps go on growing for the whole wait, through a try that found the site answering but could
 * not show its page, and through Try again; they start again from the first only once the page
 * has shown (or for another site). Tested in __tests__/parish-recovery.test.tsx.
 */
import { useIsFocused } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";

import { whenHeard } from "@/a11y/heard";
import { usePlayer, type PlayerState } from "@/audio";
import { useBackOnline } from "@/routes/whenShown";

/** The gaps between the tries: 5 s, 15 s, a minute, then every 5 minutes. */
export const RETRY_GAPS_MS = [5_000, 15_000, 60_000, 300_000] as const;

/** Pure and tested: how long the next try waits after `failed` quiet tries in a row. */
export function retryGap(failed: number): number {
  const last = RETRY_GAPS_MS.length - 1;
  return RETRY_GAPS_MS[Math.min(Math.max(0, Math.floor(failed)), last)] ?? RETRY_GAPS_MS[last];
}

/**
 * Asked for twice within this long (the app and the internet back together): one try. Also how
 * long quick flips hold the next try back (useQuietRetries).
 */
export const SAME_TRY_MS = 3_000;

/**
 * Pure and tested: a prayer is being prayed aloud now (its voice is heard, or about to be, or it
 * waits for its next line). A paused prayer is not: nothing of it is heard until it is taken up.
 */
export function prayerHeard(state: PlayerState): boolean {
  return state === "preparing" || state === "playing" || state === "waiting";
}

/**
 * Ends once what comes over the tab by itself may come (1.5 review): nothing is being said (it
 * would be cut off: src/a11y/heard.ts), and no prayer is being prayed aloud (never over a prayer;
 * a paused one holds nothing back: 1.5 review), or once `signal` calls the try off.
 */
export async function whenCalm(signal: AbortSignal): Promise<void> {
  for (;;) {
    await whenHeard();
    if (signal.aborted || !prayerHeard(usePlayer.getState().state)) return;
    await new Promise<void>((resolve) => {
      const done = () => {
        stop();
        signal.removeEventListener("abort", done);
        resolve();
      };
      const stop = usePlayer.subscribe((p) => {
        if (!prayerHeard(p.state)) done();
      });
      signal.addEventListener("abort", done);
    });
  }
}

/**
 * While `waiting` with the tab shown and the app in front, `tryNow` runs by itself: retryGap(n)
 * after the last try (n: the tries made since the wait began), at once when the tab is shown
 * again or the app comes back to the front, and when the internet is back. A try on its way when
 * the tab is hidden or the app goes to the back is called off (its signal), and is not counted:
 * the return tries at once all the same, however soon it comes. Only quick flips wait (1.5
 * polish): when the try called off was not the one its gap brought (it was begun on a return, as
 * the internet came back, or as such a wait ended), nothing is tried until SAME_TRY_MS after that
 * leave. A return within those 3 s is tried as they end, whenever the next gap ends (and so is
 * the internet coming back meanwhile), if the tab is still shown and the app in front: going away
 * and back again and again loads the site once in each 3 s, not on every return, and a return is
 * never put off past 3 s after the leave.
 * `since` is when the site last failed (that was a try too); 0: the waiting is counted from when
 * it began. The wait is `wait`: the same one, however often the waiting stops and starts again,
 * until it changes (the page shown, another site), when the tries are counted from none again.
 */
export function useQuietRetries({
  waiting,
  since,
  wait,
  tryNow,
}: {
  waiting: boolean;
  since: number;
  /** Which wait this is (src: the site's key and the times its page has shown). */
  wait: string;
  /** One try; it ends when its answer has been taken in. */
  tryNow: (signal: AbortSignal) => Promise<void>;
}): void {
  const focused = useIsFocused();
  const latest = useRef(tryNow);
  const shown = useRef({ waiting, focused });
  useEffect(() => {
    latest.current = tryNow;
    shown.current = { waiting, focused };
  });
  const [inFront, setInFront] = useState(() => AppState.currentState !== "background");
  const front = useRef(inFront);
  const last = useRef(since);
  /** The tries made in this wait. */
  const tries = useRef(0);
  const counted = useRef(wait);
  useEffect(() => {
    if (!waiting) return;
    // A new wait starts from the first gap; the same one goes on where it was.
    if (counted.current !== wait) tries.current = 0;
    counted.current = wait;
    last.current = Math.max(last.current, since || Date.now());
  }, [waiting, since, wait]);
  const going = useRef<AbortController | null>(null);
  /** The try on its way is the one its gap brought (begun by the timer as the gap ended). */
  const gapTry = useRef(false);
  /** Quick flips (1.5 polish): no try begins before this. */
  const held = useRef(0);
  /** A try has ended, or the one a timer brought could not begin: the next is set from then. */
  const [ended, setEnded] = useState(0);

  const run = useCallback((gap = false) => {
    const { waiting: still, focused: here } = shown.current;
    if (!still || !here || !front.current) return;
    if (going.current || Date.now() - last.current < SAME_TRY_MS) return;
    if (Date.now() < held.current) return;
    const now = new AbortController();
    going.current = now;
    gapTry.current = gap;
    // `last` moves only once a try has ended (`going` keeps a second one off meanwhile): a try
    // called off because the tab or the app was left was no try, so neither its start nor its
    // end holds back the try that the return makes at once (1.5 polish: back within 2 s, the
    // next try was 298 s away), and the gaps go on from the try before it.
    void latest
      .current(now.signal)
      .catch(() => undefined)
      .finally(() => {
        if (going.current === now) going.current = null;
        if (now.signal.aborted) return;
        last.current = Date.now();
        tries.current += 1;
        setEnded((n) => n + 1);
      });
  }, []);

  // The tab shown again: tried at once (nothing moves unless the site answers), unless it was left
  // a moment ago as a try begun at once was on its way (quick flips: held).
  useEffect(() => {
    if (focused) run();
  }, [focused, run]);
  // Back in front: tried at once (the reader comes back to the tab as it was), held as above.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      front.current = state !== "background";
      setInFront(front.current);
      if (state === "active") run();
    });
    return () => sub.remove();
  }, [run]);

  const active = waiting && focused && inFront;
  // Hidden, in the back, or no longer waiting: nothing is tried, and a try on its way stops. One
  // its gap brought is made up at once on the return; any other (begun on a return a moment ago,
  // as the internet came back, or as such a wait ended) holds the next try back for SAME_TRY_MS
  // from now: away and back again and again is one try in each 3 s, not one on every return.
  useEffect(() => {
    if (active) return undefined;
    if (going.current && !gapTry.current) held.current = Date.now() + SAME_TRY_MS;
    going.current?.abort();
    going.current = null;
    return undefined;
  }, [active]);
  useEffect(() => () => going.current?.abort(), []);
  // The next try: while quick flips hold the tries back, as the hold ends, whenever the gap ends
  // (1.5 polish, round 3: a return that was held is tried then, if the tab is still shown and the
  // app in front; it waited for the gap, up to 5 minutes); otherwise its gap after the last.
  // `held` changes only as `active` turns false, so it is read afresh each time it turns true
  // again. A timer whose try cannot begin then (as when a failure that Try again brought came
  // less than SAME_TRY_MS before it) sets the next from then, so the tries never stop while the
  // tab waits in front.
  useEffect(() => {
    if (!active) return undefined;
    const gapEnds = last.current + retryGap(tries.current);
    const at = held.current > Date.now() ? held.current : gapEnds;
    const id = setTimeout(
      () => {
        run(at === gapEnds);
        if (!going.current) setEnded((n) => n + 1);
      },
      Math.max(0, at - Date.now()),
    );
    return () => clearTimeout(id);
  }, [active, ended, run]);
  useBackOnline(run, waiting);
}
