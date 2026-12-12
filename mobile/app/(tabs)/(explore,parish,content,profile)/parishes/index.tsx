import { useWindowDimensions, View } from "react-native";

import { announce } from "@/a11y";
import { useApiResource } from "@/api/hooks";
import { usePagedList } from "@/api/paged";
import type { Catalog, ParishSummary } from "@/api/types";
import { Box, BoxRow, Focusable, Screen, Text, useAnchors } from "@/components";
import { counted, deviceLocaleTags, useT } from "@/i18n";
import { nearLine, useParishesNear } from "@/parish/near";
import { LOCATOR, NearNotice } from "@/parish/NearNotice";
import { openExternal } from "@/routes/links";
import { usesMiles } from "@/screens/distance";
import { ParishListCard } from "@/screens/ParishListCard";
import {
  FilterControl,
  filterLabel,
  ListNotices,
  MoreFooter,
  usePullToRefresh,
  useSectionHero,
} from "@/screens/SectionParts";
import { useShowMore } from "@/screens/showMore";
import { useListState } from "@/store/lists";
import { gridColumnsFor, useTheme, useWindowClass } from "@/theme";
import { site, space } from "@/theme/tokens";

const OSM_COPYRIGHT = "https://www.openstreetmap.org/copyright";

/**
 * Back from the parishes near the phone to the directory. The button goes with them, so the screen
 * reader is put on Use my location; the directory's size is the word for what came.
 */
function ShowDirectory({ size, show }: { size: string | null; show: () => void }) {
  const t = useT();
  const anchors = useAnchors();
  return (
    <Box
      label={t("parishes.showDirectory")}
      onPress={() => {
        show();
        anchors.jumpTo(LOCATOR);
        if (size) announce(size);
      }}
      testID="show-directory"
    />
  );
}

/**
 * Parishes (1.2, the website's /parishes; listed under Sacraments in the menu): the page's
 * opening, then the locator (the kind of church and Use my location with its pin, side by side
 * as the website's, filling the line on a phone; Use my location asks only when tapped and
 * then lists the nearest with how far each is: useNear), the directory's size under them, then the
 * directory as the website's cards with Show more, and the OpenStreetMap credit its licence
 * asks for. The search is the Explore header's, which looks among the parishes (keeping the
 * kind of church chosen here).
 */
export default function ParishesScreen() {
  const t = useT();
  const { minTarget } = useTheme();
  const { heroRef, title, hero } = useSectionHero("parishes");
  const catalog = useApiResource<Catalog>("/catalog");
  const meta = catalog.data?.sections.find((s) => s.key === "parishes");
  const [state, setState] = useListState("parishes");
  const filter = state.filter ?? null;
  const list = usePagedList<ParishSummary>("/parishes", {
    filter: filter ?? undefined,
    pageSize: 30,
  });
  const more = useShowMore(list);
  const miles = usesMiles(t.locale, deviceLocaleTags());
  const near = useParishesNear();
  const moreNear = useShowMore(near.rows);
  const refreshControl = usePullToRefresh(list.reload, { saved: list.items.length > 0 });
  const { windowClass, multiColumn } = useWindowClass();
  const numColumns = gridColumnsFor(windowClass, multiColumn);
  const located = near.list;
  const shown = located ? located.items : list.items;
  const filters = meta?.filters ?? [];
  // The website's locator row: on a phone the filter and the button fill the line together.
  const fillLine = useWindowDimensions().width < 720;
  // The directory's size, as the website's line under the controls: while the directory is
  // shown and runs past its first page (a shorter one is counted at a glance).
  const total = list.page?.total ?? 0;
  const size = (list.page?.count ?? 1) > 1 ? counted(t, "parishes.directoryCount", total) : null;
  const directoryLine = near.asking || near.problem || located ? null : size;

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
          {/* As the website's: never disabled and never renamed, so a second tap simply asks again
              and the name the screen reader said is the one that stays focused. */}
          <View style={{ flexGrow: fillLine ? 1 : 0 }}>
            <Box
              icon="pin"
              label={t("site:parishes.locate.button")}
              onPress={() => void near.look()}
              testID={LOCATOR}
              anchorId={LOCATOR}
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
        {/* That it looks, and what it found: `locate` says each as it comes. */}
        {near.asking || located ? (
          <Text variant="meta" tone="faint" style={{ textAlign: "center" }} testID="near-line">
            {near.asking || !located
              ? t("site:parishes.locate.locating")
              : nearLine(t, located, miles)}
          </Text>
        ) : null}
        {located ? (
          <BoxRow align="center">
            <ShowDirectory size={size} show={near.forget} />
          </BoxRow>
        ) : null}
        {near.problem ? <NearNotice problem={near.problem} locate={near.locate} /> : null}
      </View>
      {located ? null : <ListNotices list={list} title={title} cards />}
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
            <ParishListCard
              ref={located ? moreNear.rowRef(p) : more.rowRef(p)}
              p={p}
              miles={miles}
              fill={numColumns > 1}
            />
          </View>
        ),
        footer: (
          <>
            {located ? (
              <MoreFooter list={near.rows} showMore={moreNear.showMore} />
            ) : (
              <MoreFooter list={list} showMore={more.showMore} />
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
                  style={{ minHeight: minTarget, justifyContent: "center", alignSelf: "center" }}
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
