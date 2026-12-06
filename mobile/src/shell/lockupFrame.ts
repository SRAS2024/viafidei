import { size, space, tracking, type } from "@/theme/tokens";

/**
 * Where the lockup (the crucifix and VIA FIDEI, AppBarLockup) stands in every tab header
 * (1.2 contract 2): at the top left of the screen, the same place on every tab root. The
 * landing's entering animation (stream B) ends exactly here, so both read these numbers.
 *
 * - The header's row is 44 pt on iOS, 48 dp on Android, right under the safe area's top.
 * - The crucifix's left edge is 16 pt in from the safe area's left (the row's 8 pt padding and
 *   the lockup's own 8 pt), and the mark is centred in the row's height.
 * - The wordmark follows the mark after a 10 pt gap: Cormorant SemiBold 17 in capitals,
 *   spaced .34em, never more than 1.5x with large text (above 1.3x only the mark is drawn).
 */
export const LOCKUP = {
  /** From the safe area's left edge to the crucifix's left edge. */
  left: space.gutter,
  /** The row's padding (the rest of `left` is the lockup's own padding). */
  rowPadding: space.tight,
  /** The header's row: 44 pt (iOS), 48 dp (Android). */
  row: { ios: size.controlIos, android: size.controlAndroid },
  /** The crucifix (the website's logo, 360 x 491). */
  mark: size.markBar,
  /** Between the crucifix and the wordmark. */
  gap: space.close - 2,
  wordmark: {
    size: type.wordmarkBar.size,
    letterSpacing: type.wordmarkBar.size * tracking.wordmark,
    maxScale: 1.5,
  },
  /** Above this text size the wordmark is left out (the name is still spoken). */
  markOnlyAbove: 1.3,
} as const;

/**
 * Pure and tested: the crucifix's frame on the screen, in points from the window's top left,
 * for a header drawn under `insets` (useSafeAreaInsets) on `os`.
 */
export function lockupMarkFrame(
  insets: { top: number; left: number },
  os: "ios" | "android" | string,
): { x: number; y: number; width: number; height: number } {
  const row = os === "android" ? LOCKUP.row.android : LOCKUP.row.ios;
  return {
    x: insets.left + LOCKUP.left,
    y: insets.top + Math.round((row - LOCKUP.mark.h) / 2),
    width: LOCKUP.mark.w,
    height: LOCKUP.mark.h,
  };
}
