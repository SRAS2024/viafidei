import * as Haptics from "expo-haptics";
import { Platform } from "react-native";

/**
 * The app's small haptic vocabulary (DESIGN-1.1 §9.6; S3), the only place expo-haptics is
 * used. Never on scroll, on a screen appearing or on each keystroke; the system's own haptics
 * switch is honoured by the system. A failure (a simulator, an old device) is ignored.
 *
 * | event                                             | iOS                    | Android        |
 * | a choice (segment, chip, week day, radio)         | selection              | Segment_Tick   |
 * | pull to refresh, Pray along starts, Log out       | impact Light           | Virtual_Key    |
 * | saved (favorite, photo, parish, name), deleted    | notification Success   | Confirm        |
 * | a destructive confirmation opens                  | notification Warning   | Long_Press     |
 * | an error shown after an action                    | notification Error     | Reject         |
 */
export type HapticEvent = "selection" | "light" | "success" | "warning" | "error";

type Play = () => Promise<unknown>;

/** Pure and tested: what each event plays on each platform. */
export function hapticFor(event: HapticEvent, os: string = Platform.OS): Play {
  if (os === "android") {
    const kind = {
      selection: Haptics.AndroidHaptics.Segment_Tick,
      light: Haptics.AndroidHaptics.Virtual_Key,
      success: Haptics.AndroidHaptics.Confirm,
      warning: Haptics.AndroidHaptics.Long_Press,
      error: Haptics.AndroidHaptics.Reject,
    }[event];
    return () => Haptics.performAndroidHapticsAsync(kind);
  }
  switch (event) {
    case "selection":
      return () => Haptics.selectionAsync();
    case "light":
      return () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    case "success":
      return () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    case "warning":
      return () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    case "error":
      return () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
  }
}

/** Plays an event; never throws, never waits. */
export function play(event: HapticEvent, os: string = Platform.OS): void {
  if (os !== "ios" && os !== "android") return;
  try {
    void hapticFor(event, os)().catch(() => undefined);
  } catch {
    // No haptics here (a simulator, an old device): nothing to feel.
  }
}

export const haptics: {
  selection(): void;
  light(): void;
  success(): void;
  warning(): void;
  error(): void;
} = {
  selection: () => play("selection"),
  light: () => play("light"),
  success: () => play("success"),
  warning: () => play("warning"),
  error: () => play("error"),
};
