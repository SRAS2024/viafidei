import { redirect } from "next/navigation";
import { requireAgreementForPage } from "@/lib/legal/web-gate";

import { ProfileBackLink } from "@/components/profile/ProfileBackLink";
import { PageHero } from "@/components/ui/PageHero";
import { requireUser } from "@/lib/auth";
import { publicRouteFor } from "@/lib/admin-worker/public-routes";
import { itemTypeLabel } from "@/lib/content-shared/detail-labels";
import { listSavedContent, savedKindOf, SAVED_ROUTE_SEGMENT } from "@/lib/data/saved";
import { pluralForms } from "@/lib/i18n/plural";
import { getTranslator } from "@/lib/i18n/server";
import { englishWhereUntranslated } from "@/lib/translation/shown-language";

import { loggedOutLabels } from "@/components/profile/logged-out-labels";
import { FavoritesBrowser, type FavoriteFilter, type FavoriteItem } from "./FavoritesBrowser";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const { t } = await getTranslator();
  return { title: t("profile.tab.favorites") };
}

/**
 * The chips over the saved content, in the site's tab order: each group's content types and
 * the dictionary key of its name (the navigation's own words, in every language).
 */
const GROUPS: ReadonlyArray<{
  key: string;
  label: string;
  /** What one item of the group is called (the card's line). */
  one: string;
  types: readonly string[];
}> = [
  { key: "PRAYER", label: "nav.prayers", one: "search.type.prayer", types: ["PRAYER"] },
  { key: "SAINT", label: "nav.saintsTab", one: "search.type.saint", types: ["SAINT"] },
  {
    key: "APPARITION",
    label: "nav.spiritualGuidance",
    one: "search.type.ourLady",
    types: ["APPARITION", "MARIAN_TITLE"],
  },
  { key: "DEVOTION", label: "nav.devotions", one: "search.type.devotion", types: ["DEVOTION"] },
  { key: "NOVENA", label: "nav.novenas", one: "search.type.novena", types: ["NOVENA"] },
  { key: "GUIDE", label: "nav.guides", one: "search.type.guide", types: ["GUIDE"] },
  { key: "SACRAMENT", label: "nav.sacraments", one: "search.type.sacrament", types: ["SACRAMENT"] },
  {
    key: "SPIRITUAL_PRACTICE",
    label: "nav.spiritualLife",
    one: "search.type.spiritualLife",
    types: ["SPIRITUAL_PRACTICE"],
  },
  { key: "LITURGICAL", label: "nav.liturgy", one: "search.type.liturgy", types: ["LITURGICAL"] },
  {
    key: "CHURCH_DOCUMENT",
    label: "nav.churchDocuments",
    one: "search.type.churchDocument",
    types: ["CHURCH_DOCUMENT"],
  },
  { key: "POPE", label: "nav.popes", one: "search.type.pope", types: ["POPE"] },
  { key: "DOCTOR", label: "nav.doctors", one: "search.type.doctor", types: ["DOCTOR"] },
  { key: "RITE", label: "nav.rites", one: "search.type.rite", types: ["RITE"] },
  { key: "PARISH", label: "nav.parishes", one: "search.type.parish", types: ["PARISH"] },
];

const groupOf = (contentType: string) =>
  GROUPS.find((group) => group.types.includes(contentType)) ?? GROUPS[0]!;

type Props = {
  searchParams?: Promise<{ type?: string | string[] }>;
};

export default async function FavoritesPage(props: Props) {
  // The filter the address names, if any (the browser reads it from the address too).
  const { type } = (await props?.searchParams) ?? {};
  const filterKey = typeof type === "string" && /^[A-Z_]{1,40}$/.test(type) ? type : undefined;
  // Signing in, or accepting the agreement, comes back to the same filter: an old
  // /profile/saints address, sent here as ?type=SAINT, kept it only for a member.
  const here = filterKey ? `/profile/favorites?type=${filterKey}` : "/profile/favorites";
  const user = await requireUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(here)}`);
  await requireAgreementForPage(user.id, here);
  const { t, locale } = await getTranslator();

  const rows = await listSavedContent(user.id);
  const items: FavoriteItem[] = rows.map((row) => {
    const group = groupOf(row.contentType);
    return {
      id: row.id,
      contentType: row.contentType,
      kind: SAVED_ROUTE_SEGMENT[savedKindOf(row.contentType)],
      group: group.key,
      slug: row.slug,
      title: row.title,
      // Shown as published: in English, but for a Latin title or a parish's own name.
      lang:
        row.contentType === "PARISH"
          ? undefined
          : englishWhereUntranslated(locale, row.title, row.title),
      href: publicRouteFor(row.contentType, row.slug).slugPath,
      // A Doctor of the Church is said in the word for a woman or a man.
      typeLabel:
        group.key === "DOCTOR" ? itemTypeLabel("Doctor of the Church", t, row.slug) : t(group.one),
      savedAt: row.savedAt.toISOString(),
    };
  });
  // "All", then only the groups this member has saved something in.
  const filters: FavoriteFilter[] = [
    { key: "ALL", label: t("ourLady.filter.all") },
    ...GROUPS.filter((group) => items.some((item) => item.group === group.key)).map((group) => ({
      key: group.key,
      label: t(group.label),
    })),
  ];

  return (
    <div>
      <ProfileBackLink label={t("common.back")} />
      <PageHero
        eyebrow={t("profile.title")}
        title={t("profile.tab.favorites")}
        subtitle={t("profile.favorites.intro")}
      />
      <FavoritesBrowser
        items={items}
        filters={filters}
        initialFilter={filterKey}
        labels={{
          filter: t("listFilter.favorites"),
          trigger: t("common.filter"),
          remove: t("profile.saved.remove"),
          cancel: t("common.cancel"),
          removeTitle: t("profile.saved.removeTitle"),
          removeBody: t("profile.saved.removeBody"),
          removeFailed: t("profile.favorites.removeFailed"),
          ...loggedOutLabels(t),
          counts: pluralForms(t, "profile.favorites.count"),
          locale,
          empty: t("profile.favorites.empty"),
          emptyFilter: t("profile.favorites.emptyFilter"),
        }}
      />
    </div>
  );
}
