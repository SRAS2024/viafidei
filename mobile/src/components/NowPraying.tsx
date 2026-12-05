import type { ReactElement } from "react";

/**
 * The global Now praying mini-player (DESIGN-1.1 §4.7; S3): shown only while a prayer is
 * preparing, praying or paused and its page is not on screen. "accessory" is the iOS 26+
 * tab bar accessory (S1 mounts it); "bar" is Screen's own row (Android, iOS < 26).
 * M0: nothing is shown until S3 builds it.
 */
export function NowPraying(_props: { placement: "accessory" | "bar" }): ReactElement | null {
  return null;
}

/** True while the mini-player should be shown (M0: never). */
export function useNowPrayingVisible(): boolean {
  return false;
}
