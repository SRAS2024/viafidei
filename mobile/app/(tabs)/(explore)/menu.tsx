import { useRef } from "react";
import { View } from "react-native";

import type { ViewRef } from "@/a11y";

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
 * and Settings (the app has its Profile tab), each parent followed by its sub-tabs (every label centred, no
 * heading drawn; each sub-tab spoken with its group: "Parishes, under Sacraments"), set apart by very faint lines. A choice slides one more page in, whose X has become the back arrow (back to
 * this page). The stack never grows past [main page, menu, chosen page]: the pages an earlier
 * choice opened are taken out before the new one opens. Home goes back to the main page.
 */
export default function ExploreMenu() {
  const t = useT();
  const nav = useNav();
  const navigation = usePageNavigation();
  const { colors, minTarget } = useTheme();
  const current = entryForRoute(useRouteUnderMenu());
  // No heading is drawn (1.3 M1): the screen reader lands on the page the reader came from, else Home.
  const landing = useRef<ViewRef>(null);
  const landingKey = current ?? "home";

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
    <Screen
      header="menu"
      title={t("menu.title")}
      titleHidden
      headingRef={landing}
      align="start"
      testID="explore-menu"
    >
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
                // Very faint lines between the entries, the same inset on both sides.
                <View
                  style={{
                    height: 1,
                    marginHorizontal: space.gutter,
                    backgroundColor: colors.rule,
                    opacity: 0.7,
                  }}
                />
              ) : null}
              <Focusable
                ref={entry.key === landingKey ? landing : undefined}
                testID={`menu-${entry.key}`}
                accessibilityRole="link"
                accessibilityLabel={label}
                accessibilityValue={group ? { text: group } : undefined}
                accessibilityState={here ? { selected: true } : undefined}
                onPress={() => choose(entry)}
                style={({ pressed }) => ({
                  alignItems: "center",
                  justifyContent: "center",
                  minHeight: Math.max(minTarget, parent ? 60 : 52),
                  paddingVertical: parent ? space.close + 4 : space.close,
                  paddingHorizontal: space.gutter,
                  backgroundColor: pressed ? colors.surfacePressed : "transparent",
                })}
              >
                <Text
                  variant={parent ? "cardTitle" : "rowTitle"}
                  tone={parent ? "ink" : "soft"}
                  style={{ textAlign: "center" }}
                >
                  {label}
                </Text>
                {here ? (
                  // The page the menu was opened from: a short accent rule under its centred
                  // word (never colour alone: the row is also spoken as selected).
                  <View
                    testID={`menu-${entry.key}-mark`}
                    style={{
                      width: 28,
                      height: 2,
                      marginTop: space.hair + 2,
                      borderRadius: 1,
                      backgroundColor: colors.accent,
                    }}
                  />
                ) : null}
              </Focusable>
            </View>
          );
        })}
      </View>
    </Screen>
  );
}
