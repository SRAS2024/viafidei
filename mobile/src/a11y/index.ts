import {
  use,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentRef,
  type RefObject,
} from "react";
import { AccessibilityInfo, type View } from "react-native";

import { pageInFront, ScreenFocusContext } from "./returnFocus";
import { moveCursor, say } from "./voice";

export type ViewRef = ComponentRef<typeof View>;

/**
 * Says `text` with VoiceOver / TalkBack, behind what is being said, and never while the screen
 * reader is about to be moved (voice.ts): the name of a page and the message are both heard whole.
 */
export function announce(text: string): void {
  say(text);
}

/**
 * Says `text`, what came of what the member did, after a screen closes, so the screen reader names
 * the new screen first; what that one says of itself (useAnnounced) comes after it. Returns a
 * cancel.
 */
export function announceAfterClosing(text: string, delayMs = 750): () => void {
  let cancel: () => void;
  const id = setTimeout(() => {
    cancel = say(text, undefined, true);
  }, delayMs);
  cancel = () => clearTimeout(id);
  return () => cancel();
}

/**
 * Says `text` (null: nothing) once, when it comes to stand on the page: as soon as the page is
 * the one in front (the tabs are drawn before they are opened) and has been named, and not at all
 * when it is gone again by then. `anywhere`: the answer to what the member asked for on the page
 * is said wherever they are by then.
 */
export function useAnnounced(text: string | null, anywhere = false): void {
  const whileShown = use(ScreenFocusContext)?.whileShown;
  const said = useRef<string | null>(null);
  useEffect(() => {
    if (!text) {
      said.current = null;
      return undefined;
    }
    const run = () =>
      said.current === text
        ? undefined
        : say(text, () => {
            said.current = text;
          });
    return whileShown && !anywhere ? whileShown(run) : run();
  }, [text, anywhere, whileShown]);
}

/** Whether the page this stands on is the one in front: asked when an answer comes to it. */
export function useInFront(): () => boolean {
  const page = use(ScreenFocusContext);
  return useCallback(() => !page || pageInFront() === page, [page]);
}

/** Moves the screen-reader cursor to `ref` (after the screen has settled). */
export function focusScreenReaderOn(ref: RefObject<ViewRef | null>, delayMs = 400): () => void {
  return moveCursor(() => ref.current, delayMs);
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

/** Drawn separators made speakable: a middle dot reads as a comma. */
export function spoken(text: string): string {
  return text
    .replace(/\s*[·•|]\s*/g, ", ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export { moveCursor } from "./voice";
export { useA11yFlag, useA11yFlags, startA11yFlags, resetA11yFlags, type A11yFlags } from "./flags";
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
