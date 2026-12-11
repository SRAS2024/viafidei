import { useLocalSearchParams } from "expo-router";
import { useRef } from "react";
import { View } from "react-native";

import type { ViewRef } from "@/a11y";

import { Notice } from "@/components/Notice";
import { Screen } from "@/components/Screen";
import { MenuRows } from "@/explore/MenuRows";
import {
  entryForRoute,
  pruneUnderMenu,
  usePageNavigation,
  useRouteUnderMenu,
} from "@/explore/navigation";
import { useT } from "@/i18n";
import { menuType, type MenuSection } from "@/routes/hub";
import { useNav } from "@/routes/nav";
import { space } from "@/theme/tokens";

/**
 * The bookshelf's second level (1.3.1 M2.2–M2.5): a content type's page (/menu/prayers …),
 * slid in from the right over the menu's first page (Reduce Motion: the stack's cross-fade).
 * At its top left the X has become the back arrow (back to the first page); at its top right
 * the search icon opens the full field and searches the type's own section (Q1). It lists the
 * type's sections, the type's own first ("Prayers, Litanies, Devotions, Novenas"), in the
 * first page's centred rows.
 *
 * The page is named by its type: its first row is the type's own section, under the same
 * word, and every other row is spoken as under the type ("Litanies, under Prayers", E7), so
 * the screen reader hears whose page it is wherever it lands. The section the menu was opened
 * from, when it is one of these, carries the accent rule and is spoken as selected, and the
 * screen reader lands on it; else on the first row. A choice keeps the stack to [main page,
 * menu, this page, chosen page] and slides the section in, its back arrow returning here; the
 * search at the top right is a choice too, its results landing as [main page, menu, this page,
 * Search] (M2.5; AppBar's SearchBar prunes the same way before it opens them).
 */
export default function MenuTypePage() {
  const t = useT();
  const nav = useNav();
  const navigation = usePageNavigation();
  const { group } = useLocalSearchParams<{ group: string }>();
  const type = menuType(group);
  const from = entryForRoute(useRouteUnderMenu());
  const landing = useRef<ViewRef>(null);

  if (!type) {
    return (
      <Screen header="menuGroup" title={t("notFound.title")} testID={`menu-type-${String(group)}`}>
        <View style={{ padding: space.gutter }}>
          <Notice text={t("notFound.body")} />
        </View>
      </Screen>
    );
  }

  const here = type.sections.find((s) => s.key === from)?.key;
  const under = t("menu.inGroup", { group: t(type.title) });
  const choose = (section: MenuSection) => {
    // No noteMenuChoice: this page already shows the arrow, so the next has it from the start.
    pruneUnderMenu(navigation);
    nav.push(section.href);
  };

  return (
    <Screen
      header="menuGroup"
      searchSection={type.key}
      title={t(type.title)}
      titleHidden
      headingRef={landing}
      align="start"
      testID={`menu-type-${type.key}`}
    >
      <MenuRows
        testIDPrefix="menu-section"
        landingKey={here ?? type.sections[0]!.key}
        landingRef={landing}
        rows={type.sections.map((section) => ({
          key: section.key,
          label: t(section.title),
          value: section.key === type.key ? undefined : under,
          selected: section.key === here,
          onPress: () => choose(section),
        }))}
      />
    </Screen>
  );
}
