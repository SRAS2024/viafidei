import type { BottomTabBarProps } from "expo-router/js-tabs";
import { useEffect, useState } from "react";
import { Animated, Easing, View } from "react-native";

import { useReduceMotion } from "@/a11y";
import { Focusable } from "@/components/Focusable";
import { widestWord } from "@/components/holds";
import { Icon } from "@/components/Icon";
import { Text } from "@/components/Text";
import type { Translate } from "@/i18n";
import { useTheme } from "@/theme";
import { motion, type } from "@/theme/tokens";
import { navColors } from "./colors";
import { TABS, type TabSpec } from "./tabs";

/** The M3 Expressive active indicator (DESIGN-1.1 §2.5): a 56 x 32 dp pill, radius 16. */
export const INDICATOR = { width: 56, collapsed: 32, height: 32 } as const;
/** Navigation labels grow to 1.3x at most (the bar and rail are chrome, §9.2). */
export const NAV_LABEL_MAX_SCALE = 1.3;
/** Kept clear on each side of a tab's widest word, in dp (1.5 round 5 repair, 7c). */
export const NAV_LABEL_SIDE = 4;
/** The app's rough word widths (holds.ts) run up to about a tenth under Inter Medium's own. */
const ROUGH_ALLOWANCE = 1.1;

/**
 * Pure and tested (1.5 round 5 repair, Pixel 7c): one size for every tab's label in a bar or a
 * rail, the largest up to NAV_LABEL_MAX_SCALE at which each label's widest word stands whole in
 * an item `itemWidth` wide, NAV_LABEL_SIDE clear on each side. Never under the usual size: there
 * a word too wide is drawn smaller by Text itself, as everywhere. German at 200 % with the largest
 * Display size (80 dp items) had "Gespeichert" drawn smaller than the others and "Entdecken"
 * touching the screen's edge; now the four are one size, each word whole and clear of the edges.
 */
export function navLabelScale(labels: readonly string[], itemWidth: number): number {
  const widest = Math.max(0, ...labels.map((label) => widestWord(label))) * ROUGH_ALLOWANCE;
  if (!(itemWidth > 0) || widest <= 0) return NAV_LABEL_MAX_SCALE;
  const fits = (itemWidth - 2 * NAV_LABEL_SIDE) / (widest * type.label.size);
  return Math.max(1, Math.min(NAV_LABEL_MAX_SCALE, Math.floor(fits * 100) / 100));
}

export type TabItem = {
  key: string;
  label: string;
  icon: TabSpec["icon"];
  selected: boolean;
  testID?: string;
  onPress: () => void;
};

/**
 * The tabs as the bar and the rail draw them. A press does what React Navigation's own bar
 * does: it says `tabPress` (a tab's stack pops to its first page when its tab is pressed
 * again), then moves to the tab unless it is already there.
 */
export function tabItems(
  { state, descriptors, emitter, navigateToTab }: Omit<BottomTabBarProps, "insets">,
  t: Translate,
): TabItem[] {
  return state.routes.flatMap((route, index) => {
    const spec = TABS.find((tab) => tab.name === route.name);
    if (!spec) return [];
    const options = descriptors[route.key]?.options;
    const selected = index === state.index;
    return [
      {
        key: route.key,
        label: options?.title ?? t(spec.title),
        icon: spec.icon,
        selected,
        testID: options?.tabBarButtonTestID,
        onPress: () => {
          const event = emitter.emit({
            type: "tabPress",
            target: route.key,
            canPreventDefault: true,
          });
          if (!selected && !event.defaultPrevented) navigateToTab(route.key);
        },
      },
    ];
  });
}

/**
 * One destination: the indicator pill with its 24 dp line icon, and the label under it,
 * always shown. The whole item is the target (role tab, its selected state, the label as its
 * name: "Explore, tab, selected"). The pill grows from 32 to 56 dp when the tab is chosen;
 * with Remove animations it is simply there.
 *
 * 1.4: a label wider than its item takes a second line between its words ("Minha /
 * paróquia"). Held to one line it was drawn smaller than its neighbours and ran into them, at
 * the large text sizes where a reader needs it most.
 */
export function NavItem({
  item,
  style,
  labelScale = NAV_LABEL_MAX_SCALE,
}: {
  item: TabItem;
  style?: object;
  /** The most its label grows, the same for every tab in the bar or the rail (navLabelScale). */
  labelScale?: number;
}) {
  const theme = useTheme();
  const c = navColors(theme);
  const reduceMotion = useReduceMotion();
  const [width] = useState(
    () => new Animated.Value(item.selected ? INDICATOR.width : INDICATOR.collapsed),
  );
  useEffect(() => {
    const to = item.selected ? INDICATOR.width : INDICATOR.collapsed;
    if (reduceMotion || !item.selected) {
      width.setValue(to);
      return undefined;
    }
    const run = Animated.timing(width, {
      toValue: to,
      duration: motion.normal,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    });
    run.start();
    return () => run.stop();
  }, [item.selected, reduceMotion, width]);
  const tint = item.selected ? c.active : c.inactive;
  return (
    <Focusable
      testID={item.testID}
      accessibilityRole="tab"
      accessibilityLabel={item.label}
      accessibilityState={{ selected: item.selected }}
      onPress={item.onPress}
      // Round 6 (the round 5 verifier, tablet rail at 200 % German): the label keeps
      // NAV_LABEL_SIDE clear of the item's edges as a whole, not only its widest word (which
      // navLabelScale sizes for). "Meine Pfarrei" ran the rail's width edge to edge on one line;
      // now it takes a second line between its words, as a label wider than its item does.
      style={[
        {
          alignItems: "center",
          justifyContent: "center",
          gap: 4,
          paddingHorizontal: NAV_LABEL_SIDE,
        },
        style,
      ]}
    >
      {({ pressed }) => (
        <>
          <View
            style={{
              width: INDICATOR.width,
              height: INDICATOR.height,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Animated.View
              style={{
                position: "absolute",
                width: item.selected ? width : INDICATOR.width,
                height: INDICATOR.height,
                borderRadius: INDICATOR.height / 2,
                // The pill marks the chosen tab; a press on another one shows it faintly.
                backgroundColor: item.selected ? c.indicator : pressed ? c.pressed : "transparent",
              }}
            />
            <Icon name={item.icon} size={24} color={tint} />
          </View>
          <Text
            variant="label"
            weight="medium"
            maxFontSizeMultiplier={labelScale}
            // 1.5 round 4 (Android): the tab's name is its own (accessibilityLabel). A tab that
            // becomes selected passes "selected" down to its views, and each one that is read
            // sends "selected" for itself: TalkBack said the drawn words, then the tab's name
            // ("Explore", "Explore"). Not read, the words send nothing.
            importantForAccessibility="no"
            style={{ color: tint, textAlign: "center" }}
          >
            {item.label}
          </Text>
        </>
      )}
    </Focusable>
  );
}
