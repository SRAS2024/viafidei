/**
 * Where the shell puts the brand, search and the Now praying accessory (DESIGN-1.1 §2.3–2.5).
 * S1 owns it; until the M3 rail and the iOS native tabs exist (M0), none of them is there.
 */
export type ShellChrome = {
  /** Android medium/expanded: the rail carries the lockup (tab roots draw no app bar). */
  brandInRail: boolean;
  /** Android medium/expanded: the rail carries Search. */
  searchInRail: boolean;
  /** iOS 26+: Now praying lives in NativeTabs.BottomAccessory (Screen draws no bar row). */
  tabAccessory: boolean;
};

const NONE: ShellChrome = { brandInRail: false, searchInRail: false, tabAccessory: false };

export function useShellChrome(): ShellChrome {
  return NONE;
}
