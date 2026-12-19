import type { RefObject } from "react";

import type { ViewRef } from "./index";
import { createWhileShown, type WhileShown } from "./returnFocus";
import { moveCursor } from "./voice";

/** The heading is focused this long after a page appears (DESIGN-1.1 §9.1-4). */
export const HEADING_FOCUS_MS = 450;
/**
 * 1.5 round 4 (Pixel F8): how soon a page is named that came in another tab because a box was
 * pressed on the page before it (Screen `namedAtOnce`). The screen reader's cursor went with that
 * page, and TalkBack puts its own on the first thing it finds about 300 ms later (the header's
 * Back): named before that, nothing else is stood on before the page's name.
 */
export const NAMED_AT_ONCE_MS = 150;
/** A name that came while the page was shown has been drawn by then. */
const NAME_DRAWN_MS = 250;
/** A page that was named this short a time ago is not named again for the same name. */
const JUST_NAMED_MS = 2000;

/**
 * How one page is named: the screen reader is put on its heading a moment after it has appeared,
 * or on what was pressed when it was left, and what the page has to say (why it could not be
 * loaded, how many were found) comes after that. One move at a time (voice.ts), and a page whose
 * name comes later ("Loading" until then) is named once, by its name.
 */
export type Naming = {
  /** What the page is called now, as its heading is drawn. */
  title: (name: string) => void;
  /**
   * The page is in front: the screen reader is put on `back`, or on the heading, `delayMs` after
   * (HEADING_FOCUS_MS unless said).
   */
  open: (
    back: RefObject<ViewRef | null> | null,
    heading: RefObject<ViewRef | null>,
    delayMs?: number,
  ) => void;
  /** Another page is in front now. */
  leave: () => void;
  inFront: () => boolean;
  /** Puts the screen reader on the heading after `delayMs`, if the page is in front. Returns a cancel. */
  focus: (heading: RefObject<ViewRef | null>, delayMs: number) => () => void;
  /** The page's name has come (its title was a stand-in, "Loading"). */
  named: (heading: RefObject<ViewRef | null>) => void;
  /** Something else is on its way in place of what the page showed: it is named again then. */
  startOver: () => void;
  /** Runs its parts while the page is in front (useAnnounced). */
  whileShown: WhileShown;
};

type Target = { ref: RefObject<ViewRef | null> | null; heading: boolean };

const nothing = () => undefined;

export function createNaming(): Naming {
  const shown = createWhileShown();
  let inFront = false;
  let name = "";
  let due: { targets: Target[]; at: number; cancel: () => void } | null = null;
  /** What the screen reader was put on last: the heading, by this name, or (null) something else. */
  let last: { name: string | null; at: number } | null = null;

  const move = (targets: Target[], delayMs: number) => {
    due?.cancel();
    let on: Target | undefined;
    const mine = {
      targets,
      at: Date.now() + delayMs,
      cancel: moveCursor(
        () => {
          on = targets.find(({ ref }) => ref?.current);
          return on?.ref?.current;
        },
        delayMs,
        (end) => {
          if (due === mine) due = null;
          // Put somewhere else on purpose, it is not taken away for the name either.
          const heading = end === "made" && on?.heading;
          if (end !== "nowhere") last = { name: heading ? name : null, at: Date.now() };
        },
      ),
    };
    due = mine;
    return () => {
      if (due !== mine) return;
      mine.cancel();
      due = null;
    };
  };

  return {
    title: (now) => {
      name = now;
    },
    open: (back, heading, delayMs = HEADING_FOCUS_MS) => {
      inFront = true;
      last = null;
      move(
        [
          { ref: back, heading: false },
          { ref: heading, heading: true },
        ],
        delayMs,
      );
      shown.start();
    },
    leave: () => {
      inFront = false;
      due?.cancel();
      due = null;
      shown.end();
    },
    inFront: () => inFront,
    focus: (ref, delayMs) => (inFront ? move([{ ref, heading: true }], delayMs) : nothing),
    named: (ref) => {
      if (!inFront) return;
      if (due) {
        // The first move is still to come, and says the new name: once that is drawn.
        if (due.at - Date.now() < NAME_DRAWN_MS) move(due.targets, NAME_DRAWN_MS);
        return;
      }
      const said = last && Date.now() - last.at < JUST_NAMED_MS ? last : null;
      // The same name, only just said; or the reader has just been put back where they were.
      if (said && (said.name === null || said.name === name)) return;
      move([{ ref, heading: true }], NAME_DRAWN_MS);
    },
    startOver: () => {
      last = null;
    },
    whileShown: shown.add,
  };
}
