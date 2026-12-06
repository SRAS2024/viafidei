import { size, space, type } from "@/theme/tokens";
import { CATHEDRAL_ASPECT, DOORWAY } from "./cathedralArt";

/*
 * The landing's two animations as numbers (pure and tested; Landing.tsx plays them).
 *
 * Opening (each time the landing opens, about 3.4 s): the crucifix appears front and centre;
 * it slides left while VIA FIDEI writes itself out to its right, letter by letter; the lockup
 * floats to the top; the cathedral and the two buttons appear.
 *
 * Entering (after a sign-in or a new account, about 3.7 s): the buttons go; the cathedral
 * paints itself in from the ground up; its doors swing open onto the lit ivory interior; the
 * view zooms into the doorway until the ivory fills the screen; the lockup moves to where the
 * tabs' header draws it (top left), and the tabs cross-fade in under it.
 *
 * Reduce Motion, or VoiceOver / TalkBack running: neither moves. The landing cross-fades in
 * already whole, and a sign-in cross-fades straight to the tabs.
 */

export type Beat = { delay: number; duration: number };

export const OPENING = {
  mark: { delay: 0, duration: 450 },
  write: { delay: 550, duration: 1250 },
  rise: { delay: 1950, duration: 750 },
  art: { delay: 2550, duration: 700 },
  buttons: { delay: 2850, duration: 500 },
} as const satisfies Record<string, Beat>;

/** After the account page has slid away, before anything moves. */
export const ENTERING_SETTLE_MS = 350;

export const ENTERING = {
  buttons: { delay: 0, duration: 220 },
  colour: { delay: 120, duration: 1300 },
  doors: { delay: 1500, duration: 900 },
  zoom: { delay: 2250, duration: 900 },
  veil: { delay: 2800, duration: 350 },
  move: { delay: 3150, duration: 600 },
} as const satisfies Record<string, Beat>;

/** Reduce Motion / a screen reader: the landing simply fades in, whole. */
export const STILL_FADE_MS = 300;

export function endOf(beats: Record<string, Beat>): number {
  return Math.max(...Object.values(beats).map((b) => b.delay + b.duration));
}

/** The wordmark, one letter at a time (the brand name is never translated). */
export const WORDMARK = ["V", "I", "A", " ", "F", "I", "D", "E", "I"] as const;

/** When letter `i` (of n) appears, as a share of the write beat: in order, overlapping. */
export function letterWindow(i: number, n = WORDMARK.length): [number, number] {
  const start = 0.1 + (i * 0.74) / n;
  return [start, Math.min(1, start + 0.16)];
}

/**
 * The landing's lockup (the website's centred header brand: a 44 x 60 crucifix, the wordmark
 * at 24, 14 apart). The wordmark grows a little with large text, never past 1.25x.
 */
export const HERO = { markWidth: 44, markHeight: 60, word: 24, gap: 14, maxScale: 1.25 } as const;

/** The crucifix starts a little larger, front and centre. */
export const MARK_START_SCALE = 1.3;

export type Box = { x: number; y: number; width: number; height: number };

/** A first guess at the hero lockup's width (until it is measured): Cormorant capitals. */
export function estimateWordWidth(word: number): number {
  return Math.round(WORDMARK.length * word * (0.66 + 0.34));
}

/**
 * The opening's start: the crucifix's centre at the middle of the screen. `lockup` is the
 * lockup's resting box in screen points.
 */
export function openingStart(
  lockup: Box,
  markWidth: number,
  screen: { width: number; height: number },
): { dx: number; dy: number } {
  return {
    dx: screen.width / 2 - (lockup.x + markWidth / 2),
    dy: screen.height / 2 - (lockup.y + lockup.height / 2),
  };
}

/** The cathedral's width on the landing: the screen's width (to 360 on a phone, 560 on a tablet). */
export function landingCathedralWidth(
  windowWidth: number,
  wide: boolean,
  fontScale: number,
  room: number,
): number {
  const byWidth = wide
    ? Math.min(560, Math.round(windowWidth * 0.6))
    : Math.min(360, windowWidth - 32);
  const base = fontScale > 1.3 ? Math.max(180, Math.round(byWidth * 0.7)) : byWidth;
  // Never taller than the room between the lockup and the buttons (landscape, large text).
  const byRoom = Math.floor((room - 16) / CATHEDRAL_ASPECT);
  return Math.max(140, Math.min(base, byRoom));
}

/**
 * The zoom into the doorway: the scale that makes the opening's straight part cover the
 * screen (with room for the arch's curve), and the move that brings the doorway to the
 * middle of the screen. `stage` is the drawing's box in screen points. With the transform
 * [translateX, translateY, scale] about the drawing's centre, the doorway travels in a straight
 * line to the middle while it grows.
 */
