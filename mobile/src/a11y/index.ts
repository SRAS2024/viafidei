import { use, useEffect, useRef, useState, type ComponentRef, type RefObject } from "react";
import { AccessibilityInfo, Platform, type View } from "react-native";

import { beingSaid, whenHeard } from "./heard";
import { hush } from "./hush";
import { CAME_DRAWN_MS } from "./naming";
import { usePrayerSounding } from "./prayerQuiet";
import { ScreenFocusContext } from "./returnFocus";
import { moveCursor, say, stopReadingAt } from "./voice";

export type ViewRef = ComponentRef<typeof View>;

/**
 * Says `text` with VoiceOver / TalkBack, behind what is being said, and never while the screen
 * reader is about to be moved (voice.ts): the name of a page and the message are both heard whole.
 */
export function announce(text: string): void {
  say(text);
}

const always = () => true;

/** Long enough for the page that comes to be named first (HEADING_FOCUS_MS, then its name). */
export const AFTER_CLOSING_MS = 750;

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
 *
 * Round 5, lane offline: while `quiet`, what would be said now is taken as said and is not said
 * (the app's one offline line tells it on that page): it is not said later for the same key either,
 * when `quiet` has ended (the network back, its words those of Via Fidei not answering).
 *
 * Round 8, lane quiet: `holdForPrayer`, for words that come by themselves (an answer that came
 * late, the network back): while a prayer is said aloud (prayerQuiet.ts) they are drawn and not
 * said, nor taken as said. When the prayer pauses or ends they are said once if they still stand
 * on the page in front; on a page that is no longer in front by then they are dropped (taken as
 * said).
 */
export function useAnnounced(
  text: string | null,
  anywhere = false,
  {
    key,
    onSay,
    quiet = false,
    holdForPrayer = false,
  }: {
    key?: string;
    onSay?: (text: string) => void;
    quiet?: boolean;
    holdForPrayer?: boolean;
  } = {},
): void {
  const focus = use(ScreenFocusContext);
  const whileShown = focus?.whileShown;
  const inFront = focus?.inFront ?? always;
  const said = useRef<string | null>(null);
  const latest = useRef({ text, onSay, quiet });
  useEffect(() => {
    latest.current = { text, onSay, quiet };
  });
  const now = text ? (key ?? text) : null;
  const sounding = usePrayerSounding((s) => s.sounding);
  const held = holdForPrayer && sounding;
  /** What came to stand on the page in front while a prayer was said aloud. */
  const owed = useRef<string | null>(null);
  useEffect(() => {
    if (!now) {
      said.current = null;
      owed.current = null;
      return undefined;
    }
    if (held) {
      const wait = () => {
        if (said.current !== now) owed.current = now;
      };
      return whileShown && !anywhere ? whileShown(wait) : wait();
    }
    // The prayer has paused or ended: what it held is said only on the page still in front.
    if (owed.current === now && !inFront()) said.current = now;
    owed.current = null;
    const run = () => {
      const words = latest.current.text;
      if (said.current === now || !words) return undefined;
      if (latest.current.quiet) {
        said.current = now;
        return undefined;
      }
      latest.current.onSay?.(words);
      return say(words, () => (said.current = now));
    };
    return whileShown && !anywhere ? whileShown(run) : run();
  }, [now, anywhere, whileShown, held, inFront]);
}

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
 * Puts VoiceOver on a modal window's heading MODAL_HEADING_MS after the window is drawn. Returns
 * a cancel.
 *
 * Android: nothing (r4 sac, round 2). TalkBack says the window's title, its first text, then
 * starts by itself on the first thing in the window that does not say that title (heard on the
 * Pixel, TalkBack 15, round 3). The gold card's title is the sacrament's name, so TalkBack starts
 * on its X, the first by place; a sheet's title is one TalkBack does not hear (Sheet.tsx,
 * SILENT_WINDOW_TITLE), so it starts on the sheet's heading. A move to the heading after
 * TalkBack's own choice, made at any fixed time, cut "Close" off at faster speech (two and three
 * times the speed) and named the window twice.
 */
export function focusModalHeading(
  heading: RefObject<ViewRef | null>,
  os: string = Platform.OS,
): () => void {
  return os === "ios" ? moveCursor(() => heading.current, MODAL_HEADING_MS) : () => undefined;
}

/**
 * Android (r4 sac, round 2): call it as a modal window closes with Back (the Modal's
 * onRequestClose: Android's Back or Escape key, or TalkBack's Back gesture), with the window's
 * Close. TalkBack is told Close has the focus and says "Close" at once, which stops whatever it was
 * reading in the window. A key does not stop TalkBack as a touch does: it read the closed card's
 * description on to its end (some 20 s) before it said the page behind. TalkBack then says the
 * page and goes back to what opened the window by itself, as before: "Close", "Via Fidei", then
 * the medallion, once (heard on the Pixel at normal speed and at three times the speed). iOS:
 * nothing (VoiceOver's escape is a gesture, and a gesture stops its speech).
 */
export function stopReadingOnBack(
  close: RefObject<ViewRef | null>,
  os: string = Platform.OS,
): void {
  if (os === "android") stopReadingAt(close.current);
}

/** A sheet has faded away by then, and the screen reader has looked about on the page behind it. */
const SHEET_CLOSED_MS = 650;
/**
 * Android: TalkBack is put back on what opened a sheet this long after it closes (1.5 round 5):
 * its window has gone by then (its fade included), and TalkBack has said the page's window.
 */
