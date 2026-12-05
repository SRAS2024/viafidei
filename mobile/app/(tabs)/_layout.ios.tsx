import { NativeTabs } from "expo-router/native-tabs";
import { useMemo } from "react";

import { useScreenReaderOn } from "@/a11y";
import { NowPraying, useNowPrayingVisible } from "@/components/NowPraying";
import { useT } from "@/i18n";
import { useOpenHeldLink } from "@/onboarding/heldLink";
import { ShellChromeContext, shellChromeFor } from "@/shell/chrome";
import { navColors } from "@/shell/colors";
import { isIOS26OrLater } from "@/shell/platform";
import { TAB_ICONS, TABS } from "@/shell/tabs";
import { useTheme } from "@/theme";
import { fonts } from "@/theme/tokens";

/**
 * iPhone and iPad (DESIGN-1.1 §2.3): the system's own tab bar (UITabBarController). On iOS 26
 * it is Liquid Glass and VoiceOver reads each item as "Today, tab, 1 of 5, selected"; on iPad
 * it floats at the top and its button turns it into a sidebar (Split View 1/3 gets the bottom
 * bar). Each tab is its own stack, so a page opened in a tab stays under its bar.
 *
 * While reading, the iOS 26 bar shrinks to the current tab as the page scrolls down, except
 * while VoiceOver runs: then it never shrinks, so all five tabs stay in the swipe order.
 * The Now praying accessory is there only while a prayer is being prayed elsewhere (an empty
 * accessory would still draw a glass capsule).
 */
export default function TabsLayout() {
  const t = useT();
  const theme = useTheme();
  const c = navColors(theme);
  const screenReaderOn = useScreenReaderOn();
  const nowPraying = useNowPrayingVisible();
  const glass = isIOS26OrLater();
  const chrome = useMemo(() => shellChromeFor({ tabs: "native", ios26: glass }), [glass]);
  useOpenHeldLink();
  return (
    <ShellChromeContext value={chrome}>
      <NativeTabs
        tintColor={c.active}
        iconColor={{ default: c.inactive, selected: c.active }}
        labelStyle={{
          default: { fontFamily: fonts.sansMedium, fontSize: 10, color: c.inactive },
          selected: { fontFamily: fonts.sansStrong, fontSize: 10, color: c.active },
        }}
        minimizeBehavior={screenReaderOn ? "never" : "onScrollDown"}
        sidebarAdaptable
        // iOS 18 and earlier draw the classic bar: the paper with a hairline (iOS 26 draws glass).
        backgroundColor={theme.colors.paper}
        shadowColor={theme.colors.rule}
        disableTransparentOnScrollEdge
      >
        {TABS.map((tab) => (
          <NativeTabs.Trigger
            key={tab.name}
            name={tab.name}
            testID={`tab-${tab.testId}`}
            // Said by VoiceOver: given with the label so a language chosen in the app reaches
            // it at once (the item's own spoken name kept the first language until a relaunch).
            accessibilityLabel={t(tab.title)}
          >
            <NativeTabs.Trigger.Icon src={TAB_ICONS[tab.icon]} renderingMode="template" />
            <NativeTabs.Trigger.Label>{t(tab.title)}</NativeTabs.Trigger.Label>
          </NativeTabs.Trigger>
        ))}
        {glass && nowPraying ? (
          <NativeTabs.BottomAccessory>
            <NowPraying placement="accessory" />
          </NativeTabs.BottomAccessory>
        ) : null}
      </NativeTabs>
    </ShellChromeContext>
  );
}
