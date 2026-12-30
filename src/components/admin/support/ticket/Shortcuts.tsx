"use client";

import { useEffect, useState } from "react";

import { SHORTCUTS } from "./ticket-text";

/** Where this browser keeps whether the single-letter shortcuts are on (`'on'` or `'off'`). */
export const SINGLE_KEYS_STORAGE = "viafidei.support.single-keys";

/** The choice made on this page, for a browser that keeps nothing (a private window, blocked site data). */
let chosenHere: boolean | null = null;

/**
 * Whether `s`, `a`, `r` and `n` are answered (`TicketHotkeys` asks at every
 * key press). On unless they were turned off.
 */
export function singleKeysOn(): boolean {
  try {
    const saved = window.localStorage.getItem(SINGLE_KEYS_STORAGE);
    if (saved === "on" || saved === "off") return saved === "on";
  } catch {
    // No storage: what was chosen on this page, if anything.
  }
  return chosenHere ?? true;
}

/** Keep the choice for the next ticket too; without storage it still holds until the page is loaded again. */
export function chooseSingleKeys(on: boolean): void {
  chosenHere = on;
  try {
    window.localStorage.setItem(SINGLE_KEYS_STORAGE, on ? "on" : "off");
  } catch {
    // Not kept: `chosenHere` answers for this page.
  }
}

/**
 * The switch that turns the single letters off, so a stray key never moves
 * the focus into a picker or a composer. Checked in the server's render and
 * the browser's first one, so the two match; the saved choice is read once
 * the page runs, and VoiceOver hears the box's own checked or unchecked.
 * A change made in another tab is read too (`storage`), so the box never
 * says checked while the letters do nothing.
 */
function SingleKeysSwitch() {
  const [on, setOn] = useState(true);
  useEffect(() => {
    const read = () => setOn(singleKeysOn());
    read();
    window.addEventListener("storage", read);
    return () => window.removeEventListener("storage", read);
  }, []);
  return (
    <label className="admin__check ticket-keys__switch">
      <input
        type="checkbox"
        checked={on}
        onChange={(event) => {
          setOn(event.target.checked);
          chooseSingleKeys(event.target.checked);
        }}
      />{" "}
      Use single-letter shortcuts
    </label>
  );
}

/**
 * The visible "Keyboard shortcuts" list: a native disclosure
 * (`<details>`/`<summary>`), so it opens and closes with no script and
 * VoiceOver says whether it is expanded. The same keys are on the controls
 * themselves as `aria-keyshortcuts`. The switch under the first line turns
 * the four letters off (WCAG 2.1.4); Escape is not a letter and always works.
 */
export function ShortcutList() {
  return (
    <details className="ticket-keys">
      <summary className="ticket-keys__summary">Keyboard shortcuts</summary>
      <div className="ticket-keys__body">
        <p className="small">
          They work while the focus is not in a text box, a list or a menu. The letters can be
          turned off here; Escape always works.
        </p>
        <SingleKeysSwitch />
        <dl className="ticket-keys__list">
          {SHORTCUTS.map((shortcut) => (
            <div key={shortcut.key}>
              <dt>
                <kbd>{shortcut.key}</kbd>
              </dt>
              <dd>{shortcut.does}</dd>
            </div>
          ))}
        </dl>
      </div>
    </details>
  );
}
