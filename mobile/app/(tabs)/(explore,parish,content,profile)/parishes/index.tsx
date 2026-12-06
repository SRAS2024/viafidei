import { useRef, useState } from "react";
import { Linking, View } from "react-native";

import { announce } from "@/a11y";
import { useApiResource } from "@/api/hooks";
import { usePagedList } from "@/api/paged";
import type { Catalog, NearPage, ParishSummary } from "@/api/types";
import { Box, BoxRow, Card, Focusable, Notice, Screen, Text } from "@/components";
import { deviceLocaleTags, useT } from "@/i18n";
import { SetParishBox } from "@/parish/ParishDetailExtras";
import { openExternal, pathForItem } from "@/routes/links";
import { useNav } from "@/routes/nav";
import { usesMiles } from "@/screens/distance";
import {
  findParishesNear,
  parishCardLines,
  parishDirectionsUrl,
  type NearProblem,
} from "@/screens/parishes";
import {
  FilterControl,
  ListNotices,
  MoreFooter,
  usePullToRefresh,
  useSectionHero,
} from "@/screens/SectionParts";
import { useListState } from "@/store/lists";
import { gridColumnsFor, useWindowClass } from "@/theme";
import { site, space } from "@/theme/tokens";

const OSM_COPYRIGHT = "https://www.openstreetmap.org/copyright";

type Near =
  | { state: "idle" }
  | { state: "asking" }
  | { state: "done"; page: NearPage }
  | { state: "problem"; problem: NearProblem };

/**
 * A parish in the directory, as the website's ParishCard "list": its name (the card's link
 * to its page), the kind of church, how far it is once the reader has located themselves,
 * where it is, then the card's boxes: Directions (the website's) and Set as my parish (E7).
 */
function ParishListCard({ p, miles, fill }: { p: ParishSummary; miles: boolean; fill: boolean }) {
  const t = useT();
  const router = useNav();
  const { kind, distance, address } = parishCardLines(p, t, miles);
  const maps = parishDirectionsUrl(p.location);
  return (
    <Card
      title={p.title}
      subtitle={kind ?? undefined}
      meta={[distance]}
      excerpt={address.length ? address.join("\n") : undefined}
      onPress={() =>
        router.push(
          pathForItem({ type: "parish", slug: p.slug, title: p.title }) ?? `/parishes/${p.slug}`,
        )
      }
      fill={fill}
      testID={`parish-card-${p.slug}`}
      trailing={
        <BoxRow>
          {maps ? (
            <Box
              label={t("parish.directions")}
              spokenLabel={t("parishes.directionsTo", { name: p.title })}
              hint={t("parish.directionsHint")}
              onPress={() => openExternal(maps)}
              testID={`directions-${p.slug}`}
            />
          ) : null}
          {/* E7: the app's own box on the card, after the website's. */}
          <SetParishBox
            named
            parish={{
              id: p.id,
              slug: p.slug,
              title: p.title,
              designationLabel: p.designationLabel,
              place: p.place ?? null,
              country: p.country ?? null,
              url: p.url,
            }}
          />
        </BoxRow>
      }
    />
  );
}

/**
 * Parishes (1.2, the website's /parishes; listed under Sacraments in the menu): the page's
 * opening, then the locator (the kind of church, and Use my location, which asks only when
 * tapped and then lists the nearest with how far each is), then the directory as the
 * website's cards with Show more, and the OpenStreetMap credit its licence asks for. The
 * search is the Explore header's, which looks among the parishes.
 */
