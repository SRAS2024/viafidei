"use client";

/**
 * What the reader last pressed or typed in, or where focus went after that. Focus alone does
 * not say where they are: Safari gives none to a button that is clicked, and a screen
 * reader's press can leave it where it was.
 */
let lastTouched: Node | null = null;

if (typeof document !== "undefined") {
  for (const type of ["click", "input", "focusin"]) {
    document.addEventListener(type, ({ target }) => (lastTouched = target as Node), true);
  }
}

/**
 * Whether the reader is still at `place`, or at no place at all. An answer can take its
 * time, and by then they may be typing somewhere else, where focus must leave them.
 */
export function stillAt(place: Element | null): boolean {
  // What was pressed may have left the page since, as a dialog's buttons do.
  const at = lastTouched?.isConnected ? lastTouched : document.activeElement;
  if (!at || at === document.body || at === document.documentElement) return true;
  // Or at something around it, such as the list it is in.
  return Boolean(place && (place.contains(at) || at.contains(place)));
}

/** What became of a form by the time the answer to it came. */
export type FormAnswered = {
  /** Nothing has been typed in it since, so it can go. */
  done: boolean;
  /** It can, and the reader is still in it: focus goes with them to what comes next. */
  here: boolean;
};
