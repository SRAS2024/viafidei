import type { RefObject } from "react";
import { Image, View } from "react-native";

import type { ViewRef } from "@/a11y";
import { Text } from "@/components/Text";
import { useT } from "@/i18n";
import { tracking } from "@/theme/tokens";

const MARK = require("../../assets/images/header-mark.png");

/**
 * The two sizes of the lockup (DESIGN-1.1 §2.4, §3.3): the app bar's (a 22 x 30 pt mark, the
 * wordmark at 17 pt, 10 pt apart) and the welcome's hero (26 x 36 pt, 28 pt, 14 pt apart).
 * The wordmark is chrome: it grows a little with large text, never past its row.
 */
export const LOCKUP = {
  bar: { markWidth: 22, markHeight: 30, word: 17, gap: 10, maxScale: 1.5 },
  hero: { markWidth: 26, markHeight: 36, word: 28, gap: 14, maxScale: 1.25 },
} as const;

/**
 * The crucifix to the left of VIA FIDEI, centred as one unit (the owner's words: "viafidei will
 * be centered at the top with the crusafix to its left"). The website's own logo file, the same
 * artwork in both themes, and its wordmark: Cormorant capitals spaced .34em.
 *
 * As the hero it is the screen's heading, one element named "Via Fidei" (the wordmark is never
 * spelled out letter by letter). As the bar's lockup it is drawn only: the button around it
 * carries the name.
 */
export function BrandLockup({
  size = "hero",
  headingRef,
  testID,
}: {
  size?: keyof typeof LOCKUP;
  headingRef?: RefObject<ViewRef | null>;
  testID?: string;
}) {
  const t = useT();
  const s = LOCKUP[size];
  const hero = size === "hero";
  const spacing = s.word * tracking.wordmark;
  return (
    <View
      ref={headingRef}
      testID={testID}
      accessible={hero}
      accessibilityRole={hero ? "header" : undefined}
      accessibilityLabel={hero ? t("site:brand.name") : undefined}
      accessibilityElementsHidden={!hero}
      importantForAccessibility={hero ? "yes" : "no-hide-descendants"}
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        alignSelf: "center",
        gap: s.gap,
        maxWidth: "100%",
      }}
    >
      <Image
        source={MARK}
        style={{ width: s.markWidth, height: s.markHeight }}
        resizeMode="contain"
        accessibilityIgnoresInvertColors
      />
      <Text
        variant="rowTitle"
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.7}
        maxFontSizeMultiplier={s.maxScale}
        style={{
          fontSize: s.word,
          lineHeight: Math.round(s.word * 1.3),
          letterSpacing: spacing,
          // The spacing after the last letter would push the pair off centre.
          marginRight: -spacing,
          flexShrink: 1,
        }}
      >
        VIA FIDEI
      </Text>
    </View>
  );
}
