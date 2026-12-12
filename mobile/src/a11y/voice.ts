import { AccessibilityInfo, Platform } from "react-native";

/**
 * Says `text` with VoiceOver / TalkBack. On iOS the message waits for the current speech
 * (queue), so a screen's name is never cut off by a status message.
 */
export function announce(text: string): void {
  if (!text) return;
  if (Platform.OS === "ios" && "announceForAccessibilityWithOptions" in AccessibilityInfo) {
    AccessibilityInfo.announceForAccessibilityWithOptions(text, { queue: true });
  } else {
    AccessibilityInfo.announceForAccessibility(text);
  }
}
