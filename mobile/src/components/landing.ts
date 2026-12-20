import type { RefObject } from "react";

import type { ViewRef } from "@/a11y";

/**
 * 1.5 round 5 repair (lane bell, Pixel r2 F-bellrow on the tablet): a page opened to land the
 * screen reader on one of its cards (Screen `landOn`) first brings that card into the list's view.
 * TalkBack does not take a focus asked for a view out of sight: the card, drawn under the fold
 * (the exact-alarms notice and two cards above it), was never focused, and TalkBack's own focus
 * restore left the reader on Back with the page unnamed. The card is the reader's place only once
 * it is measured inside the view; until then (and if it never is) the page's heading is.
 */

/** How long the page gives its card to come into view before the reader is moved (ms). */
export const LAND_MS = 650;
/** Between two looks at where the card stands (ms). */
const LOOK_MS = 90;
/** The list is asked to move at most this many times for one landing. */
const SCROLLS = 3;

/** A box in the window: its top and height. */
export type Frame = { y: number; height: number };

type Measurable = {
  measureInWindow: (to: (x: number, y: number, width: number, height: number) => void) => void;
};

/**
 * Whether the card stands inside the view: its top in it, and its bottom too (or as much of it as
 * the view can hold, for a card taller than the view).
 */
export function shownIn(card: Frame, view: Frame): boolean {
  if (view.height <= 0 || card.height <= 0) return false;
  const bottom = card.y + Math.min(card.height, view.height);
  return card.y >= view.y - 1 && bottom <= view.y + view.height + 1;
}

/** Measures both boxes in the window; `to` is called once both have answered. */
function measureBoth(a: Measurable, b: Measurable, to: (a: Frame, b: Frame) => void): void {
  let first: Frame | null = null;
  let second: Frame | null = null;
  const done = () => {
    if (first && second) to(first, second);
  };
  try {
    a.measureInWindow((_x, y, _w, height) => {
      first = { y, height };
      done();
    });
    b.measureInWindow((_x, y, _w, height) => {
      second = { y, height };
      done();
    });
  } catch {
    // Measuring can fail while a layout is in flight: the next look tries again.
  }
}

/**
 * Brings `card` into the view (`view()`, the list's scroll view) and returns the reader's place for
 * it: the card once it has been measured inside the view, nothing before (the heading then). `by`
 * scrolls the list by that many points; `toIndex` asks the list for the card's row while the card is
 * not drawn. Looks stop at `stop()` or after `forMs`.
 */
export function bringIntoView({
  card,
  view,
  by,
  toIndex,
  margin,
  forMs = LAND_MS,
}: {
  card: RefObject<ViewRef | null>;
  view: () => Measurable | null | undefined;
  by: (points: number) => void;
  toIndex?: () => void;
  margin: number;
  forMs?: number;
}): { place: RefObject<ViewRef | null>; stop: () => void } {
  let shown: ViewRef | null = null;
  let over = false;
  let scrolls = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const started = Date.now();
  const again = () => {
    if (!over && Date.now() - started < forMs) timer = setTimeout(look, LOOK_MS);
  };
  const look = () => {
    timer = null;
    if (over) return;
    const node = card.current;
    const box = view();
    if (!node || !box) {
      // Not drawn yet (a row far down the list): the list is asked for it.
      if (!node && toIndex && scrolls < SCROLLS) {
        scrolls++;
        try {
          toIndex();
        } catch {
          // Not laid out far enough yet: the next look asks again.
        }
      }
      again();
      return;
    }
    measureBoth(node as unknown as Measurable, box, (at, frame) => {
      if (over || card.current !== node) return;
      // Looked at again until the move: a notice drawn late above it can push it out again.
      if (shownIn(at, frame)) {
        shown = node;
        again();
        return;
      }
      shown = null;
      if (scrolls < SCROLLS) {
        scrolls++;
        by(at.y - frame.y - margin);
      }
      again();
    });
  };
  timer = setTimeout(look, 0);
  return {
    place: {
      get current() {
        return shown && card.current === shown ? shown : null;
      },
      set current(_v: ViewRef | null) {
        // Read only: the card is its own place once it is in view.
      },
    },
    stop: () => {
      over = true;
      if (timer) clearTimeout(timer);
      timer = null;
    },
  };
}
