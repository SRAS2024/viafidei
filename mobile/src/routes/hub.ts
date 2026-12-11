import type { SectionKey } from "@/api/types";
import type { MessageKey } from "@/i18n";

/** One section the Explore menu opens: the website's words and the app page it opens. */
export type MenuSection = { key: string; title: MessageKey; href: string };

/**
 * One of the ≡ menu's six content types (1.3.1 M2): its first page lists the types, and a
 * type's own page lists its sections, the type's own section first. The type's key is that
 * section's key, which is also where a search from the type's page looks (Q1).
 */
export type MenuType = {
  key: Extract<SectionKey, "prayers" | "saints" | "sacraments" | "guides" | "liturgy" | "history">;
  title: MessageKey;
  sections: readonly MenuSection[];
};

const section = (key: SectionKey, title: MessageKey): MenuSection => ({
  key,
  title,
  href: `/explore/${key}`,
});

/**
 * 1.3.1 (M2): the Explore tab's ≡ menu in two levels. The first lists the six content types,
 * in the website's order (NAV_GROUPS, HeaderNav.tsx); the second, a type's sections, as the
 * website's groups hold them (Parishes under Sacraments, the Liturgical Calendar under
 * Liturgy). Home, Profile and Settings are left out: the X and the lockup go home, and the app
 * has its own Profile tab.
 */
export const MENU_TYPES: readonly MenuType[] = [
  {
    key: "prayers",
    title: "site:nav.prayers",
    sections: [
      section("prayers", "site:nav.prayers"),
      section("litanies", "site:nav.litanies"),
      section("devotions", "site:nav.devotions"),
      section("novenas", "site:nav.novenas"),
    ],
  },
  {
    key: "saints",
    title: "site:nav.saintsTab",
    sections: [
      section("saints", "site:nav.saintsTab"),
      section("our-lady", "site:nav.spiritualGuidance"),
      section("doctors", "site:nav.doctors"),
      section("popes", "site:nav.popes"),
    ],
  },
  {
    key: "sacraments",
    title: "site:nav.sacraments",
    sections: [
      section("sacraments", "site:nav.sacraments"),
      { key: "parishes", title: "site:nav.parishes", href: "/parishes" },
      section("spiritual-life", "site:nav.spiritualLife"),
    ],
  },
  { key: "guides", title: "site:nav.guides", sections: [section("guides", "site:nav.guides")] },
  {
    key: "liturgy",
    title: "site:nav.liturgy",
    sections: [
      section("liturgy", "site:nav.liturgy"),
      { key: "calendar", title: "site:nav.liturgicalCalendar", href: "/calendar" },
      section("rites", "site:nav.rites"),
    ],
  },
  {
    key: "history",
    title: "site:nav.history",
    sections: [
      section("history", "site:nav.history"),
      section("church-documents", "site:nav.churchDocuments"),
    ],
  },
];

/**
 * Pure and tested: a section's name as the website's navigation says it ("Prayers", "Our
 * Lady"), from the menu's own list, so the two never differ.
 */
export function sectionTitle(key: SectionKey): MessageKey {
  for (const type of MENU_TYPES) {
    const found = type.sections.find((s) => s.key === key);
    if (found) return found.title;
  }
  return "site:nav.search";
}

/** Pure and tested: a content type by its key (a type page's address), or none. */
export function menuType(key: unknown): MenuType | undefined {
  return MENU_TYPES.find((type) => type.key === key);
}

/**
 * Pure and tested: the content type that holds a section ("litanies" is under Prayers, the
 * calendar under Liturgy), so the menu can mark where the reader came from.
 */
export function menuTypeOf(sectionKey: string | null | undefined): MenuType | undefined {
  if (!sectionKey) return undefined;
  return MENU_TYPES.find((type) => type.sections.some((s) => s.key === sectionKey));
}

/** Pure and tested: a type of one section (Guides) opens that section, not a page of one row. */
export function soleSection(type: MenuType): MenuSection | undefined {
  return type.sections.length === 1 ? type.sections[0] : undefined;
}

/** Pure and tested: where a content type in the menu's first level goes (M2.2, M2.3). */
export function menuTypeHref(type: MenuType): string {
  return soleSection(type)?.href ?? `/menu/${type.key}`;
}
