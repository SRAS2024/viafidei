import type { BottomTabBarProps } from "expo-router/js-tabs";
import { ScrollView, View } from "react-native";

import { useT } from "@/i18n";
import { useTheme } from "@/theme";
import { navColors } from "./colors";
import { RAIL_WIDTH } from "./lockupFrame";
import { navLabelScale, NavItem, tabItems } from "./NavItem";

export { RAIL_WIDTH };
const BUTTON = 56;

/**
 * Android on a medium or expanded window (tablets, unfolded phones): the rail at the start
 * edge with the four destinations. 1.2: the lockup, the bell, search and the menu are in every
 * page's own header (as on phones and iPad), so the rail holds the tabs alone and TalkBack
 * reads them before the page beside it. It scrolls when large text makes it taller than the
 * window.
 */
export function M3NavigationRail(props: BottomTabBarProps) {
  const t = useT();
  const theme = useTheme();
  const c = navColors(theme);
  const items = tabItems(props, t);
  const { insets } = props;
  // One size for the four labels, each word whole in the rail (1.5 round 5 repair, 7c).
  const labelScale = navLabelScale(
    items.map((item) => item.label),
    RAIL_WIDTH,
  );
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
          paddingTop: insets.top + 24,
          paddingBottom: insets.bottom + 16,
        }}
        showsVerticalScrollIndicator={false}
      >
        <View accessibilityRole="tablist" style={{ gap: 12 }}>
          {items.map((item) => (
            <NavItem
              key={item.key}
              item={item}
              labelScale={labelScale}
              style={{ width: RAIL_WIDTH, minHeight: BUTTON, paddingVertical: 4 }}
            />
          ))}
        </View>
      </ScrollView>
    </View>
  );
}
