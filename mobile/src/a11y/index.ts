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
 */
export function useAnnounced(text: string | null, anywhere = false): void {
  const whileShown = use(ScreenFocusContext)?.whileShown;
  const said = useRef<string | null>(null);
  useEffect(() => {
    if (!text) {
      said.current = null;
      return undefined;
    }
    const run = () => (said.current === text ? undefined : say(text, () => (said.current = text)));
    return whileShown && !anywhere ? whileShown(run) : run();
  }, [text, anywhere, whileShown]);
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

/** iOS: a modal window's heading takes VoiceOver this long after it is drawn (the gold card's). */
export const MODAL_HEADING_MS = 120;
/**
 * Android (r4 sac): a modal window's heading takes TalkBack this long after the window is shown
 * (the Modal's onShow). TalkBack says the window's title at once (its first text) and puts its own
 * cursor on the window's first control (a sheet's or the card's Close) some 0.6 to 0.9 s after the
 * window is shown, unless its cursor is in the window already. A move made before TalkBack has
 * looked at the window is undone and the heading said a second time; one made after Close was said
 * cuts it off. Heard on the Pixel with TalkBack 15: at 600 ms (and at 900) the title, then the
 * heading, and nothing else; at 0 ms the heading three times; at 1200 ms "Close, but…".
 */
export const SHOWN_HEADING_MS = 600;

/**
 * Puts the screen reader on a modal window's heading as it opens: on iOS MODAL_HEADING_MS after
 * it is drawn (`when` "drawn"), on Android SHOWN_HEADING_MS after its window is shown (`when`
 * "shown", from the Modal's onShow). Asked at the other moment, it does nothing. Returns a cancel.
 */
export function focusModalHeading(
  heading: RefObject<ViewRef | null>,
  when: "drawn" | "shown",
  os: string = Platform.OS,
): () => void {
  if (os === "ios" && when === "drawn") return moveCursor(() => heading.current, MODAL_HEADING_MS);
  if (os === "android" && when === "shown") {
    return moveCursor(() => heading.current, SHOWN_HEADING_MS);
  }
  return () => undefined;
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
