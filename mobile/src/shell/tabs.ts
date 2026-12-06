import type { ImageSourcePropType } from "react-native";

import type { IconName } from "@/components/Icon";
import type { MessageKey } from "@/i18n";
import type { TabGroup } from "@/routes/nav";

/**
 * The four tabs of 1.2, in the owner's order: Explore · My Parish · My Content · Profile. The
 * same list draws the iOS native tab bar, the Android bar and the rail.
 */
export type TabSpec = {
  name: TabGroup;
  /** The test id stays the 1.0 one (tab-index, tab-prayers, …): XCUITest and the sweeps use it. */
  testId: string;
  title: MessageKey;
  icon: Extract<IconName, "today" | "prayers" | "parish" | "profile">;
};

export const TABS: readonly TabSpec[] = [
  { name: "(explore)", testId: "explore", title: "tabs.explore", icon: "today" },
  { name: "(parish)", testId: "parish", title: "tabs.myParish", icon: "parish" },
  { name: "(content)", testId: "my-content", title: "tabs.myContent", icon: "prayers" },
  { name: "(profile)", testId: "profile", title: "site:nav.profile", icon: "profile" },
];

/**
 * The iOS tab bar's template images (assets/tab-icons, made by tools/make-tab-icons.mjs from
 * the same drawings as the Android icons): black on transparent, tinted by the system.
 */
export const TAB_ICONS: Record<TabSpec["icon"], ImageSourcePropType> = {
  today: require("../../assets/tab-icons/today.png"),
  prayers: require("../../assets/tab-icons/prayers.png"),
  parish: require("../../assets/tab-icons/parish.png"),
  profile: require("../../assets/tab-icons/profile.png"),
};

/**
 * The five titles together, in characters, that the iPad's top tab bar still shows whole at its
 * largest titles (from Extra Extra Large up), without the sidebar's button: measured on the
 * 13-inch iPad, iPadOS 26.5 and 27, 42 fitted (French) and 43 did not (Latin's "Orationes").
 */
export const TAB_TITLES_MAX = 42;

/**
 * The iPad's sidebar is offered only up to the default text size (Large). From Extra Large up
 * the iPad keeps the system's tab bar alone, and the page gets the sidebar's width. The bar's
 * titles grow until Extra Extra Large, and beside the sidebar's button they no longer fit:
 * Latin and Filipino from Extra Large, French and Italian from Extra Extra Large (the bar then
 * scrolled its first tab out of view); at the accessibility sizes the sidebar itself broke its
 * titles inside words ("Prayer/s", "Calen-dar").
 */
export const SIDEBAR_MAX_FONT_SCALE = 1.05;

/** Pure and tested: whether the iPad's tab bar may become the sidebar at this text size. */
export function sidebarAllowed(fontScale: number): boolean {
  return fontScale <= SIDEBAR_MAX_FONT_SCALE;
}
