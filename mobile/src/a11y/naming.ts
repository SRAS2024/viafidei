import type { RefObject } from "react";

import { whenHeard } from "./heard";
import { endHandedHush, hush } from "./hush";
import type { ViewRef } from "./index";
import { afterPrayer, prayerSoundingNow } from "./prayerQuiet";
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
 * Round 8, lane quiet (iOS should-fix-1, Android A2): a page's name that comes this long after
 * the page came in front came by itself (Via Fidei silent, its first answer failed after about
 * 46 s: "Not saved on this device"), not as the member opened it (an answer comes within about
 * 2 s, offline too). While a prayer is said aloud such a name is drawn only: the screen reader is
 * not moved to it (it would say it over the prayer), nor later: the heading is the same element,
 * where the reader may still stand, and what the page says of it is said once the prayer pauses
 * or ends (LoadProblem, useAnnounced's `holdForPrayer`).
 */
export const NAMED_BY_ITSELF_MS = 8000;
/**
 * 1.5.1 round 2 (device F3, both platforms): a page held over a prayer (open's `byItself`) is
 * named once Pray along's own word as the prayer pauses or ends ("Paused.", "Finished.",
 * "Stopped.", said by the app's root a moment after) has been said and heard: that word first,
 * then the page's name, then what the page says.
 */
export const PRAYER_WORD_MS = 250;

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
   * and says nothing meanwhile. In reach again just before the move. `settling` (1.5 round 6):
   * what the page shows may still give way at once to another page in its place (the Parish
   * tab's site, whose first page may fail at once: the card comes, and is named). With nowhere to
   * go back to, the move waits for it to settle (`settled`) as it waits for a heading that is
   * coming, HEADING_WAIT_MAX_MS at most: a page that goes before that is never named, so its name
   * is never begun only to be cut off by the next page's.
   *
   * `byItself` (1.5.1, lane parish): the page came in front by itself, not as the member opened
   * it (My Parish's card, in the place of a site that failed while nobody touched the tab). While
   * a prayer is said aloud it is drawn only: nothing is said and the screen reader is not moved.
   * Once the prayer pauses or ends it is named once (the same move, `delayMs` later) if it is still
   * in front; a page that was left meanwhile is never named for it, and a page named meanwhile
   * (focus) is not named again. With no prayer said aloud, it is named as any page is. Round 2
   * (F3): Pray along's own word comes first (PRAYER_WORD_MS), and what the page says waits for
   * its name.
   */
  open: (
    back: RefObject<ViewRef | null> | null,
    heading: RefObject<ViewRef | null>,
    delayMs?: number,
    coming?: boolean,
    cursorGone?: boolean,
    settling?: boolean,
    byItself?: boolean,
  ) => void;
  /** The heading the page was waiting for (open's `coming`) has come in its stand-in's place. */
  came: (heading: RefObject<ViewRef | null>) => void;
  /** What the page shows has settled (open's `settling`): it stays, and is named. */
  settled: () => void;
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
  /** When the page came in front last (open). */
  let openedAt = 0;
  let name = "";
  let due: { targets: Target[]; at: number; cancel: () => void } | null = null;
  /** What the screen reader was put on last: the heading, by this name, or (null) something else. */
  let last: { name: string | null; at: number } | null = null;
  /**
   * The first move, waiting for the heading (open's `coming`) or for what the page shows to
   * settle (open's `settling`): its places, when it was due, and what it still waits for.
   */
  let waiting: { targets: Target[]; at: number; coming: boolean; settling: boolean } | null = null;
  /** What the page shows has not settled yet (open's `settling`, until `settled`). */
  let unsettled = false;
  /**
   * The wait ran out with the page not named on its heading (but on the stand-in, or nowhere): the
   * heading is named when it comes.
   */
  let owed = false;
  /** 1.5.1: the first move, held while a prayer is said aloud (open's `byItself`): its cancel. */
  let held: (() => void) | null = null;
  /** Round 2 (F3): what the page says waits for its name, held at the prayer's end. */
  let wordsWait = false;
  /** Ends the hold; what the page says comes again with `restart`, if the page is in front. */
  const unhold = (restart: boolean) => {
    held?.();
    held = null;
    if (!wordsWait) return;
    wordsWait = false;
    if (restart && inFront) shown.start();
  };
  /** Ends the hush the first move's wait holds (open's `cursorGone`), if one does. */
  let unhush: () => void = nothing;
  const inReach = () => {
    unhush();
    unhush = nothing;
  };

  const move = (targets: Target[], delayMs: number) => {
    // 1.5.1: the page is named now (by what the member did meanwhile): not again after the prayer.
    unhold(true);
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
          // Its time ran out while it waited: the heading is owed a name if it was still to come.
          if (waiting?.targets === targets) {
            const stoodIn = waiting.coming;
            waiting = null;
            owed = stoodIn && (end === "nowhere" || Boolean(heading));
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

  /**
   * What the first move waited for is here: made as soon as the heading is drawn, and never
   * sooner than it was due, with nothing else asked for meanwhile.
   */
  const release = (wait: NonNullable<typeof waiting>) => {
    waiting = null;
    if (due?.targets === wait.targets) {
      move(wait.targets, Math.max(wait.at - Date.now(), CAME_DRAWN_MS));
    }
  };

  return {
    title: (now) => {
      name = now;
    },
    open: (
      back,
      heading,
      delayMs = HEADING_FOCUS_MS,
      coming = false,
      cursorGone = false,
      settling = false,
      byItself = false,
    ) => {
      inFront = true;
      openedAt = Date.now();
      last = null;
      owed = false;
      unsettled = settling;
      // Opened again without having been left: what an earlier opening held ends here.
      inReach();
      unhold(false);
      const targets = [
        { ref: back, heading: false },
        { ref: heading, heading: true },
      ];
      if (byItself && prayerSoundingNow()) {
        // 1.5.1: came by itself over a prayer: drawn only, named once the prayer pauses or ends.
        waiting = null;
        due?.cancel();
        due = null;
        endHandedHush(0);
        let gone = false;
        let soon: ReturnType<typeof setTimeout> | null = null;
        const stop = afterPrayer(
          () => {
            // Round 2 (F3): Pray along's own word first; what the page says waits for its name.
            shown.end();
            wordsWait = true;
            soon = setTimeout(() => {
              soon = null;
              void whenHeard().then(() => {
                if (gone) return;
                held = null;
                wordsWait = false;
                move(targets, delayMs);
                shown.start();
              });
            }, PRAYER_WORD_MS);
          },
          () => inFront,
        );
        held = () => {
          gone = true;
          stop();
          if (soon) clearTimeout(soon);
        };
        shown.start();
        return;
      }
      const waits = (coming || settling) && !back;
      waiting = waits ? { targets, at: Date.now() + delayMs, coming, settling } : null;
      const ms = waits ? Math.max(delayMs, HEADING_WAIT_MAX_MS) : delayMs;
      move(targets, ms);
      // Out of reach while it waits, and in reach again as soon as the stand-in may be named.
      if (waits && cursorGone) unhush = hush(ms - CAME_DRAWN_MS);
      // 1.5 round 7: a hold the press that brought it took (Set as my parish, hush.ts) ends
      // under this page's own, or just before its first move.
      endHandedHush(waits && cursorGone ? 0 : ms - CAME_DRAWN_MS);
      shown.start();
    },
    came: (heading) => {
      const wait = waiting;
      if (!inFront) {
        waiting = null;
        return;
      }
      if (wait) {
        // Still waiting for it: on it once it is drawn, unless the page has still to settle.
        wait.coming = false;
        if (!wait.settling) release(wait);
        return;
      }
      if (!owed) return;
      owed = false;
      // The stand-in, named, has gone with the screen reader's place (or nothing was named).
      const targets = [{ ref: heading, heading: true }];
      if (!unsettled) {
        move(targets, CAME_DRAWN_MS);
        return;
      }
      // What the page shows may still give way (round 6): this name waits for that too.
      waiting = { targets, at: Date.now() + CAME_DRAWN_MS, coming: false, settling: true };
      move(targets, HEADING_WAIT_MAX_MS);
    },
    settled: () => {
      unsettled = false;
      const wait = waiting;
      if (!wait || !inFront) return;
      wait.settling = false;
      if (!wait.coming) release(wait);
    },
    leave: () => {
      inFront = false;
      waiting = null;
      unsettled = false;
      inReach();
      unhold(false);
      due?.cancel();
      due = null;
      shown.end();
    },
    inFront: () => inFront,
    focus: (ref, delayMs) => (inFront ? move([{ ref, heading: true }], delayMs) : nothing),
    named: (ref) => {
      if (!inFront) return;
      // 1.5.1: held over a prayer (open's `byItself`): that move says the name it has by then.
      if (held) return;
      if (due) {
        // The first move is still to come, and says the new name: once that is drawn.
        if (due.at - Date.now() < NAME_DRAWN_MS) move(due.targets, NAME_DRAWN_MS);
        return;
      }
      // Round 8: it came by itself, while a prayer is said aloud: drawn only (NAMED_BY_ITSELF_MS).
      if (prayerSoundingNow() && Date.now() - openedAt >= NAMED_BY_ITSELF_MS) return;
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
