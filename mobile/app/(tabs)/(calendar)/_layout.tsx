import { Stack } from "expo-router";

import { useStackOptions } from "@/shell/stack";

/** Deep links and notification taps keep the tab's first page under the page they open (Back). */
export const unstable_settings = { anchor: "calendar" };

/** The Calendar tab: its own stack, so a page opened here stays inside the tab, under the tab bar. */
export default function CalendarStack() {
  return <Stack screenOptions={useStackOptions()} />;
}
