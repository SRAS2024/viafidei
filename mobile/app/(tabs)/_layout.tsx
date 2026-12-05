import { Tabs } from "expo-router/js-tabs";
import { Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Icon, Text, type IconName } from "@/components";
import { useT, type MessageKey } from "@/i18n";
import { useTheme } from "@/theme";
import { space } from "@/theme/tokens";

/** Each tab is a group with its own stack (app/(tabs)/(today)/_layout.tsx, …). */
const TABS: { name: string; testId: string; title: MessageKey; icon: IconName }[] = [
  { name: "(today)", testId: "index", title: "tabs.today", icon: "today" },
  { name: "(prayers)", testId: "prayers", title: "site:nav.prayers", icon: "prayers" },
  { name: "(calendar)", testId: "calendar", title: "tabs.calendar", icon: "calendar" },
  { name: "(parish)", testId: "parish", title: "tabs.parish", icon: "parish" },
  { name: "(profile)", testId: "profile", title: "site:nav.profile", icon: "profile" },
];

/** Five labelled tabs; the label is what the screen reader says ("Prayers, tab, 2 of 5"). */
export default function TabsLayout() {
  const t = useT();
  const { colors, minTarget } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accentEdge ?? colors.accent,
        tabBarInactiveTintColor: colors.inkFaint,
        tabBarStyle: {
          backgroundColor: colors.paper,
          borderTopColor: colors.rule,
          minHeight: minTarget + space.close + insets.bottom,
        },
        tabBarAllowFontScaling: true,
        tabBarHideOnKeyboard: Platform.OS === "android",
      }}
    >
      {TABS.map((tab) => {
        const title = t(tab.title);
        return (
          <Tabs.Screen
            key={tab.name}
            name={tab.name}
            options={{
              title,
              // Tab labels grow to 1.3x at most (a fixed bar would clip more); long-press
              // shows the system's large-content view on iOS.
              tabBarLabel: ({ color }) => (
                <Text variant="tab" weight="medium" style={{ color: color as string }}>
                  {title}
                </Text>
              ),
              tabBarButtonTestID: `tab-${tab.testId}`,
              // iOS reads the title already; a second label would be spoken twice.
              tabBarAccessibilityLabel: Platform.OS === "ios" ? undefined : title,
              tabBarIcon: ({ color }) => <Icon name={tab.icon} color={color as string} size={24} />,
            }}
          />
        );
      })}
    </Tabs>
  );
}
