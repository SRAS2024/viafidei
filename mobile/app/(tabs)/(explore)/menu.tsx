import { View } from "react-native";

import { Focusable } from "@/components/Focusable";
import { Screen } from "@/components/Screen";
import { Text } from "@/components/Text";
import {
  entryForRoute,
  noteMenuChoice,
  popToFirst,
  pruneUnderMenu,
  usePageNavigation,
  useRouteUnderMenu,
} from "@/explore/navigation";
import { useT } from "@/i18n";
import { menuEntries, type MenuEntry } from "@/routes/hub";
import { useNav } from "@/routes/nav";
import { useTheme } from "@/theme";
import { space } from "@/theme/tokens";

/**
 * The Explore tab's bookshelf (E3/E4): the ≡ opens this page, which slides in from the right
 * across the whole screen, the ≡ turning into the X at its top left (the X, the left-edge
 * swipe and Android's Back close it). It lists everything the website's menu lists but Profile
 * and Settings (the app has its Profile tab), each parent followed by its sub-tabs (indented, and
 * each spoken with its group: "Parishes, under Sacraments"), set apart by very faint lines. A choice slides one more page in, whose X has become the back arrow (back to
 * this page). The stack never grows past [main page, menu, chosen page]: the pages an earlier
 * choice opened are taken out before the new one opens. Home goes back to the main page.
 */
export default function ExploreMenu() {
  const t = useT();
  const nav = useNav();
  const navigation = usePageNavigation();
  const { colors, minTarget } = useTheme();
  const current = entryForRoute(useRouteUnderMenu());

  const choose = (entry: MenuEntry) => {
    if (entry.href === "/") {
      if (!popToFirst(navigation)) nav.navigate("/");
      return;
    }
    noteMenuChoice();
    pruneUnderMenu(navigation);
    nav.push(entry.href);
  };

  return (
    <Screen header="menu" title={t("menu.title")} align="start" testID="explore-menu">
      <View accessibilityRole="list" style={{ paddingTop: space.tight, paddingBottom: space.wide }}>
        {menuEntries().map((entry, i) => {
          const parent = entry.level === 0;
          const here = current === entry.key;
          const label = t(entry.title);
          // A sub-entry says its group (E7: "Parishes is an option under Sacraments"), as the
          // website's disclosure groups do: "Parishes, under Sacraments, link".
          const group = entry.group ? t("menu.inGroup", { group: t(entry.group) }) : undefined;
          return (
            <View key={entry.key}>
              {i > 0 ? (
                // Very faint lines between the entries, from where each one's words begin.
                <View
                  style={{
                    height: 1,
                    marginLeft: space.gutter + (parent ? 0 : space.wide),
                    marginRight: space.gutter,
                    backgroundColor: colors.rule,
                    opacity: 0.7,
                  }}
                />
              ) : null}
              <Focusable
                testID={`menu-${entry.key}`}
                accessibilityRole="link"
                accessibilityLabel={label}
                accessibilityValue={group ? { text: group } : undefined}
                accessibilityState={here ? { selected: true } : undefined}
                onPress={() => choose(entry)}
                style={({ pressed }) => ({
                  flexDirection: "row",
                  alignItems: "center",
                  minHeight: Math.max(minTarget, parent ? 60 : 52),
                  paddingVertical: parent ? space.close + 4 : space.close,
                  paddingLeft: space.gutter + (parent ? 0 : space.wide),
                  paddingRight: space.gutter,
                  backgroundColor: pressed ? colors.surfacePressed : "transparent",
                })}
              >
                {here ? (
                  // The page the menu was opened from: a short mark in the accent, as the
                  // website marks its current entry.
                  <View
                    style={{
                      position: "absolute",
                      left: parent ? 6 : space.gutter + space.wide - 10,
                      width: 3,
                      height: 22,
                      borderRadius: 1.5,
                      backgroundColor: colors.accent,
                    }}
                  />
                ) : null}
                <Text
                  variant={parent ? "cardTitle" : "rowTitle"}
                  tone={parent ? "ink" : "soft"}
                  style={{ flex: 1 }}
                >
                  {label}
                </Text>
              </Focusable>
            </View>
          );
        })}
      </View>
    </Screen>
  );
}
