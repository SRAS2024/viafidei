/**
 * The Parish tab's quiet tries (1.5): while the parish's website (or, before anything of the
 * parish's page is on this phone, that page) has not answered, it is tried again by itself, a
 * little less often each time, as the tab is shown again, as the app comes back to the front, and
 * as soon as the internet is back. Never while the tab is hidden or the app is in the back, and
 * never aloud: a try that fails changes nothing on the screen. Tested in
 * __tests__/parish-recovery.test.tsx.
 */
import { useIsFocused } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";

import { useBackOnline } from "@/routes/whenShown";

/** The gaps between the tries: 5 s, 15 s, a minute, then every 5 minutes. */
export const RETRY_GAPS_MS = [5_000, 15_000, 60_000, 300_000] as const;

/** Pure and tested: how long the next try waits after `failed` quiet tries in a row. */
export function retryGap(failed: number): number {
  const last = RETRY_GAPS_MS.length - 1;
  return RETRY_GAPS_MS[Math.min(Math.max(0, Math.floor(failed)), last)] ?? RETRY_GAPS_MS[last];
}

/** Asked for twice within this long (the app and the internet back together): one try. */
export const SAME_TRY_MS = 3_000;

/**
 * While `waiting` with the tab shown and the app in front, `tryNow` runs by itself: retryGap(n)
 * after the last try (n: the tries made since the waiting began), at once when the tab is shown
 * again or the app comes back to the front, and when the internet is back. A try on its way when
 * the tab is hidden or the app goes to the back is called off (its signal), and is not counted.
 * `since` is when the site last failed (that was a try too); 0: the waiting is counted from when
 * it began.
 */
export function useQuietRetries({
  waiting,
  since,
  tryNow,
}: {
  waiting: boolean;
  since: number;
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
  /** The tries made since the waiting began. */
  const tries = useRef(0);
  useEffect(() => {
    if (waiting) last.current = Math.max(last.current, since || Date.now());
    else tries.current = 0;
  }, [waiting, since]);
  const going = useRef<AbortController | null>(null);
  /** A try has ended: the next one is counted from then. */
  const [ended, setEnded] = useState(0);

  const run = useCallback(() => {
    const { waiting: still, focused: here } = shown.current;
    if (!still || !here || !front.current) return;
    if (going.current || Date.now() - last.current < SAME_TRY_MS) return;
    const now = new AbortController();
    going.current = now;
    last.current = Date.now();
    void latest
      .current(now.signal)
      .catch(() => undefined)
      .finally(() => {
        if (going.current === now) going.current = null;
        last.current = Date.now();
        if (now.signal.aborted) return;
        tries.current += 1;
        setEnded((n) => n + 1);
      });
  }, []);

  // The tab shown again: tried at once (nothing moves unless the site answers).
  useEffect(() => {
    if (focused) run();
  }, [focused, run]);
  // Back in front: tried at once (the reader comes back to the tab as it was).
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      front.current = state !== "background";
      setInFront(front.current);
      if (state === "active") run();
    });
    return () => sub.remove();
  }, [run]);

  const active = waiting && focused && inFront;
  // Hidden, in the back, or no longer waiting: nothing is tried, and a try on its way stops.
  useEffect(() => {
    if (active) return undefined;
    going.current?.abort();
    going.current = null;
    return undefined;
  }, [active]);
  useEffect(() => () => going.current?.abort(), []);
  useEffect(() => {
    if (!active) return undefined;
    const id = setTimeout(run, Math.max(0, last.current + retryGap(tries.current) - Date.now()));
    return () => clearTimeout(id);
  }, [active, ended, run]);
  useBackOnline(run, waiting);
}
