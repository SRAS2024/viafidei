/**
 * Where the screen reader is put, and what it says, in turn (1.4). A page that opens is named by
 * putting the screen reader on its heading a moment later, and such a move cuts off what is being
 * said. So every move is made by `moveCursor`, one at a time, and what is said waits until the
 * moves on their way have been made and the name of where they lead has begun: each is heard
 * once, and whole.
 */
import { AccessibilityInfo, Platform } from "react-native";

/** What the screen reader can be put on. */
type Node = Parameters<typeof AccessibilityInfo.sendAccessibilityEvent>[0];

/** The name of what it was put on has begun by then; what is said next waits behind it. */
const NAMED_MS = 300;

type Move = { to: () => Node | null | undefined; due: boolean };
/** The moves asked for and not made yet, in the order they were asked for. */
let moves: Move[] = [];
/** The name of where it was put last has not begun yet (cancels the wait for it). */
let naming: (() => void) | null = null;

/** `answer`: it tells what came of what the member did. */
type Words = { text: string; said?: () => void; answer: boolean };
let waiting: Words[] = [];

const timers = new Set<ReturnType<typeof setTimeout>>();
/** Runs `run` after `ms`. Returns a cancel. */
function later(run: () => void, ms: number): () => void {
  const id = setTimeout(() => {
    timers.delete(id);
    run();
  }, ms);
  timers.add(id);
  return () => {
    clearTimeout(id);
    timers.delete(id);
  };
}

/**
 * Makes the moves whose time has come, as one: while a later one is on its way they wait for it
 * (a name begun now would only be cut off), and then the last that is still drawn is the place.
 */
function arrive(): void {
  if (moves.some((m) => !m.due)) return;
  const due = moves.reverse();
  moves = [];
  for (const move of due) {
    const node = move.to();
    if (!node) continue;
    AccessibilityInfo.sendAccessibilityEvent(node, "focus");
    naming?.();
    naming = later(() => {
      naming = null;
      speak();
    }, NAMED_MS);
    return;
  }
  speak();
}

function speak(): void {
  if (moves.length || naming) return;
  // What came of what the member did is heard before what the page says of itself.
  const words = [...waiting.filter((w) => w.answer), ...waiting.filter((w) => !w.answer)];
  waiting = [];
  for (const { text, said } of words) {
    if (Platform.OS === "ios" && "announceForAccessibilityWithOptions" in AccessibilityInfo) {
      // Behind what is being said.
      AccessibilityInfo.announceForAccessibilityWithOptions(text, { queue: true });
    } else {
      AccessibilityInfo.announceForAccessibility(text);
    }
    said?.();
  }
}

/**
 * Puts the screen reader on what `to` gives (asked when the time has come: nothing, if it is not
 * drawn then) after `delayMs`, when the page has settled. Returns a cancel.
 */
export function moveCursor(to: Move["to"], delayMs: number): () => void {
  const move: Move = { to, due: false };
  moves.push(move);
  const giveUp = later(() => {
    move.due = true;
    arrive();
  }, delayMs);
  return () => {
    giveUp();
    if (!moves.includes(move)) return;
    moves = moves.filter((m) => m !== move);
    // Whoever gives this one up may be about to ask for another.
    later(arrive, 0);
  };
}

/**
 * Says `text` when the screen reader stands still: what comes with the words, a moment before or
 * after them, may ask for a move. `said` is told when it is said; an `answer` goes before what
 * else waits then. Returns a cancel, for words that are no longer true before they were.
 */
export function say(text: string, said?: () => void, answer = false): () => void {
  if (!text) return () => undefined;
  const words: Words = { text, said, answer };
  waiting.push(words);
  later(speak, 0);
  return () => {
    waiting = waiting.filter((w) => w !== words);
  };
}

/** Tests only: nothing is on its way, and nothing waits to be said. */
export function forgetTheVoice(): void {
  for (const id of timers) clearTimeout(id);
  timers.clear();
  moves = [];
  waiting = [];
  naming = null;
}
