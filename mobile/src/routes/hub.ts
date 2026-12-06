import type { SectionKey } from "@/api/types";
import type { MessageKey } from "@/i18n";

/**
 * The website's navigation groups, in its order (HeaderNav.tsx), as the content sections the
 * app lists (app/(tabs)/…/explore/[section].tsx reads its known sections and titles here).
 */
export const HUB_GROUPS: {
  title: MessageKey;
  sections: { key: SectionKey; title: MessageKey }[];
}[] = [
  {
    title: "site:nav.prayers",
    sections: [
      { key: "prayers", title: "site:nav.prayers" },
      { key: "litanies", title: "site:nav.litanies" },
      { key: "devotions", title: "site:nav.devotions" },
      { key: "novenas", title: "site:nav.novenas" },
    ],
  },
  {
    title: "site:nav.saintsTab",
    sections: [
      { key: "saints", title: "site:nav.saintsTab" },
      { key: "our-lady", title: "site:nav.spiritualGuidance" },
      { key: "doctors", title: "site:nav.doctors" },
      { key: "popes", title: "site:nav.popes" },
    ],
  },
  {
    title: "site:nav.sacraments",
    sections: [
      { key: "sacraments", title: "site:nav.sacraments" },
      { key: "spiritual-life", title: "site:nav.spiritualLife" },
    ],
  },
  { title: "site:nav.guides", sections: [{ key: "guides", title: "site:nav.guides" }] },
  {
    title: "site:nav.liturgy",
    sections: [
      { key: "liturgy", title: "site:nav.liturgy" },
      { key: "rites", title: "site:nav.rites" },
    ],
  },
  {
    title: "site:nav.history",
    sections: [
      { key: "history", title: "site:nav.history" },
      { key: "church-documents", title: "site:nav.churchDocuments" },
    ],
  },
];

/** A section's name as the website's navigation says it ("Prayers", "Our Lady"). */
export function sectionTitle(key: SectionKey): MessageKey {
  if (key === "parishes") return "site:nav.parishes";
  for (const group of HUB_GROUPS) {
    const found = group.sections.find((s) => s.key === key);
    if (found) return found.title;
  }
  return "site:nav.search";
}

/** One entry of the Explore menu: the website's words and the app page it opens. */
export type MenuEntry = { key: string; title: MessageKey; href: string };
export type MenuGroup = MenuEntry & { items: MenuEntry[] };

const section = (key: SectionKey, title: MessageKey): MenuEntry => ({
  key,
  title,
  href: `/explore/${key}`,
});

/**
 * 1.2: the Explore tab's bookshelf menu (E3) = the website's NAV_GROUPS (HeaderNav.tsx), in its
 * order, each parent followed by its sub-tabs; Profile and Settings are left out (the app has
 * its own Profile tab). Parishes is under Sacraments and the Liturgical Calendar under
 * Liturgy, as on the website.
 */
export const MENU_GROUPS: readonly MenuGroup[] = [
  { key: "home", title: "site:nav.home", href: "/", items: [] },
  {
    ...section("prayers", "site:nav.prayers"),
    items: [
      section("litanies", "site:nav.litanies"),
      section("devotions", "site:nav.devotions"),
      section("novenas", "site:nav.novenas"),
    ],
  },
  {
    ...section("saints", "site:nav.saintsTab"),
    items: [
      section("our-lady", "site:nav.spiritualGuidance"),
      section("doctors", "site:nav.doctors"),
      section("popes", "site:nav.popes"),
    ],
  },
  {
    ...section("sacraments", "site:nav.sacraments"),
    items: [
      { key: "parishes", title: "site:nav.parishes", href: "/parishes" },
      section("spiritual-life", "site:nav.spiritualLife"),
    ],
  },
  { ...section("guides", "site:nav.guides"), items: [] },
  {
    ...section("liturgy", "site:nav.liturgy"),
    items: [
      { key: "calendar", title: "site:nav.liturgicalCalendar", href: "/calendar" },
      section("rites", "site:nav.rites"),
    ],
  },
  {
    ...section("history", "site:nav.history"),
    items: [section("church-documents", "site:nav.churchDocuments")],
  },
];

/**
 * The menu's entries in reading order: each parent, then its sub-tabs. A sub-tab carries its
 * group's title (`group`), so a screen reader hears where it belongs ("Parishes, under
 * Sacraments"): the indent only shows it.
 */
export function menuEntries(): (MenuEntry & { level: 0 | 1; group?: MessageKey })[] {
  return MENU_GROUPS.flatMap((g) => [
    { key: g.key, title: g.title, href: g.href, level: 0 as const },
    ...g.items.map((i) => ({ ...i, level: 1 as const, group: g.title })),
  ]);
}
