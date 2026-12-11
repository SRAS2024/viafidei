import { useRef } from "react";

import type { ViewRef } from "@/a11y";

import { Screen } from "@/components/Screen";
import { MenuRows } from "@/explore/MenuRows";
import {
  entryForRoute,
  noteMenuChoice,
  pruneUnderMenu,
  usePageNavigation,
  useRouteUnderMenu,
} from "@/explore/navigation";
import { useT } from "@/i18n";
import { MENU_TYPES, menuTypeHref, menuTypeOf, soleSection, type MenuType } from "@/routes/hub";
import { useNav } from "@/routes/nav";

/**
 * The Explore tab's bookshelf, first level (E3/E4; 1.3.1 M2.1): the ≡ opens this page, which
 * slides in from the right across the whole screen, the ≡ turning into the X at its top left
 * (the X, the left-edge swipe, Android's Back and the screen reader's escape close it). It
 * lists the six content types, in the website's order: Prayers, Saints, Sacraments, Guides,
 * Liturgy, History, each word centred, no heading drawn (Home is the X and the lockup).
 *
 * A type slides its own page in (menu/[group].tsx), whose X has become the back arrow (back to
 * this page); Guides, a single section, slides the Guides list in instead. Opening a type's
 * page takes nothing out of the stack (closing the menu still returns to the page it was
 * opened from); the stack is bounded when a page is chosen (pruneUnderMenu).
 *
 * The type holding the page the menu was opened from carries the accent rule and is spoken as
 * selected; the screen reader lands on it, else on the first type.
 */
export default function ExploreMenu() {
  const t = useT();
  const nav = useNav();
  const navigation = usePageNavigation();
  const current = menuTypeOf(entryForRoute(useRouteUnderMenu()));
  const landing = useRef<ViewRef>(null);

  const choose = (type: MenuType) => {
    // The page it opens turns the X into its back arrow (E4, M2.2, M2.3).
    noteMenuChoice();
    if (soleSection(type)) pruneUnderMenu(navigation);
    nav.push(menuTypeHref(type));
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
      <MenuRows
        testIDPrefix="menu"
        landingKey={current?.key ?? MENU_TYPES[0]!.key}
        landingRef={landing}
        rows={MENU_TYPES.map((type) => ({
          key: type.key,
          label: t(type.title),
          // Only where the press opens the type's page of sections (not Guides' list).
          hint: soleSection(type) ? undefined : t("menu.typeHint"),
          selected: current?.key === type.key,
          onPress: () => choose(type),
        }))}
      />
    </Screen>
  );
}