export default function ParishesScreen() {
  const t = useT();
  const { heroRef, title, hero } = useSectionHero("parishes");
  const catalog = useApiResource<Catalog>("/catalog");
  const meta = catalog.data?.sections.find((s) => s.key === "parishes");
  const [state, setState] = useListState("parishes");
  const filter = state.filter ?? null;
  const list = usePagedList<ParishSummary>("/parishes", {
    filter: filter ?? undefined,
    pageSize: 30,
  });
  const miles = usesMiles(t.locale, deviceLocaleTags());
  const [near, setNear] = useState<Near>({ state: "idle" });
  const asked = useRef(0);
  const refreshControl = usePullToRefresh(list.items, list.error, list.reload);
  const { windowClass, multiColumn } = useWindowClass();
  const numColumns = gridColumnsFor(windowClass, multiColumn);
  const located = near.state === "done" ? near.page : null;
  const shown = located ? located.items : list.items;
  const filters = meta?.filters ?? [];

  // As the website's: never disabled and never renamed, so a second tap simply asks again
  // and the name the screen reader said is the one that stays focused.
  const locate = () => {
    const mine = ++asked.current;
    setNear({ state: "asking" });
    void findParishesNear().then((r) => {
      if (mine !== asked.current) return;
      if (typeof r === "string") {
        setNear({ state: "problem", problem: r });
        return;
      }
      setNear({ state: "done", page: r });
      announce(
        r.items.length ? t("parish.nearFound", { count: r.items.length }) : t("parish.nearNone"),
      );
    });
  };

  const head = (
    <>
      {hero}
      <View
        style={{
          paddingHorizontal: space.gutter,
          paddingBottom: site.heroBottom,
          gap: space.close,
        }}
        testID="parish-locator"
      >
        {filters.length && !located ? (
          <FilterControl
            label={t("site:listFilter.parishes")}
            filters={filters.map((f) => ({ key: f.key, label: f.label, count: f.count }))}
            value={filter}
            allowAll
            onChange={(k) => setState({ filter: k })}
          />
        ) : null}
        <BoxRow align="center">
          <Box label={t("site:parishes.locate.button")} onPress={locate} testID="use-my-location" />
        </BoxRow>
        {/* Always on the page, so each new answer is said. */}
        <View accessibilityLiveRegion="polite" style={{ alignItems: "center", gap: space.hair }}>
          {near.state === "asking" ? (
            <Text variant="meta" tone="faint" style={{ textAlign: "center" }}>
              {t("site:parishes.locate.locating")}
            </Text>
          ) : null}
          {located ? (
            <Text variant="meta" tone="faint" style={{ textAlign: "center" }} testID="near-line">
              {[
                located.items.length
                  ? t("parish.nearFound", { count: located.items.length })
                  : t("parish.nearNone"),
                located.widened
                  ? located.radiusKm == null
                    ? t("parish.widenedAnywhere")
                    : t("parish.widened", { km: located.radiusKm })
                  : null,
              ]
                .filter(Boolean)
                .join(" ")}
            </Text>
          ) : null}
        </View>
        {located ? (
          <BoxRow align="center">
            <Box
              label={t("parishes.showDirectory")}
              onPress={() => {
                asked.current++;
                setNear({ state: "idle" });
              }}
              testID="show-directory"
            />
          </BoxRow>
        ) : null}
        {near.state === "problem" ? (
          <Notice
            live
            tone={near.problem === "failed" ? "error" : undefined}
            text={
              near.problem === "failed"
                ? t("site:parishes.locate.lookupFailed")
                : t("parish.locationDenied")
            }
            action={
              <BoxRow>
                <Box
                  label={
                    near.problem === "denied-final"
                      ? t("parish.openSettings")
                      : t("site:parishes.locate.tryAgain")
                  }
                  onPress={() =>
                    near.problem === "denied-final" ? void Linking.openSettings() : locate()
                  }
                  testID="locate-again"
                />
              </BoxRow>
            }
          />
        ) : null}
      </View>
      {located ? null : (
        <ListNotices
          status={list.status}
          error={list.error}
          offline={Boolean(list.offline)}
          count={list.items.length}
          title={title}
          cards
          reload={list.reload}
        />
      )}
    </>
  );

  return (
    <Screen<ParishSummary>
      header="explore"
      searchSection="parishes"
      title={title}
      titleHidden
      headingRef={heroRef}
      testID="screen-parishes"
      refreshControl={refreshControl}
      wide={numColumns > 1}
      list={{
        data: shown,
        keyExtractor: (p) => `${located ? "near" : "dir"}:${p.id}`,
        gap: site.gridGap,
        numColumns,
        renderItem: (p) => (
          <View style={numColumns > 1 ? { flex: 1 } : { paddingHorizontal: space.gutter }}>
            <ParishListCard p={p} miles={miles} fill={numColumns > 1} />
          </View>
        ),
        footer: (
          <>
            {located ? null : (
              <MoreFooter
                hasMore={list.hasMore}
                loadingMore={list.loadingMore}
                moreFailed={Boolean(list.moreError)}
                onMore={list.loadMore}
                shown={list.items.length}
                total={list.page?.total ?? 0}
              />
            )}
            {shown.length ? (
              // The directory's records come from OpenStreetMap, whose licence asks for this
              // credit wherever its data is shown.
              <View style={{ paddingHorizontal: space.gutter, paddingBottom: space.wide }}>
                <Focusable
                  accessibilityRole="link"
                  accessibilityLabel={t("parish.mapCredit")}
                  accessibilityHint={t("common.opensBrowser")}
                  onPress={() => openExternal(OSM_COPYRIGHT)}
                  style={{ minHeight: 44, justifyContent: "center", alignSelf: "center" }}
                  testID="osm-credit"
                >
                  <Text variant="meta" tone="faint" style={{ textDecorationLine: "underline" }}>
                    {t("parish.mapCredit")}
                  </Text>
                </Focusable>
              </View>
            ) : null}
          </>
        ),
      }}
    >
      {head}
    </Screen>
  );
}
