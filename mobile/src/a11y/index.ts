import { use, useEffect, useRef, useState, type ComponentRef, type RefObject } from "react";
import { AccessibilityInfo, Platform, type View } from "react-native";

import { ScreenFocusContext } from "./returnFocus";
import { moveCursor, say } from "./voice";

export type ViewRef = ComponentRef<typeof View>;

/**
 * Says `text` with VoiceOver / TalkBack, behind what is being said, and never while the screen
 * reader is about to be moved (voice.ts): the name of a page and the message are both heard whole.
 */
export function announce(text: string): void {
  say(text);
}

/** Long enough for the page that comes to be named first (HEADING_FOCUS_MS, then its name). */
const AFTER_CLOSING_MS = 750;

/**
 * Says `text`, what came of what the member did, after a screen, a question or a sheet has
 * closed: the screen reader goes back to what is behind it first, and a page that is being named
 * is named whole. What that page says of itself (useAnnounced) comes after it. Returns a cancel.
 */
export function announceAfterClosing(text: string, delayMs = AFTER_CLOSING_MS): () => void {
  let cancel: () => void;
  const id = setTimeout(() => (cancel = say(text, undefined, true)), delayMs);
  cancel = () => clearTimeout(id);
  return () => cancel();
}

/**
 * Says `text` (null: nothing) once, as it comes to stand on the page: when the page is the one in
 * front (the tabs are drawn before they are opened) and has been named, and not at all when it is
 * gone again by then. `anywhere`: the answer to what the member asked for on the page is said
 * wherever they are by then.
 *
 * Round 4: `key` is what makes it new, when that is not its words: words that change only because
 * the phone went offline or came back ("You're offline" or "Via Fidei isn't answering") are drawn
 * anew and not said again. It says the words as they are when it is said. `onSay` is told as they
 * are given to the screen reader.
 */
export function useAnnounced(
  text: string | null,
  anywhere = false,
  { key, onSay }: { key?: string; onSay?: (text: string) => void } = {},
): void {
  const whileShown = use(ScreenFocusContext)?.whileShown;
  const said = useRef<string | null>(null);
  const latest = useRef({ text, onSay });
  useEffect(() => {
    latest.current = { text, onSay };
  });
  const now = text ? (key ?? text) : null;
  useEffect(() => {
    if (!now) {
      said.current = null;
      return undefined;
    }
    const run = () => {
      const words = latest.current.text;
      if (said.current === now || !words) return undefined;
      latest.current.onSay?.(words);
      return say(words, () => (said.current = now));
    };
    return whileShown && !anywhere ? whileShown(run) : run();
  }, [now, anywhere, whileShown]);
}

const always = () => true;

/** Whether the page this stands on is the one in front: asked when an answer comes to it. */
export function useInFront(): () => boolean {
  return use(ScreenFocusContext)?.inFront ?? always;
}

/** Moves the screen-reader cursor to `ref` (after the screen has settled). Returns a cancel. */
export function focusScreenReaderOn(ref: RefObject<ViewRef | null>, delayMs = 400): () => void {
  return moveCursor(() => ref.current, delayMs);
}

/** A sheet has faded away by then, and the screen reader has looked about on the page behind it. */
const SHEET_CLOSED_MS = 650;

/**
 * Puts the screen reader back on the field that opened a sheet, as the sheet closes: the field
 * says what was chosen, so nothing is announced besides, and what else there is to say comes after
 * it. On Android it only waits: TalkBack goes back by itself as the sheet's window closes, and
 * asked to as well, it cuts its own sentence short and says it a second time. Returns a cancel.
 */
export function focusAfterSheet(field: RefObject<ViewRef | null>): () => void {
  return Platform.OS === "ios"
    ? focusScreenReaderOn(field, SHEET_CLOSED_MS)
    : moveCursor(() => null, SHEET_CLOSED_MS + 300);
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
export { mainLanguage } from "./language";
export { createNaming, HEADING_FOCUS_MS, type Naming } from "./naming";
export { loadingA11y, stateInWords } from "./state";
export { useSpokenLanguage, useVoiceFor } from "./useLanguage";
export { moveCursor } from "./voice";
export { spoken, spokenTogether } from "./words";
export {
  comesToFront,
  createWhileShown,
  pageInFront,
  ScreenFocusContext,
  RETURN_WINDOW_MS,
  returnTargetOnLeave,
  type PressNote,
  type ScreenFocus,
} from "./returnFocus";
