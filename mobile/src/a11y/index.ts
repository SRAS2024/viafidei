import { useEffect, useState, type ComponentRef, type RefObject } from "react";
import { AccessibilityInfo, Platform, type View } from "react-native";

export type ViewRef = ComponentRef<typeof View>;

/**
 * Says `text` with VoiceOver / TalkBack. On iOS the message waits for the current speech
 * (queue), so a screen's name is never cut off by a status message.
 */
export function announce(text: string): void {
  if (!text) return;
  if (Platform.OS === "ios" && "announceForAccessibilityWithOptions" in AccessibilityInfo) {
    AccessibilityInfo.announceForAccessibilityWithOptions(text, { queue: true });
  } else {
    AccessibilityInfo.announceForAccessibility(text);
  }
}

/** Says `text` after a screen closes, so the screen reader names the new screen first. */
export function announceAfterClosing(text: string, delayMs = 750): () => void {
  const id = setTimeout(() => announce(text), delayMs);
  return () => clearTimeout(id);
}

/**
 * Says `text` (null: nothing) when it comes to stand on the page: after the page has been named,
 * since the move to its heading cuts off what is being said, and not at all when it is gone
 * again at once. Not together with a `live` notice, which says itself as it appears.
 */
export function useAnnounced(text: string | null): void {
  useEffect(() => (text ? announceAfterClosing(text) : undefined), [text]);
}

/** Moves the screen-reader cursor to `ref` (after the screen has settled). */
export function focusScreenReaderOn(ref: RefObject<ViewRef | null>, delayMs = 400): () => void {
  const id = setTimeout(() => {
    const node = ref.current;
    if (node) AccessibilityInfo.sendAccessibilityEvent(node, "focus");
  }, delayMs);
  return () => clearTimeout(id);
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

/**
 * Pure and tested: two things said one after the other, each its own sentence. A full stop comes
 * between them only where the first has no mark of its own at its end (a screen reader says a
 * second one: "dot").
 */
export function spokenTogether(first: string, second: string | null | undefined): string {
  if (!second) return first;
  if (/[。！？][”’」』）]*$/u.test(first)) return `${first}${second}`;
  if (/[.!?…:][\s»”’"')\]]*$/u.test(first)) return `${first} ${second}`;
  return /\p{Script=Han}$/u.test(first) ? `${first}。${second}` : `${first}. ${second}`;
}

export { useA11yFlag, useA11yFlags, startA11yFlags, resetA11yFlags, type A11yFlags } from "./flags";
export { loadingA11y, stateInWords } from "./state";
export {
  ScreenFocusContext,
  RETURN_WINDOW_MS,
  returnTargetOnLeave,
  type PressNote,
  type ScreenFocus,
} from "./returnFocus";
