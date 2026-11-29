import { StyleSheet, View } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";

import { useTheme } from "@/theme";

/** The website's paper: #FCF9F2 → #F7F2E6 top to bottom (flat charcoal in dark). Decorative. */
export function Paper() {
  const { colors } = useTheme();
  return (
    <View
      style={[StyleSheet.absoluteFill, { backgroundColor: colors.paper }]}
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      {colors.paperGradientTop !== colors.paperGradientBottom && (
        <Svg width="100%" height="100%" preserveAspectRatio="none">
          <Defs>
            <LinearGradient id="paper" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={colors.paperGradientTop} />
              <Stop offset="1" stopColor={colors.paperGradientBottom} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#paper)" />
        </Svg>
      )}
    </View>
  );
}