export const SHEET_RETURN_ANDROID_MS = SHEET_CLOSED_MS + 300;

/**
 * Puts the screen reader back on the field that opened a sheet, as the sheet closes, however it
 * closes: the field says what was chosen, and what else there is to say (what came of the choice)
 * comes after it, whole (voice.ts: words wait for the moves on their way). Returns a cancel.
 *
 * Android (1.5 round 5, tablet F3): TalkBack's own return, as the sheet's window goes, is not
 * sure. It went back to the box 2 times in 4 on the tablet, and the other times to the first thing
 * in the window, the rail's Explore tab, far from the page: the box changes ("Holy Orders" ↔
 * "Change Ordination") and is busy while the window goes. Asked to go back besides, TalkBack cut
 * its own return short and said it a second time (1.4). So the app is out of TalkBack's reach
 * while the window goes (hush.ts; only while a screen reader is on): TalkBack's own return finds
 * nothing and says nothing; in reach again just before (CAME_DRAWN_MS), TalkBack is put on the
 * field, every time, once.
 */
export function focusAfterSheet(
  field: RefObject<ViewRef | null>,
  os: string = Platform.OS,
): () => void {
  if (os === "ios") return focusScreenReaderOn(field, SHEET_CLOSED_MS);
  const inReach = hush(SHEET_RETURN_ANDROID_MS - CAME_DRAWN_MS);
  const cancel = moveCursor(() => field.current, SHEET_RETURN_ANDROID_MS);
  return () => {
    inReach();
    cancel();
  };
}

/**
 * Android: TalkBack's actions menu has gone this long after an action chosen from it, and TalkBack
 * has looked about the window behind it, as after a sheet (SHEET_RETURN_ANDROID_MS).
 */
export const ACTIONS_MENU_ANDROID_MS = SHEET_RETURN_ANDROID_MS;

/** The longest the page is kept out of TalkBack's reach after its actions menu, whatever is said. */
const MENU_HUSH_MOST_MS = 6000;

/**
 * 1.5.1 (Pixel F2; round 4, R2-3 and R2-4): after an action chosen from TalkBack's actions menu (the
 * Now praying bar's Pause and Stop), the prayer's own word ("Paused.", "Stopped.") is heard first,
 * and only then is the cursor put where it belongs (`move`). As the menu's window goes, TalkBack
 * puts its cursor somewhere and says it ("Via Fidei, Home", "Back"), and an announcement close
 * behind a window's change is dropped ("Paused." was, behind the move back to the bar). So the page
 * is out of TalkBack's reach meanwhile (hush.ts; only while a screen reader is on) and its own
 * placement finds nothing and says nothing; the word waits until the menu has gone (a move to
 * nothing holds it: words wait for moves on their way) and is said alone; once it has been heard
 * the page is in reach again, and `move` is made just after (its end makes TalkBack name the window,
 * then the place: nothing sounds then). Android only: the caller asks (VoiceOver keeps its cursor on
 * the element after a rotor action). Returns a cancel.
 */
export function wordThenMove(move: (delayMs: number) => () => void): () => void {
  let left = false;
  let cancelMove: () => void = () => undefined;
  const inReach = hush(MENU_HUSH_MOST_MS);
  const holdWord = moveCursor(() => null, ACTIONS_MENU_ANDROID_MS);
  const timer = setTimeout(() => {
    void whenHeard().then(() => {
      if (left) return;
      inReach();
      cancelMove = move(CAME_DRAWN_MS);
    });
  }, ACTIONS_MENU_ANDROID_MS + CAME_DRAWN_MS);
  return () => {
    left = true;
    clearTimeout(timer);
    holdWord();
    inReach();
    cancelMove();
  };
}

/** After an element's name, what TalkBack says of it: its role and place ("Button. Out of list"). */
const ROLE_SAID_MS = 800;

/**
 * 1.5.1 round 4 (Pixel R2-2): a prayer chosen to go on from TalkBack's actions menu goes on only
 * once TalkBack is done. As the menu's window goes TalkBack puts its cursor somewhere and says it,
 * which would be said over the prayer. Nothing is hidden meanwhile: a hush's end re-parents the page
 * on Fabric, and TalkBack said the window's name and the element again, over the prayer. Once the
 * menu has gone the cursor is put back on `where` (F2), and `goOn` is called once what TalkBack says
 * of it (`named`, then its role) has been heard; at once if it is not drawn. Android only: the caller
 * asks. Returns a cancel.
 */
export function goOnAfterActionsMenu(
  where: () => ViewRef | null,
  named: string,
  goOn: () => void,
): () => void {
  let left = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const cancelMove = moveCursor(where, ACTIONS_MENU_ANDROID_MS, (end) => {
    if (left) return;
    const made = end === "made";
    if (made) beingSaid(named);
    void whenHeard().then(() => {
      if (!left) timer = setTimeout(goOn, made ? ROLE_SAID_MS : 0);
    });
  });
  return () => {
    left = true;
    if (timer) clearTimeout(timer);
    cancelMove();
  };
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
export {
  createNaming,
  HEADING_FOCUS_MS,
  HEADING_WAIT_MAX_MS,
  NAMED_AT_ONCE_MS,
  type Naming,
} from "./naming";
export { loadingA11y, stateInWords } from "./state";
export { useSpokenLanguage, useVoiceFor } from "./useLanguage";
export { moveCursor } from "./voice";
export { spoken, spokenHeading, spokenTogether } from "./words";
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
