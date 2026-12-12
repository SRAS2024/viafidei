import { use, useEffect, useState, type ComponentRef, type RefObject } from "react";
import { AccessibilityInfo, Platform, type View } from "react-native";

import { sayOnceNamed } from "./naming";
import { ScreenFocusContext } from "./returnFocus";

export type ViewRef = ComponentRef<typeof View>;

/** Long enough for the page that comes to be named first (HEADING_FOCUS_MS, then its name). */
const AFTER_CLOSING_MS = 750;

/**
 * Says `text` after a screen, a question or a sheet has closed: the screen reader goes back to what
 * is behind it first, and a page that is being named is named whole. Returns a cancel.
 */
export function announceAfterClosing(text: string, delayMs = AFTER_CLOSING_MS): () => void {
  return later(() => sayOnceNamed(text), delayMs);
}

/** Runs `say` after `delayMs`. Returns one cancel for the waiting and for what it says. */
function later(say: () => () => void, delayMs: number): () => void {
  let unsay: (() => void) | undefined;
  const id = setTimeout(() => (unsay = say()), delayMs);
  return () => {
    clearTimeout(id);
    unsay?.();
  };
}

/**
 * Says `text` (null: nothing) as it comes to stand on the page, whole and once. The move of the
 * screen reader to a page's heading cuts off what is being said, so what comes while the page is
 * being named waits until it has been (ScreenFocus.say), and is not said when it has gone by then.
 */
export function useSaid(text: string | null): void {
  const say = use(ScreenFocusContext)?.say ?? sayOnceNamed;
  useEffect(() => (text ? say(text) : undefined), [say, text]);
}

/**
 * As useSaid, a moment later: for what comes to stand on the page with the answer to a press, whose
 * own words come first, and which may be gone again at once. Not together with a `live` notice,
 * which says itself as it appears.
 */
export function useAnnounced(text: string | null): void {
  const say = use(ScreenFocusContext)?.say ?? sayOnceNamed;
  useEffect(() => (text ? later(() => say(text), AFTER_CLOSING_MS) : undefined), [say, text]);
}

/** Moves the screen-reader cursor to `ref` (after the screen has settled). */
export function focusScreenReaderOn(ref: RefObject<ViewRef | null>, delayMs = 400): () => void {
  const id = setTimeout(() => {
    const node = ref.current;
    if (node) AccessibilityInfo.sendAccessibilityEvent(node, "focus");
  }, delayMs);
  return () => clearTimeout(id);
}

/** A sheet has faded away by then, and VoiceOver has looked about on the page behind it. */
const SHEET_CLOSED_MS = 650;

/**
 * Puts the screen reader back on the field that opened a sheet, as the sheet closes: the field
 * says what was chosen, so nothing is announced besides. On iOS only: TalkBack goes back by itself
 * as the sheet's window closes, and asked to as well, it cuts its own sentence short and says it
 * a second time. Returns a cancel.
 */
export function focusAfterSheet(field: RefObject<ViewRef | null>): () => void {
  return Platform.OS === "ios" ? focusScreenReaderOn(field, SHEET_CLOSED_MS) : () => undefined;
}

function useAccessibilityFlag(
  read: () => Promise<boolean>,
  event: "reduceMotionChanged" | "screenReaderChanged" | "boldTextChanged",
): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let live = true;
    read()
      .then((v) => live && setOn(v))
      .catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener(event, (v: boolean) => setOn(v));
    return () => {
      live = false;
      sub.remove();
    };
  }, [read, event]);
  return on;
}

const readReduceMotion = () => AccessibilityInfo.isReduceMotionEnabled();
const readScreenReader = () => AccessibilityInfo.isScreenReaderEnabled();

/** True while the phone asks for reduced motion: animations are skipped, not shortened. */
export function useReduceMotion(): boolean {
  return useAccessibilityFlag(readReduceMotion, "reduceMotionChanged");
}

export function useScreenReaderOn(): boolean {
  return useAccessibilityFlag(readScreenReader, "screenReaderChanged");
}

export { useA11yFlag, useA11yFlags, startA11yFlags, resetA11yFlags, type A11yFlags } from "./flags";
export { createNaming, HEADING_FOCUS_MS, type Naming } from "./naming";
export { loadingA11y, stateInWords } from "./state";
export { announce } from "./voice";
export { spoken, spokenTogether } from "./words";
export {
  ScreenFocusContext,
  RETURN_WINDOW_MS,
  returnTargetOnLeave,
  type PressNote,
  type ScreenFocus,
} from "./returnFocus";
