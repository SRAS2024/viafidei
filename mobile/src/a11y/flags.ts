import { AccessibilityInfo, Platform } from "react-native";
import { create } from "zustand";

/**
 * The display settings the app follows (DESIGN-1.1 §9.1-10, -11), read once and kept live in
 * one store, so every Text and bar reads a cheap selector instead of each listening itself:
 * - boldText: iOS Bold Text (Inter Regular → Medium, Cormorant Medium → SemiBold);
 * - reduceTransparency: iOS Reduce Transparency (glass becomes solid);
 * - highContrast: iOS Increase Contrast or Android High contrast text (glass becomes solid,
 *   hairlines become the stronger rule, faint words become the soft ink).
 */
export type A11yFlags = {
  boldText: boolean;
  reduceTransparency: boolean;
  highContrast: boolean;
};

export const useA11yFlags = create<A11yFlags>(() => ({
  boldText: false,
  reduceTransparency: false,
  highContrast: false,
}));

let started = false;

type Reader = () => Promise<boolean>;
type Flag = keyof A11yFlags;

function watch(flag: Flag, read: Reader | undefined, event: string | null) {
  if (!read) return;
  try {
    read()
      .then((on) => useA11yFlags.setState({ [flag]: Boolean(on) } as Partial<A11yFlags>))
      .catch(() => undefined);
  } catch {
    // Not available on this platform or version: the flag stays off.
  }
  if (!event) return;
  try {
    AccessibilityInfo.addEventListener(
      event as never,
      ((on: boolean) =>
        useA11yFlags.setState({ [flag]: Boolean(on) } as Partial<A11yFlags>)) as never,
    );
  } catch {
    // No such event here.
  }
}

/** Starts listening (once per run); called by the first component that reads a flag. */
export function startA11yFlags(os: string = Platform.OS): void {
  if (started) return;
  started = true;
  const info = AccessibilityInfo as unknown as Record<string, Reader | undefined>;
  if (os === "ios") {
    watch("boldText", info.isBoldTextEnabled?.bind(AccessibilityInfo), "boldTextChanged");
    watch(
      "reduceTransparency",
      info.isReduceTransparencyEnabled?.bind(AccessibilityInfo),
      "reduceTransparencyChanged",
    );
    watch(
      "highContrast",
      info.isDarkerSystemColorsEnabled?.bind(AccessibilityInfo),
      "darkerSystemColorsChanged",
    );
  } else if (os === "android") {
    watch(
      "highContrast",
      info.isHighTextContrastEnabled?.bind(AccessibilityInfo),
      "highTextContrastChanged",
    );
  }
}

/** Tests only: forget that the listeners were started. */
export function resetA11yFlags(): void {
  started = false;
  useA11yFlags.setState({ boldText: false, reduceTransparency: false, highContrast: false });
}

/** One display flag, kept live. */
export function useA11yFlag(flag: Flag): boolean {
  startA11yFlags();
  return useA11yFlags((s) => s[flag]);
}
