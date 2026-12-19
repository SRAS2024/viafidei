import { Image } from "react-native";

import { medallionSource } from "./icons";
import type { IconKey } from "./received";

/**
 * One of the owner's drawings in its round black medallion with the gold ring, `size` points
 * across. Decorative: the tile or the line that shows it says what it is, so the screen reader
 * never stops on the picture itself. It appears at once (no fade on Android).
 */
export function SacramentMedallion({
  icon,
  size,
  testID,
}: {
  icon: IconKey;
  size: number;
  testID?: string;
}) {
  return (
    <Image
      source={medallionSource(icon, size)}
      style={{ width: size, height: size }}
      fadeDuration={0}
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      aria-hidden
      testID={testID}
    />
  );
}
