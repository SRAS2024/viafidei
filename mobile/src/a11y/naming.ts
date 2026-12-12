import type { RefObject } from "react";
import { AccessibilityInfo } from "react-native";

import type { ViewRef } from "./index";
import { announce } from "./voice";
import { spokenTogether } from "./words";

/** The heading is focused this long after a page appears (DESIGN-1.1 §9.1-4). */
export const HEADING_FOCUS_MS = 450;
/** A name that came while the page was shown has been drawn by then. */
const NAME_DRAWN_MS = 250;
/** What is said next waits this long after the move: the name has begun by then. */
const NAME_BEGINS_MS = 300;
/** A page that was named this short a time ago is not named again for the same name. */
const JUST_NAMED_MS = 2000;

/**
 * A page is named before anything else is said on it. The screen reader is put on the heading a
 * moment after the page has appeared, and such a move cuts off whatever is being said. So there is
 * one move at a time, and what there is to say meanwhile (why the page could not be loaded, how
 * many were found, what was saved on the page that closed) waits for it: the heading first, whole,
 * then the rest, whole, each once.
 */
export type Naming = {
  /** What the page is called now, as its heading is drawn. */
  title: (name: string) => void;
  /** The page is in front: the screen reader is put on `back`, or on the heading. */
  open: (back: RefObject<ViewRef | null> | null, heading: RefObject<ViewRef | null>) => void;
  /** Another page is in front now. */
  leave: () => void;
  inFront: () => boolean;
  /** Puts the screen reader on the heading after `delayMs`, if the page is in front. Returns a cancel. */
  focus: (heading: RefObject<ViewRef | null>, delayMs: number) => () => void;
  /** The page's name has come (its title was a stand-in, "Loading"). */
  named: (heading: RefObject<ViewRef | null>) => void;
  /** Something else is on its way in place of what the page showed: it is named again then. */
  startOver: () => void;
  /**
   * Says `text` as soon as the page has been named. Returns a cancel, for what has gone by then.
   * What comes when the page is no longer in front (a form is answered while the member is in
   * another tab) is said there.
   */
  say: (text: string) => () => void;
};

type Page = { free: boolean };
type Target = { ref: RefObject<ViewRef | null> | null; heading: boolean };

/** The page in front; it is free once it has been named and nothing is being moved on it. */
let front: Page | null = null;
/** What is still to be said, in order: on this page, or (null) on whichever is in front. */
const waiting = new Set<{ text: string; on: Page | null }>();

const nothing = () => undefined;

function wait(text: string, on: Page | null): () => void {
  const mine = { text, on };
  waiting.add(mine);
  return () => void waiting.delete(mine);
}

/** Says `text` once the page in front has been named: at once when it has. Returns a cancel. */
export function sayOnceNamed(text: string): () => void {
  if (front && !front.free) return wait(text, null);
  announce(text);
  return nothing;
}

export function createNaming(): Naming {
  const me: Page = { free: false };
  let opened = false;
  let name = "";
  let due: { targets: Target[]; at: number; id: ReturnType<typeof setTimeout> } | null = null;
  let freeing: ReturnType<typeof setTimeout> | undefined;
  /** What the screen reader was put on last: the heading, by this name, or (null) something else. */
  let last: { name: string | null; at: number } | null = null;

  const land = () => {
    const targets = due?.targets ?? [];
    due = null;
    for (const { ref, heading } of targets) {
      const node = ref?.current;
      if (!node) continue;
      AccessibilityInfo.sendAccessibilityEvent(node, "focus");
      last = { name: heading ? name : null, at: Date.now() };
      return;
    }
  };
  const release = () => {
    me.free = true;
    const now = [...waiting].filter((w) => w.on === me || w.on === null);
    now.forEach((w) => waiting.delete(w));
    // In one: on Android a second announcement can cut off the first.
    if (now.length) announce(now.map((w) => w.text).reduce(spokenTogether));
  };
  const move = (targets: Target[], delayMs: number) => {
    if (due) clearTimeout(due.id);
    clearTimeout(freeing);
    me.free = false;
    const mine = { targets, at: Date.now() + delayMs, id: setTimeout(land, delayMs) };
    due = mine;
    freeing = setTimeout(release, delayMs + NAME_BEGINS_MS);
    return () => {
      if (due !== mine) return;
      clearTimeout(mine.id);
      due = null;
    };
  };

  return {
    title: (now) => {
      name = now;
    },
    open: (back, heading) => {
      front = me;
      opened = true;
      last = null;
      move(
        [
          { ref: back, heading: false },
          { ref: heading, heading: true },
        ],
        HEADING_FOCUS_MS,
      );
    },
    leave: () => {
      // The page that comes may be in front already.
      if (front === me) front = null;
      me.free = false;
      if (due) clearTimeout(due.id);
      due = null;
      clearTimeout(freeing);
    },
    inFront: () => front === me,
    focus: (ref, delayMs) => (front === me ? move([{ ref, heading: true }], delayMs) : nothing),
    named: (ref) => {
      if (front !== me) return;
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
    say: (text) => {
      if (opened && front !== me) return sayOnceNamed(text);
      if (!me.free) return wait(text, me);
      announce(text);
      return nothing;
    },
  };
}
