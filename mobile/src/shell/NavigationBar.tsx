import { usePathname } from "expo-router";
import { BottomTabBarHeightCallbackContext, type BottomTabBarProps } from "expo-router/js-tabs";
import { use, useEffect, useState } from "react";
import { Keyboard, useWindowDimensions, View } from "react-native";

import { useT } from "@/i18n";
import { useTheme } from "@/theme";
import { navColors } from "./colors";
import { navLabelScale, NavItem, tabItems } from "./NavItem";
import { barStepsAside } from "./tabs";

/** The Material 3 Expressive "flexible" navigation bar: 64 dp plus the system inset. */
export const NAV_BAR_HEIGHT = 64;

/** True while the keyboard is up (the bar steps aside, as M3 bars do, so a field keeps its room). */
function useKeyboardShown(): boolean {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", () => setShown(true));
    const hide = Keyboard.addListener("keyboardDidHide", () => setShown(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return shown;
}

/**
 * Android on a compact window (every phone; DESIGN-1.1 §2.5): 1.2's four equal destinations
 * in a 64 dp bar on the paper (a card's step above it in dark), a hairline on top, edge to
 * edge above the system's navigation. TalkBack reads each "Explore, tab, selected". A label on
 * two lines makes the bar taller (1.4); the pills stay in one row.
 */
export function M3NavigationBar(props: BottomTabBarProps) {
  const t = useT();
  const theme = useTheme();
  const c = navColors(theme);
  const keyboard = useKeyboardShown();
  // Screens that ask how tall the bar is (useBottomTabBarHeight) get its real height.
  const reportHeight = use(BottomTabBarHeightCallbackContext);
  // The bookshelf menu covers the whole screen (this bar is drawn on phones only).
  const menu = barStepsAside(usePathname(), true);
  const { width } = useWindowDimensions();
  if (keyboard || menu) return null;
  const items = tabItems(props, t);
  const { insets } = props;
  // One size for the four labels, each word whole in its item (1.5 round 5 repair, 7c).
  const labelScale = navLabelScale(
    items.map((item) => item.label),
    (width - insets.left - insets.right) / Math.max(1, items.length),
  );
  return (
    <View
      testID="nav-bar"
      accessibilityRole="tablist"
      onLayout={(e) => reportHeight?.(e.nativeEvent.layout.height)}
      style={{
        flexDirection: "row",
        minHeight: NAV_BAR_HEIGHT + insets.bottom,
        paddingBottom: insets.bottom,
        paddingLeft: insets.left,
        paddingRight: insets.right,
        backgroundColor: c.surface,
        borderTopWidth: 1,
        borderTopColor: c.rule,
      }}
    >
      {items.map((item) => (
        <NavItem
          key={item.key}
          item={item}
          labelScale={labelScale}
          style={{
            flex: 1,
            minHeight: NAV_BAR_HEIGHT,
            justifyContent: "flex-start",
            paddingTop: 12,
            paddingBottom: 16,
          }}
        />
      ))}
    </View>
  );
}
