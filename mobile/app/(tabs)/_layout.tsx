import { Tabs } from "expo-router/js-tabs";
import { useMemo } from "react";

import { useT } from "@/i18n";
import { useOpenHeldLink } from "@/onboarding/heldLink";
import { ShellChromeContext, shellChromeFor } from "@/shell/chrome";
import { M3NavigationBar } from "@/shell/NavigationBar";
import { M3NavigationRail } from "@/shell/NavigationRail";
import { TABS } from "@/shell/tabs";
import { useWindowClass } from "@/theme/layout";

/**
 * Android (and any platform without its own layout file; iOS uses _layout.ios.tsx): Material 3
 * adaptive navigation (DESIGN-1.1 §2.5) with 1.2's four tabs, Explore · My Parish · My
 * Content · Profile. A compact window (every phone) has the bottom navigation bar; a medium or
 * expanded one (tablets, unfolded phones) has the navigation rail at the start edge. Each
 * page draws its own header (the lockup, the bell or search, the menu). Each tab is its own
 * stack; pressing the current tab again goes back to its first page.
 */
export default function TabsLayout() {
  const t = useT();
  const { windowClass } = useWindowClass();
  const compact = windowClass === "compact";
  const chrome = useMemo(() => shellChromeFor({ tabs: "m3", windowClass }), [windowClass]);
  useOpenHeldLink();
  return (
    <ShellChromeContext value={chrome}>
      <Tabs
        tabBar={(props) =>
          compact ? <M3NavigationBar {...props} /> : <M3NavigationRail {...props} />
        }
        screenOptions={{
          headerShown: false,
          tabBarPosition: compact ? "bottom" : "left",
          lazy: true,
        }}
      >
        {TABS.map((tab) => (
          <Tabs.Screen
            key={tab.name}
            name={tab.name}
            options={{ title: t(tab.title), tabBarButtonTestID: `tab-${tab.testId}` }}
          />
        ))}
      </Tabs>
    </ShellChromeContext>
  );
}
