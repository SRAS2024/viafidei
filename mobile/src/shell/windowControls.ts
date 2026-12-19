import { useSyncExternalStore } from "react";

import { WindowControls } from "../../modules/window-controls";

/**
 * An iPad window's controls (iPadOS 26+, the three dots at the top left) over a header that no
 * system tab bar keeps clear of them (1.5 iPad finding 2).
 *
 * In a compact-width window the native side gives the whole app that much more safe area, so
 * every header is already below the dots. In a regular-width window (about half the screen) the
 * system's floating tab bar is on top, clear of the dots, with the header below it; there the
 * safe area is left alone, and a header with no tab bar above it (signed out: Log in, Create
 * account, Forgot password; verify-email and the not-found page over the tabs) moves down by
 * this much. 0 on Android, on an iPhone, at full screen and before iPadOS 26.
 */
let known: number | null = null;

function read(): number {
  const top = WindowControls?.uncoveredTop() ?? 0;
  return Number.isFinite(top) && top > 0 ? top : 0;
}

function subscribe(onChange: () => void): () => void {
  if (!WindowControls) return () => undefined;
  const sub = WindowControls.addListener("onChange", ({ top }) => {
    known = Number.isFinite(top) && top > 0 ? top : 0;
    onChange();
  });
  // No event is sent while nobody listens: what changed meanwhile is read now (React reads the
  // snapshot again once subscribed and draws again if it moved).
  known = read();
  return () => sub.remove();
}

function snapshot(): number {
  if (known === null) known = read();
  return known;
}

/** Points to add below the top safe area for a header that has no system tab bar above it. */
export function useWindowControlsTop(): number {
  return useSyncExternalStore(subscribe, snapshot, () => 0);
}

/**
 * Pure and tested: the space above a header's row. An iOS modal is a sheet that starts below
 * the status bar (React Navigation's own header drops the inset there too); inside the system's
 * tabs the tab bar keeps the dots clear; anywhere else the dots' reach below the safe area is
 * added.
 */
export function headerTop(at: {
  insetTop: number;
  controls: number;
  modalSheet: boolean;
  systemTabs: boolean;
  sheetTop: number;
}): number {
  if (at.modalSheet) return at.sheetTop;
  return at.insetTop + (at.systemTabs ? 0 : at.controls);
}

/** For tests: forget what was read. */
export function forgetWindowControls(): void {
  known = null;
}
