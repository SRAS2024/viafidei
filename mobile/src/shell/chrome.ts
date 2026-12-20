import { createContext, use } from "react";

import type { WindowClass } from "@/theme/layout";

/**
 * What the shell carries for the screens (DESIGN-1.1 §2.3–2.5). The tab layouts provide it to
 * every screen inside the tabs; a screen outside them (the landing, the account pages,
 * verify-email) has no tab bar, so it gets OUTSIDE_TABS.
 *
 * 1.2: every screen draws its own header (the lockup, the bell or search, the menu), on
 * Android tablets too, so the rail carries only the four destinations. What is left here is
 * where Now praying lives.
 */
export type ShellChrome = {
  /** iOS 26+: Now praying lives in NativeTabs.BottomAccessory (Screen draws no bar row). */
  tabAccessory: boolean;
  /**
   * iOS: the system's tab bar (UITabBarController) is drawn with the page. On an iPad it floats
   * at the top (or becomes the sidebar) and keeps clear of a window's controls, with the header
   * below or beside it; a header outside the tabs clears them itself (src/shell/windowControls).
   */
  systemTabs: boolean;
};

export const OUTSIDE_TABS: ShellChrome = { tabAccessory: false, systemTabs: false };

/**
 * Pure and tested: what a tab layout draws. The system's tabs (iOS) hold Now praying in their
 * accessory from iOS 26; the M3 layout (Android) never has an accessory (the bar, or on a
 * window that is not compact the rail).
 */
export function shellChromeFor(
  layout: { tabs: "native"; ios26: boolean } | { tabs: "m3"; windowClass: WindowClass },
): ShellChrome {
  if (layout.tabs === "native") return { tabAccessory: layout.ios26, systemTabs: true };
  return { tabAccessory: false, systemTabs: false };
}

export const ShellChromeContext = createContext<ShellChrome>(OUTSIDE_TABS);

export function useShellChrome(): ShellChrome {
  return use(ShellChromeContext);
}
