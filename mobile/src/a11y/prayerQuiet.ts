/**
 * Round 8, lane quiet (the owner's rule: nothing is said over a prayer). Whether Pray along says a
 * prayer aloud now: while it prepares it, prays it, or waits within it (src/audio/index.ts keeps
 * this up to date; paused, finished, stopped and idle are not). What the app would say, or where it
 * would put the screen reader, by itself (an answer that comes late, the network back: not what
 * the member has just done) waits while it is so: drawn only. When the prayer pauses or ends it is
 * done once, only if it is still true then, else dropped (afterPrayer; useAnnounced's
 * `holdForPrayer`; naming.ts `named`).
 */
import { create } from "zustand";

export const usePrayerSounding = create<{ sounding: boolean }>(() => ({ sounding: false }));

/** Whether a prayer is said aloud now. */
export const prayerSoundingNow = (): boolean => usePrayerSounding.getState().sounding;

/** src/audio/index.ts, as the player's state changes. */
export function setPrayerSounding(sounding: boolean): void {
  if (usePrayerSounding.getState().sounding !== sounding) usePrayerSounding.setState({ sounding });
}

/**
 * Does `act` now, or, while a prayer is said aloud, once it pauses or ends, and then only if
 * `still()` holds (the page it is for is still in front). Returns a cancel.
 */
export function afterPrayer(act: () => void, still: () => boolean = () => true): () => void {
  if (!prayerSoundingNow()) {
    act();
    return () => undefined;
  }
  let over = false;
  const stop = usePrayerSounding.subscribe(({ sounding }) => {
    if (sounding || over) return;
    over = true;
    stop();
    if (still()) act();
  });
  return () => {
    over = true;
    stop();
  };
}
