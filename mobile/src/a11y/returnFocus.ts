import { createContext, type RefObject } from "react";

import type { ViewRef } from "./index";

/**
 * "Back returns focus to what was pressed" (DESIGN-1.1 §9.1-4). Every Focusable notes itself
 * with the screen that holds it when it is pressed; when that screen is left within a second
 * of the press (the press opened the next page), the screen keeps the element, and when the
 * screen is shown again (Back, a modal closing) the screen reader lands on that element
 * instead of the heading, so a person working down a list never starts again from the top.
 */
export type PressNote = { ref: RefObject<ViewRef | null>; at: number };

export type ScreenFocus = {
  /** A Focusable inside the screen was pressed. */
  notePress: (ref: RefObject<ViewRef | null>) => void;
  /**
   * The last press is what opens the page that comes now, however long ago it was: the server
   * was asked first, or an alert stood in between. Back then returns to the pressed element, or
   * to `ref` when that one may have gone by then.
   */
  keepPress?: (ref?: RefObject<ViewRef | null>) => void;
  /**
   * Puts the screen reader on the screen's heading (after `delayMs`), as after a navigation:
   * for a redraw that removes the focused element (Log out, Delete account). Returns a cancel.
   */
  focusHeading: (delayMs?: number) => () => void;
  /** Runs its part while the page is in front; always the same function. (Not on the landing.) */
  whileShown?: WhileShown;
  /** Whether the page is the one in front now (no other page over it). */
  inFront?: () => boolean;
};

type Ending = void | (() => void);

/**
 * Runs `run` while the page is the one in front: now, or once it is. What it gives back runs when
 * the page is left. Returns a cancel.
 */
export type WhileShown = (run: () => Ending) => () => void;

/** What the parts of a page do while it is in front: `start` and `end` are the page's own. */
export function createWhileShown() {
  const all = new Set<{ run: () => Ending; end: Ending }>();
  let inFront = false;
  const add: WhileShown = (run) => {
    const part = { run, end: inFront ? run() : undefined };
    all.add(part);
    return () => {
      all.delete(part);
      part.end?.();
    };
  };
  return {
    add,
    start: () => {
      inFront = true;
      for (const part of all) part.end = part.run();
    },
    end: () => {
      inFront = false;
      for (const part of all) {
        part.end?.();
        part.end = undefined;
      }
    },
  };
}

export const ScreenFocusContext = createContext<ScreenFocus | null>(null);

let front: ScreenFocus | null = null;

/** Said by each page as it comes to the front; what it gets back is for when it leaves. */
export function comesToFront(page: ScreenFocus): () => void {
  front = page;
  return () => {
    if (front === page) front = null;
  };
}

/** The page in front now, for what is drawn outside of every page (the Now praying bar). */
export const pageInFront = (): ScreenFocus | null => front;

/** A press this long (or less) before the screen is left is what opened the next screen. */
export const RETURN_WINDOW_MS = 1000;

/** Pure and tested: the element to return to when a screen left at `leftAt` comes back. */
export function returnTargetOnLeave(
  last: PressNote | null,
  leftAt: number,
): RefObject<ViewRef | null> | null {
  if (!last) return null;
  const since = leftAt - last.at;
  return since >= 0 && since <= RETURN_WINDOW_MS ? last.ref : null;
}
