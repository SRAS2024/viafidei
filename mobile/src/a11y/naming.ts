import type { RefObject } from "react";

import { hush } from "./hush";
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
/**
 * 1.5 round 4, round 2: a page whose heading is still to come (open's `coming`: the Parish tab
 * while its parish's details load) is named on it once it comes, and waits this long at most;
 * then on what stands in for it, and on the heading again when that comes.
 */
export const HEADING_WAIT_MAX_MS = 1500;
/** A heading that came in its stand-in's place is drawn by then (and named). */
export const CAME_DRAWN_MS = 100;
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
   * (HEADING_FOCUS_MS unless said). `coming` (1.5 round 4, round 2): the heading drawn now only
   * stands in for the page's own, which comes in another place (`came`). With nowhere to go back
   * to, the move then waits for it (HEADING_WAIT_MAX_MS at most) and is made on it, as soon as it
   * is drawn and no sooner than `delayMs`: one move, never on the stand-in that goes. What is to
   * be said waits for that move meanwhile, as for any. `cursorGone` (1.5 round 4, round 3): the page
   * came because a box was pressed on the page before it, which went with the screen reader's
   * cursor (Screen `namedAtOnce`); on Android nothing of the app can be stood on while the move
   * waits for the heading (hush.ts), so TalkBack, which has nowhere to be, puts itself on nothing
   * and says nothing meanwhile. In reach again just before the move.
   */
  open: (
    back: RefObject<ViewRef | null> | null,
    heading: RefObject<ViewRef | null>,
    delayMs?: number,
    coming?: boolean,
    cursorGone?: boolean,
  ) => void;
  /** The heading the page was waiting for (open's `coming`) has come in its stand-in's place. */
  came: (heading: RefObject<ViewRef | null>) => void;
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
  /** The first move, waiting for the heading (open's `coming`): its places, and when it was due. */
  let waiting: { targets: Target[]; at: number } | null = null;
  /**
   * The wait ran out with the page not named on its heading (but on the stand-in, or nowhere): the
   * heading is named when it comes.
   */
  let owed = false;
  /** Ends the hush the first move's wait holds (open's `cursorGone`), if one does. */
  let unhush: () => void = nothing;
  const inReach = () => {
    unhush();
    unhush = nothing;
  };

  const move = (targets: Target[], delayMs: number) => {
    due?.cancel();
    // Anywhere else the cursor is put, the heading that came included, is in reach as the move is
    // asked for (CAME_DRAWN_MS at the soonest before it is made).
    if (targets !== waiting?.targets) inReach();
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
          // Its time ran out while the heading was still to come.
          if (waiting?.targets === targets) {
            waiting = null;
            owed = end === "nowhere" || Boolean(heading);
          }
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
    open: (back, heading, delayMs = HEADING_FOCUS_MS, coming = false, cursorGone = false) => {
      inFront = true;
      last = null;
      owed = false;
      // Opened again without having been left: what an earlier opening held ends here.
      inReach();
      const targets = [
        { ref: back, heading: false },
        { ref: heading, heading: true },
      ];
      const waits = coming && !back;
      waiting = waits ? { targets, at: Date.now() + delayMs } : null;
      const ms = waits ? Math.max(delayMs, HEADING_WAIT_MAX_MS) : delayMs;
      move(targets, ms);
      // Out of reach while it waits, and in reach again as soon as the stand-in may be named.
      if (waits && cursorGone) unhush = hush(ms - CAME_DRAWN_MS);
      shown.start();
    },
    came: (heading) => {
      const wait = waiting;
      waiting = null;
      if (!inFront) return;
      if (wait) {
        // Still waiting for it, with nothing else asked for meanwhile: on it once it is drawn.
        if (due?.targets === wait.targets) {
          move(wait.targets, Math.max(wait.at - Date.now(), CAME_DRAWN_MS));
        }
        return;
      }
      if (!owed) return;
      owed = false;
      // The stand-in, named, has gone with the screen reader's place (or nothing was named).
      move([{ ref: heading, heading: true }], CAME_DRAWN_MS);
    },
    leave: () => {
      inFront = false;
      waiting = null;
      inReach();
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
