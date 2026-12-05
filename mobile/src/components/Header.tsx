import { useRouter } from "expo-router";
import { Image, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useT } from "@/i18n";
import { useTheme } from "@/theme";
import { size, space, tracking } from "@/theme/tokens";
import { Focusable } from "./Focusable";
import { Icon } from "./Icon";
import { Text } from "./Text";

const MARK = require("../../assets/images/header-mark.png");
/** The website's phone bar sets the wordmark at 18 px. */
const WORDMARK_SIZE = 18;

/**
 * The app bar: on a tab, the crucifix mark (goes to Today) and the wordmark; on a pushed
 * screen, Back. Search is on the right of every header.
 */
export function Header({
  mode = "tab",
  showSearch = true,
}: {
  mode?: "tab" | "stack";
  showSearch?: boolean;
}) {
  const { colors, minTarget } = useTheme();
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  // Icons keep pace with the bar's words (up to the same cap).
  const icon = Math.round(24 * Math.min(useWindowDimensions().fontScale, 1.35));
  return (
    <View
      style={{
        paddingTop: insets.top,
        // Left: Back's chevron and the crucifix start on the page's 16 pt gutter. Right: the
        // search glass ends on it too (its 44 pt target reaches nearly to the edge).
        paddingLeft: Math.max(insets.left, space.tight),
        paddingRight: Math.max(insets.right, 2),
        borderBottomWidth: 1,
        borderBottomColor: colors.rule,
        backgroundColor: colors.paper,
      }}
    >
      <View
        style={{ minHeight: minTarget + space.tight, flexDirection: "row", alignItems: "center" }}
      >
        {mode === "stack" ? (
          <Focusable
            testID="header-back"
            accessibilityRole="button"
            accessibilityLabel={t("nav.back")}
            onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
            style={{
              minHeight: minTarget,
              minWidth: minTarget,
              flexDirection: "row",
              alignItems: "center",
              paddingRight: space.tight,
            }}
          >
            <Icon name="back" color={colors.link} size={icon} />
            {/* The bar is chrome, as the tab bar: its words grow a little, never past the bar. */}
            <Text
              variant="meta"
              tone="link"
              weight="medium"
              importantForAccessibility="no"
              accessibilityElementsHidden
              maxFontSizeMultiplier={1.5}
            >
              {t("nav.back")}
            </Text>
          </Focusable>
        ) : (
          <Focusable
            testID="header-home"
            accessibilityRole="button"
            accessibilityLabel={t("nav.homeMark")}
            onPress={() => router.navigate("/")}
            style={{
              minHeight: minTarget,
              flexDirection: "row",
              alignItems: "center",
              gap: space.close - 2,
              paddingHorizontal: space.tight,
            }}
          >
            {/* The website's own crucifix logo (the same artwork in both themes). */}
            <Image
              source={MARK}
              style={{ width: size.markWidth, height: size.markHeight }}
              resizeMode="contain"
              accessibilityIgnoresInvertColors
            />
            {/* The website's wordmark: Cormorant capitals spaced .34em. */}
            <Text
              variant="rowTitle"
              style={{
                fontSize: WORDMARK_SIZE,
                lineHeight: Math.round(WORDMARK_SIZE * 1.3),
                letterSpacing: WORDMARK_SIZE * tracking.wordmark,
              }}
              maxFontSizeMultiplier={1.4}
            >
              VIA FIDEI
            </Text>
          </Focusable>
        )}
        <View style={{ flex: 1 }} />
        {showSearch ? (
          <Focusable
            testID="header-search"
            accessibilityRole="button"
            accessibilityLabel={t("site:nav.search")}
            accessibilityHint={t("nav.searchHint")}
            onPress={() => router.push("/search")}
            style={{
              minHeight: minTarget,
              minWidth: minTarget,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Icon name="search" size={icon} />
          </Focusable>
        ) : null}
      </View>
    </View>
  );
}
