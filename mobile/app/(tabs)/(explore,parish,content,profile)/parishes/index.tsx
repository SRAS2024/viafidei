import { useRef, useState } from "react";
import { Linking, useWindowDimensions, View } from "react-native";

import { announce } from "@/a11y";
import { useApiResource } from "@/api/hooks";
import { usePagedList } from "@/api/paged";
import type { Catalog, NearPage, ParishSummary } from "@/api/types";
import { Box, BoxRow, Focusable, Notice, Screen, Text } from "@/components";
import { counted, deviceLocaleTags, useT } from "@/i18n";
import { formatNumber } from "@/i18n/format";
import { openExternal } from "@/routes/links";
import { usesMiles } from "@/screens/distance";
import { ParishListCard } from "@/screens/ParishListCard";
import { findParishesNear, type NearProblem } from "@/screens/parishes";
import {
  FilterControl,
  filterLabel,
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
 * Parishes (1.2, the website's /parishes; listed under Sacraments in the menu): the page's
 * opening, then the locator (the kind of church and Use my location with its pin, side by side
 * as the website's, filling the line on a phone; Use my location asks only when tapped and
 * then lists the nearest with how far each is), the directory's size under them, then the
 * directory as the website's cards with Show more, and the OpenStreetMap credit its licence
 * asks for. The search is the Explore header's, which looks among the parishes (keeping the
 * kind of church chosen here).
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
  // The website's locator row: on a phone the filter and the button fill the line together.
  const fillLine = useWindowDimensions().width < 720;
  // The directory's size, as the website's line under the controls: while the directory is
  // shown and runs past its first page (a shorter one is counted at a glance).
  const total = list.page?.total ?? 0;
  const directoryLine =
    near.state === "idle" && (list.page?.count ?? 1) > 1
      ? counted(t, "parishes.directoryCount", total)
      : null;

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
        r.items.length ? counted(t, "parish.nearFound", r.items.length) : t("parish.nearNone"),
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
        <View
          testID="locator-actions"
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            justifyContent: "center",
            gap: 10,
          }}
        >
          {filters.length && !located ? (
            <View style={{ flexGrow: fillLine ? 1 : 0 }}>
              <FilterControl
                label={t("site:listFilter.parishes")}
                filters={filters.map((f) => ({
                  key: f.key,
                  label: filterLabel(t, "parishes", f.key, f.label),
                  count: f.count,
                }))}
                value={filter}
                allowAll
                onChange={(k) => setState({ filter: k })}
                fill={fillLine}
              />
            </View>
          ) : null}
          {/* Never disabled and never renamed (the website's). */}
          <View style={{ flexGrow: fillLine ? 1 : 0 }}>
            <Box
              icon="pin"
              label={t("site:parishes.locate.button")}
              onPress={locate}
              testID="use-my-location"
            />
          </View>
        </View>
        {directoryLine ? (
          <Text
            variant="meta"
            tone="faint"
            style={{ textAlign: "center" }}
            testID="directory-count"
          >
            {directoryLine}
          </Text>
        ) : null}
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
                  ? counted(t, "parish.nearFound", located.items.length)
                  : t("parish.nearNone"),
                located.widened
                  ? located.radiusKm == null
                    ? t("parish.widenedAnywhere")
                    : t("parish.widened", { km: formatNumber(located.radiusKm, t.locale) })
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
                // No new page is announced when the directory comes back: its size is the word.
                if ((list.page?.count ?? 1) > 1) {
                  announce(counted(t, "parishes.directoryCount", total));
                }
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
