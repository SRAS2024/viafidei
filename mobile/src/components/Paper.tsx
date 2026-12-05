import { Image, StyleSheet, View } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";

import { useTheme } from "@/theme";

const GRAIN = require("../../assets/images/paper-grain.png");

/**
 * The website's paper: #FCF9F2 → #F7F2E6 top to bottom with its faint grain (the website's
 * and the emails' own grain file), flat charcoal with a white grain at a whisper in dark.
 * Decorative.
 */
export function Paper() {
  const { colors, scheme } = useTheme();
  const dark = scheme === "dark";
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
      <Image
        source={GRAIN}
        resizeMode="repeat"
        style={[
          StyleSheet.absoluteFill,
          { width: "100%", height: "100%" },
          dark ? { tintColor: "#FFFFFF", opacity: 0.35 } : null,
        ]}
        accessibilityIgnoresInvertColors
      />
    </View>
  );
}
