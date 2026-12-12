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

/** The collapsed M3 Expressive rail (DESIGN-1.1 §2.5): 96 dp wide, plus the left inset it covers. */
export const RAIL_WIDTH = 96;

/**
 * An iPad window that is not compact: the system's floating tab bar stands at the top of every
 * tab, and the tab's safe area starts under it. Measured on "VF S3 iPad" (iPadOS 26, 1032 pt):
 * the header's row starts at 96 pt, 64 under the window's 32 pt top inset (the landing's; 72
 * assumed a 24 pt one and ended the entering 8 pt under the header). The first entering of a
 * launch uses this; every later one uses the frame the header itself reported
 * (noteHeaderLockup), so a sidebar or another iPadOS keeps it exact.
 */
export const PAD_TAB_BAR = 64;

export type Frame = { x: number; y: number; width: number; height: number };

/**
 * Pure and tested: what the tabs draw before a tab page's own header, beyond the window's safe
 * area (the landing knows the window's insets only):
 * - Android, a window that is not compact (tablets, unfolded phones, a phone on its side): the
 *   rail at the start edge (app/(tabs)/_layout.tsx), RAIL_WIDTH plus the left inset it covers.
 *   The page's header then pads the left inset again (AppBar), so the lockup is
 *   RAIL_WIDTH + 2 x inset + 16 in.
 * - iPad, a window that is not compact: the floating tab bar above the page (PAD_TAB_BAR).
 */
export function tabsChrome(opts: {
  os: string;
  windowClass: "compact" | "medium" | "expanded";
  isPad?: boolean;
  insetsLeft: number;
}): { left: number; top: number } {
  if (opts.windowClass === "compact") return { left: 0, top: 0 };
  if (opts.os === "android") return { left: RAIL_WIDTH + opts.insetsLeft, top: 0 };
  if (opts.os === "ios" && opts.isPad) return { left: 0, top: PAD_TAB_BAR };
  return { left: 0, top: 0 };
}

/**
 * Pure and tested: the crucifix's frame on the screen, in points from the window's top left,
 * for a header drawn under `insets` (useSafeAreaInsets) on `os`, beside the tabs' own `chrome`
 * (tabsChrome: the Android rail, the iPad's floating tab bar).
 */
export function lockupMarkFrame(
  insets: { top: number; left: number },
  os: "ios" | "android" | string,
  chrome: { left: number; top: number } = { left: 0, top: 0 },
): Frame {
  const row = os === "android" ? LOCKUP.row.android : LOCKUP.row.ios;
  return {
    x: chrome.left + insets.left + LOCKUP.left,
    y: chrome.top + insets.top + Math.round((row - LOCKUP.mark.h) / 2),
    width: LOCKUP.mark.w,
    height: LOCKUP.mark.h,
  };
}

/*
 * The frame the header's crucifix really has, as the header measured it (in the window), for
 * the window's size it was measured in. The tabs' header reports it each time it is laid out
 * at a tab's first page (where the lockup is the first thing in the bar); the entering after
 * the next sign-in ends exactly there, whatever the tabs drew around the page (the iPad's
 * floating bar or sidebar, the Android rail).
 */
let measured: { key: string; frame: Frame } | null = null;

const sizeKey = (window: { width: number; height: number }) =>
  `${Math.round(window.width)}x${Math.round(window.height)}`;

/** Pure and tested: whether a measured frame can be the header's (on the screen, near its top). */
export function plausibleLockup(frame: Frame, window: { width: number; height: number }): boolean {
  return (
    frame.width > 0 &&
    frame.height > 0 &&
    frame.x >= 0 &&
    frame.y >= 0 &&
    frame.x + frame.width <= window.width / 2 &&
    frame.y + frame.height <= Math.min(window.height / 3, 240)
  );
}

/**
 * `top`: the safe area's top the header was drawn under. A tab's page is laid out once before it
 * has been told of it (0), and its crucifix then stands behind the clock: that is not where the
 * header rests, and the entering after the next login flew there (1.4).
 */
export function noteHeaderLockup(
  frame: Frame,
  window: { width: number; height: number },
  top: number,
): void {
  if (top <= 0 || frame.y < top || !plausibleLockup(frame, window)) return;
  measured = { key: sizeKey(window), frame };
}

/** The header's measured crucifix for a window of this size, if the header has reported one. */
export function measuredHeaderLockup(window: { width: number; height: number }): Frame | null {
  return measured && measured.key === sizeKey(window) ? measured.frame : null;
}

/** Tests only. */
export function forgetHeaderLockup(): void {
  measured = null;
}
