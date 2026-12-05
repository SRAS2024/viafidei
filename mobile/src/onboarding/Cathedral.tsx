import type { ReactElement } from "react";
import { View } from "react-native";

/** The drawing's proportions (viewBox 0 -4 260 144, DESIGN-1.1 §3.4). */
export const CATHEDRAL_ASPECT = 144 / 260;

/**
 * The Augustine Journal's cathedral in Via Fidei's colours (S1; the welcome screen and the
 * signed-out Profile). Decorative: hidden from VoiceOver and TalkBack. M0 holds its place at
 * its size; S1 draws it.
 */
export function Cathedral({ width }: { width: number }): ReactElement {
  return (
    <View
      testID="cathedral"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width, height: Math.round(width * CATHEDRAL_ASPECT), alignSelf: "center" }}
    />
  );
}
