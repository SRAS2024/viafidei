import type { ImageSourcePropType } from "react-native";

import type { IconName } from "@/components/Icon";
import type { MessageKey } from "@/i18n";
import type { TabGroup } from "@/routes/nav";

/**
 * The five tabs, in order, with their 1.0 words (DESIGN-1.1 §2.2): Today · Prayers · Calendar ·
 * Parish · Profile. The same list draws the iOS native tab bar, the Android bar and the rail.
 */
export type TabSpec = {
  name: TabGroup;
  /** The test id stays the 1.0 one (tab-index, tab-prayers, …): XCUITest and the sweeps use it. */
  testId: string;
  title: MessageKey;
  icon: Extract<IconName, "today" | "prayers" | "calendar" | "parish" | "profile">;
};

export const TABS: readonly TabSpec[] = [
  { name: "(today)", testId: "index", title: "tabs.today", icon: "today" },
  { name: "(prayers)", testId: "prayers", title: "site:nav.prayers", icon: "prayers" },
  { name: "(calendar)", testId: "calendar", title: "tabs.calendar", icon: "calendar" },
  { name: "(parish)", testId: "parish", title: "tabs.parish", icon: "parish" },
  { name: "(profile)", testId: "profile", title: "site:nav.profile", icon: "profile" },
];

/**
 * The iOS tab bar's template images (assets/tab-icons, made by tools/make-tab-icons.mjs from
 * the same drawings as the Android icons): black on transparent, tinted by the system.
 */
export const TAB_ICONS: Record<TabSpec["icon"], ImageSourcePropType> = {
  today: require("../../assets/tab-icons/today.png"),
  prayers: require("../../assets/tab-icons/prayers.png"),
  calendar: require("../../assets/tab-icons/calendar.png"),
  parish: require("../../assets/tab-icons/parish.png"),
  profile: require("../../assets/tab-icons/profile.png"),
};