export function zoomInto(
  stage: Box,
  screen: { width: number; height: number },
): { scale: number; x: number; y: number } {
  const k = stage.width / 260;
  const scale =
    1.15 *
    Math.max(
      screen.width / (DOORWAY.straight.width * k),
      screen.height / (DOORWAY.straight.height * k),
    );
  const door = { x: stage.x + DOORWAY.centre.x * k, y: stage.y + (DOORWAY.centre.y + 4) * k };
  const centre = { x: stage.x + stage.width / 2, y: stage.y + stage.height / 2 };
  const target = { x: screen.width / 2, y: screen.height / 2 };
  return {
    scale,
    x: target.x - centre.x - scale * (door.x - centre.x),
    y: target.y - centre.y - scale * (door.y - centre.y),
  };
}

/**
 * Where the tabs' header draws its lockup (1.2 contract 2), the numbers of stream A's
 * src/shell/lockupFrame.ts (LOCKUP and lockupMarkFrame, a72e99e7), copied here from the same
 * tokens because this branch was cut before that file existed: the crucifix's left edge 16 pt
 * in from the safe area's left, centred in the header's row (44 pt iOS, 48 dp Android) right
 * under the safe area's top; a 22 x 30 crucifix, then the wordmark at 17 pt (up to 1.5x with
 * large text; above 1.3x only the crucifix is drawn), 10 apart. After the merge, BAR and
 * barMarkFrame can read LOCKUP and lockupMarkFrame directly (the onboarding-motion test holds
 * the numbers equal until then).
 */
export const BAR = {
  left: space.gutter,
  rowIos: size.controlIos,
  rowAndroid: size.controlAndroid,
  markWidth: size.markBar.w,
  markHeight: size.markBar.h,
  word: type.wordmarkBar.size,
  gap: space.close - 2,
  maxScale: 1.5,
  markOnlyAbove: 1.3,
} as const;

/** The crucifix's frame in the tabs' header, in screen points (as lockupMarkFrame has it). */
export function barMarkFrame(insets: { top: number; left: number }, os: string): Box {
  const row = os === "android" ? BAR.rowAndroid : BAR.rowIos;
  return {
    x: insets.left + BAR.left,
    y: insets.top + Math.round((row - BAR.markHeight) / 2),
    width: BAR.markWidth,
    height: BAR.markHeight,
  };
}

export type BarTarget = {
  markCentre: { x: number; y: number };
  markScale: number;
  /** The wordmark's left edge and centre line; null when the header draws only the crucifix. */
  word: { left: number; centreY: number; size: number } | null;
};

export function barTarget(opts: {
  os: string;
  insets: { top: number; left: number };
  fontScale: number;
  heroMarkWidth: number;
}): BarTarget {
  const mark = barMarkFrame(opts.insets, opts.os);
  // The header's row centres the crucifix and the wordmark alike.
  const row = opts.os === "android" ? BAR.rowAndroid : BAR.rowIos;
  const centreY = opts.insets.top + row / 2;
  return {
    markCentre: { x: mark.x + mark.width / 2, y: mark.y + mark.height / 2 },
    markScale: BAR.markWidth / opts.heroMarkWidth,
    word:
      opts.fontScale > BAR.markOnlyAbove
        ? null
        : {
            left: mark.x + mark.width + BAR.gap,
            centreY,
            size: BAR.word * Math.min(opts.fontScale, BAR.maxScale),
          },
  };
}

/**
 * The lockup's last move: from its place on the landing to the header's. Each part moves on
 * its own (the crucifix and the wordmark scale differently), about its own centre.
 */
export function lockupMove(
  mark: Box,
  word: Box,
  heroWordSize: number,
  target: BarTarget,
): {
  mark: { x: number; y: number; scale: number };
  word: { x: number; y: number; scale: number; fade: boolean };
} {
  const markCentre = { x: mark.x + mark.width / 2, y: mark.y + mark.height / 2 };
  const wordCentre = { x: word.x + word.width / 2, y: word.y + word.height / 2 };
  const m = {
    x: target.markCentre.x - markCentre.x,
    y: target.markCentre.y - markCentre.y,
    scale: target.markScale,
  };
  if (!target.word) {
    // The header draws only the crucifix: the wordmark follows it, shrinking, and fades.
    return { mark: m, word: { x: m.x, y: m.y, scale: target.markScale, fade: true } };
  }
  const scale = target.word.size / heroWordSize;
  return {
    mark: m,
    word: {
      x: target.word.left + (word.width * scale) / 2 - wordCentre.x,
      y: target.word.centreY - wordCentre.y,
      scale,
      fade: false,
    },
  };
}
