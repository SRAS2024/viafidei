import { useEffect, useRef, useState } from "react";
import { RefreshControl, useWindowDimensions, View } from "react-native";

import type { ViewRef } from "@/a11y";
import { useApiResource } from "@/api/hooks";
import type { Today } from "@/api/types";
import { Screen } from "@/components";
import {
  HomeBeginHere,
  HomeFeatured,
  HomeHero,
  HomeMission,
  HomeTodaySection,
} from "@/explore/Home";
import { dateOnOneLine, homeColumns, homeWide } from "@/explore/HomeParts";
import { featuredCards, featuredDayKey } from "@/explore/homeWords";
import { usePrayerLibrary } from "@/explore/usePrayerLibrary";
import { haptics } from "@/feedback/haptics";
import { useT } from "@/i18n";
import { dayResult, DayNotices } from "@/screens/DayView";
import { refreshLabel } from "@/screens/SectionParts";
import { civilDate, deviceTimeZone } from "@/screens/time";
import { useSettings } from "@/store/settings";
import { useTheme } from "@/theme";
import { space } from "@/theme/tokens";

/**
 * The Explore tab's main page (1.2, E1): the website's home page, section by section, with the
 * app's data. Its header is Explore's: the lockup, the bell (and its notifications), the ≡
 * menu. The page's heading is the hero's title; the day (section II) follows the phone's own
 * date, across midnight; pull to refresh asks again.
 */
export default function ExploreHome() {
  const t = useT();
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const church = useSettings((s) => s.church);
  const headingRef = useRef<ViewRef>(null);
  const dayRef = useRef<ViewRef>(null);
  const [date, setDate] = useState(() => civilDate(new Date()));
  // The website's featured prayers change with the day in UTC (its server's day).
  const [dayKey, setDayKey] = useState(() => featuredDayKey());
  // A device left open past midnight moves on to the new day when it comes back.
  useEffect(() => {
    const id = setInterval(() => {
      const now = civilDate(new Date());
      setDate((d) => (d === now ? d : now));
      const key = featuredDayKey();
      setDayKey((k) => (k === key ? k : key));
    }, 60_000);
    return () => clearInterval(id);
  }, []);
  const today = useApiResource<Today>("/today", {
    query: { date, tz: deviceTimeZone(), church },
  });
  const { shown, failed } = dayResult(today, date, church);
  const loading = today.status === "loading";
  // Section III: the website's six of the day, from the whole prayer library.
  const library = usePrayerLibrary(dayKey);
  const featured = featuredCards(library.items, library.failed, dayKey);

  const [width, setWidth] = useState(0);
  // The website sizes each section by its content (the page less its gutters).
  const content = width > 0 ? width - 2 * space.gutter : 0;
  const columns = homeColumns(content, fontScale);
  const wide = homeWide(content, fontScale);
  const dateOneLine = dateOnOneLine(content, fontScale);

  const [refreshing, setRefreshing] = useState(false);
  const before = useRef<Today | null>(null);
  // The spinner stays until a fresh answer (or an error) arrives, at most ten seconds.
  useEffect(() => {
    if (!refreshing) return;
    if (today.data !== before.current || today.error) setRefreshing(false);
    const id = setTimeout(() => setRefreshing(false), 10_000);
    return () => clearTimeout(id);
  }, [refreshing, today.data, today.error]);

  return (
    <Screen
      header="explore"
      home
      title={t("tabs.explore")}
      titleHidden
      headingRef={headingRef}
      wide
      testID="screen-explore"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          tintColor={colors.accent}
          colors={[colors.accent]}
          accessibilityLabel={refreshLabel(t("today.refresh"))}
          onRefresh={() => {
            haptics.light();
            before.current = today.data;
            setRefreshing(true);
            setDate(civilDate(new Date()));
            setDayKey(featuredDayKey());
            today.reload();
            library.reload();
          }}
        />
      }
    >
      <View
        testID="home-page"
        onLayout={(e) => {
          const w = e.nativeEvent.layout.width;
          setWidth((v) => (Math.abs(v - w) < 0.5 ? v : w));
        }}
        style={{
          paddingHorizontal: space.gutter,
          paddingTop: space.wide,
          gap: columns > 1 ? space.sectionWide : space.section,
        }}
      >
        <HomeHero headingRef={headingRef} />
        <HomeBeginHere wide={wide} />
        <HomeTodaySection
          date={date}
          data={shown}
          loading={loading}
          failed={failed !== null}
          columns={columns}
          dateOneLine={dateOneLine}
          headingRef={dayRef}
          notices={<DayNotices day={today} failed={failed} shown={shown} heading={dayRef} />}
        />
        <HomeFeatured items={featured} width={content} />
        <HomeMission wide={wide} />
      </View>
    </Screen>
  );
}
