import { createContext, use } from "react";

import type { WindowClass } from "@/theme/layout";

/**
 * Where the shell puts the brand, search and the Now praying accessory (DESIGN-1.1 §2.3–2.5).
 * S1 owns it. The tab layouts provide it to every screen inside the tabs; a screen outside them
 * (the first-open screens, the account modal, verify-email) has no rail and no tab bar, so it
 * gets OUTSIDE_TABS.
 */
export type ShellChrome = {
  /** Android medium/expanded: the rail carries the lockup (tab roots draw no app bar). */
  brandInRail: boolean;
  /** Android medium/expanded: the rail carries Search. */
  searchInRail: boolean;
  /** iOS 26+: Now praying lives in NativeTabs.BottomAccessory (Screen draws no bar row). */
  tabAccessory: boolean;
};

export const OUTSIDE_TABS: ShellChrome = {
  brandInRail: false,
  searchInRail: false,
  tabAccessory: false,
};

/**
 * Pure and tested: what a tab layout draws. The system's tabs (iOS) never have a rail and hold
 * Now praying in their accessory from iOS 26; the M3 layout (Android) has the rail on every
 * window that is not compact, and never an accessory.
 */
export function shellChromeFor(
  layout: { tabs: "native"; ios26: boolean } | { tabs: "m3"; windowClass: WindowClass },
): ShellChrome {
  if (layout.tabs === "native") {
    return { brandInRail: false, searchInRail: false, tabAccessory: layout.ios26 };
  }
  const rail = layout.windowClass !== "compact";
  return { brandInRail: rail, searchInRail: rail, tabAccessory: false };
}

export const ShellChromeContext = createContext<ShellChrome>(OUTSIDE_TABS);

export function useShellChrome(): ShellChrome {
  return use(ShellChromeContext);
}
