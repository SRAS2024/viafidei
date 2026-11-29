import { useRouter } from "expo-router";
import { Image, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useT } from "@/i18n";
import { useTheme } from "@/theme";
import { space } from "@/theme/tokens";
import { Focusable } from "./Focusable";
import { Icon } from "./Icon";
import { Text } from "./Text";

const MARK = require("../../assets/images/header-mark.png");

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
  return (
    <View
      style={{
        paddingTop: insets.top,
        paddingLeft: Math.max(insets.left, space.tight),
        paddingRight: Math.max(insets.right, space.tight),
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
            <Icon name="back" color={colors.link} />
            <Text
              variant="meta"
              tone="link"
              weight="medium"
              importantForAccessibility="no"
              accessibilityElementsHidden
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
              gap: space.tight,
              paddingHorizontal: space.hair,
            }}
          >
            <Image
              source={MARK}
              style={{ width: 32, height: 32, borderRadius: 3 }}
              accessibilityIgnoresInvertColors
            />
            <Text
              variant="label"
              weight="medium"
              style={{ letterSpacing: 12 * 0.34, fontSize: 13 }}
              maxFontSizeMultiplier={1.5}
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
            <Icon name="search" />
          </Focusable>
        ) : null}
      </View>
    </View>
  );
}
