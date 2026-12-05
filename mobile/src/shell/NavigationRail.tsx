import type { BottomTabBarProps } from "expo-router/js-tabs";
import { Image, ScrollView, View } from "react-native";

import { Focusable } from "@/components/Focusable";
import { Icon } from "@/components/Icon";
import { Text } from "@/components/Text";
import { useT } from "@/i18n";
import { useNav } from "@/routes/nav";
import { useTheme } from "@/theme";
import { navColors } from "./colors";
import { NAV_LABEL_MAX_SCALE, NavItem, tabItems } from "./NavItem";

const MARK = require("../../assets/images/header-mark.png");

/** The collapsed M3 Expressive rail (DESIGN-1.1 §2.5): 96 dp wide. */
export const RAIL_WIDTH = 96;
const BUTTON = 56;

/**
 * Android on a medium or expanded window (tablets, unfolded phones): the rail at the start
 * edge. From the top: the crucifix ("Via Fidei, Today"), Search, then the five destinations,
 * so TalkBack reads the brand, Search and the tabs in that order before the page beside it.
 * It scrolls when large text makes it taller than the window.
 */
export function M3NavigationRail(props: BottomTabBarProps) {
  const t = useT();
  const theme = useTheme();
  const { colors } = theme;
  const c = navColors(theme);
  const router = useNav();
  const items = tabItems(props, t);
  const { insets } = props;
  return (
    <View
      testID="nav-rail"
      style={{
        width: RAIL_WIDTH + insets.left,
        paddingLeft: insets.left,
        backgroundColor: c.surface,
        borderRightWidth: 1,
        borderRightColor: c.rule,
      }}
    >
      <ScrollView
        contentContainerStyle={{
          alignItems: "center",
          paddingTop: insets.top + 16,
          paddingBottom: insets.bottom + 16,
        }}
        showsVerticalScrollIndicator={false}
      >
        <Focusable
          testID="rail-home"
          accessibilityRole="button"
          accessibilityLabel={t("nav.homeMark")}
          onPress={() => router.navigate("/")}
          style={({ pressed }) => ({
            width: BUTTON,
            height: BUTTON,
            borderRadius: 16,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: pressed ? c.pressed : "transparent",
          })}
        >
          {/* The website's own crucifix logo, the same artwork in both themes. */}
          <Image
            source={MARK}
            style={{ width: 28, height: 38 }}
            resizeMode="contain"
            accessibilityIgnoresInvertColors
          />
        </Focusable>
        <Focusable
          testID="rail-search"
          accessibilityRole="button"
          accessibilityLabel={t("site:nav.search")}
          accessibilityHint={t("nav.searchHint")}
          onPress={() => router.push("/search")}
          style={{ alignItems: "center", width: RAIL_WIDTH, marginTop: 4 }}
        >
          {({ pressed }) => (
            <>
              <View
                style={{
                  width: BUTTON,
                  height: BUTTON,
                  borderRadius: 16,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: pressed ? c.pressed : "transparent",
                }}
              >
                <Icon name="search" size={24} color={colors.ink} />
              </View>
              <Text
                variant="label"
                weight="medium"
                numberOfLines={1}
                maxFontSizeMultiplier={NAV_LABEL_MAX_SCALE}
                style={{ color: colors.inkFaint, textAlign: "center", marginTop: -8 }}
              >
                {t("site:nav.search")}
              </Text>
            </>
          )}
        </Focusable>
        <View accessibilityRole="tablist" style={{ marginTop: 40, gap: 12 }}>
          {items.map((item) => (
            <NavItem
              key={item.key}
              item={item}
              style={{ width: RAIL_WIDTH, minHeight: BUTTON, paddingVertical: 4 }}
            />
          ))}
        </View>
      </ScrollView>
    </View>
  );
}
