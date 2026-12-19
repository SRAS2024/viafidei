/**
 * Where the screen reader is put, and what it says, in turn. A page that opens is named by putting
 * the screen reader on its heading a moment later, and such a move cuts off what is being said. So
 * every move is made by `moveCursor`, one at a time, and what is said waits until the moves on
 * their way have been made and the name of where they lead has begun: each is heard once, and
 * whole. Nothing in the app moves the screen reader or speaks in another way.
 */
import { useSyncExternalStore } from "react";
import { AccessibilityInfo, Platform } from "react-native";

import { beingSaid, forgetWhatWasSaid } from "./heard";
import { sayInLanguage } from "./language";
import { spokenTogether } from "./words";

/** What the screen reader can be put on. */
type Node = Parameters<typeof AccessibilityInfo.sendAccessibilityEvent>[0];

/** The name of what it was put on has begun by then; what is said next waits behind it. */
const NAMED_MS = 300;

/** How a move ended: made; given up for one asked for later; or nothing it leads to is drawn. */
export type MoveEnd = "made" | "elsewhere" | "nowhere";
type Move = { to: () => Node | null | undefined; due: boolean; over?: (end: MoveEnd) => void };
/** The moves asked for and not made yet, in the order they were asked for. */
let moves: Move[] = [];
/** The name of where it was put last has not begun yet. */
let naming: ReturnType<typeof setTimeout> | null = null;

/**
 * `answer`: it tells what came of what the member did. `stillToSay`: asked as the words would be
 * said; false lets them go unsaid (what they say is no longer to be said then). `text` may be
 * asked for then too (round 4: the offline line, in the words of the page in front by then).
 */
type Words = {
  text: string | (() => string);
  said?: () => void;
  answer: boolean;
  stillToSay?: () => boolean;
};
let waiting: Words[] = [];

/**
 * How often the screen reader has been put on something since the app opened (a page named, for
 * one). What the app says of itself waits for such a name (1.5: OfflineVoice, opened offline;
 * polish lane data: once a page of the tabs has been named), and is then said after it, as
 * everything is.
 */
let names = 0;
const hearingNamed = new Set<() => void>();
const onNamed = (heard: () => void) => {
  hearingNamed.add(heard);
  return () => void hearingNamed.delete(heard);
};
/** How often the screen reader has been put on something so far: a mark for useNamedSince. */
export const namesSoFar = (): number => names;
/**
 * For a component: whether the screen reader has been put on something since `mark` (namesSoFar
 * then); false while there is no mark. It draws again when that changes.
 */
export function useNamedSince(mark: number | null): boolean {
  const since = () => mark !== null && names > mark;
  return useSyncExternalStore(onNamed, since, since);
}

/**
 * Makes the moves whose time has come, as one: while a later one is on its way they wait for it
 * (a name begun now would only be cut off), and then the last that is still drawn is the place.
 */
function arrive(): void {
  if (moves.some((m) => !m.due)) return;
  const due = moves.reverse();
  moves = [];
  let made = false;
  for (const move of due) {
    const node: Node | null | undefined = made ? null : move.to();
    if (node) AccessibilityInfo.sendAccessibilityEvent(node, "focus");
    move.over?.(made ? "elsewhere" : node ? "made" : "nowhere");
    made ||= Boolean(node);
  }
  if (!made) return speak();
  names += 1;
  for (const heard of [...hearingNamed]) heard();
  if (naming) clearTimeout(naming);
  naming = setTimeout(() => {
    naming = null;
    speak();
  }, NAMED_MS);
}

function speak(): void {
  if (moves.length || naming || !waiting.length) return;
  // What came of what the member did is heard before what the page says of itself.
  const all = [...waiting.filter((w) => w.answer), ...waiting.filter((w) => !w.answer)];
  waiting = [];
  const words = all
    .filter((w) => w.stillToSay?.() ?? true)
    .map((w) => ({ ...w, text: typeof w.text === "function" ? w.text() : w.text }))
    .filter((w) => w.text);
  if (!words.length) return;
  if (Platform.OS === "ios" && "announceForAccessibilityWithOptions" in AccessibilityInfo) {
    // Each behind what is being said, and in the app's language where it is not the phone's.
    for (const { text } of words) {
      if (sayInLanguage(text)) continue;
      AccessibilityInfo.announceForAccessibilityWithOptions(text, { queue: true });
    }
  } else {
    // In one: TalkBack may cut off the first for the second.
    AccessibilityInfo.announceForAccessibility(words.map((w) => w.text).reduce(spokenTogether));
  }
  for (const { text, said } of words) {
    beingSaid(text);
    said?.();
  }
}

/**
 * Puts the screen reader on what `to` gives (asked when the time has come: nothing, if it is not
 * drawn then) after `delayMs`, when the page has settled. `over` is told how it ended, unless it
 * was given up. Returns a cancel.
 */
export function moveCursor(to: Move["to"], delayMs: number, over?: Move["over"]): () => void {
  const move: Move = { to, due: false, over };
  moves.push(move);
  const id = setTimeout(() => {
    move.due = true;
    arrive();
  }, delayMs);
  return () => {
    clearTimeout(id);
    if (!moves.includes(move)) return;
    moves = moves.filter((m) => m !== move);
    // Whoever gives this one up may be about to ask for another.
    setTimeout(arrive, 0);
  };
}

/**
 * Puts the screen reader on `node` at once, outside the turn of the moves (r4 sac, round 2): for a
 * window that is closing with a key (Android's Back or Escape), with its Close. TalkBack says
 * "Close", which stops whatever it was reading in the window; a key does not stop its speech as a
 * touch does. Nothing waits for it, and it is no page's name: the window goes at once, and TalkBack
 * goes back by itself to what opened it.
 */
export function stopReadingAt(node: Node | null | undefined): void {
  if (node) AccessibilityInfo.sendAccessibilityEvent(node, "focus");
}

/**
 * Says `text`, at once when the screen reader stands still, else once it does; `said` is told
 * when it is, and an `answer` goes before what else waits. `stillToSay` is asked as it would be
 * said (1.5: OfflineVoice, which is not to follow a page that has said it for itself), and so is
 * a `text` that is a function (round 4: words that depend on where the member is by then).
 * Returns a cancel, for words that are no longer true before they were said.
 */
export function say(
  text: string | (() => string),
  said?: () => void,
  answer = false,
  stillToSay?: () => boolean,
): () => void {
  if (!text) return () => undefined;
  const words: Words = { text, said, answer, stillToSay };
  waiting.push(words);
  // What is asked for together with the words may be a move.
  setTimeout(speak, 0);
  return () => {
    waiting = waiting.filter((w) => w !== words);
  };
}

/** Tests only: nothing is on its way, and nothing waits to be said. */
export function forgetTheVoice(): void {
  moves = [];
  waiting = [];
  if (naming) clearTimeout(naming);
  naming = null;
  // As at launch; what is still drawn of the last test is not drawn again for it.
  names = 0;
  forgetWhatWasSaid();
}
