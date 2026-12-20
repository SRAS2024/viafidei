import { useCallback, useRef, useState, useSyncExternalStore } from "react";
import { useWindowDimensions, View } from "react-native";

import { focusScreenReaderOn, type ViewRef } from "@/a11y";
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
import { useT } from "@/i18n";
import { useToday, watchTheDay } from "@/reminders/useToday";
import { dayResult, DayNotices } from "@/screens/DayView";
import { usePullToRefresh } from "@/screens/SectionParts";
import { deviceTimeZone } from "@/screens/time";
import { useSettings } from "@/store/settings";
import { space } from "@/theme/tokens";

const followUtc = (changed: () => void) => watchTheDay(changed, () => ["UTC"]);

/**
 * The Explore tab's main page (1.2, E1): the website's home page, section by section, with the
 * app's data. Its header is Explore's: the lockup, the bell (and its notifications), the ≡
 * menu. The page's heading is the hero's title; the day (section II) follows the phone's own
 * date, across midnight; pull to refresh asks again.
 */
export default function ExploreHome() {
  const t = useT();
  const { fontScale } = useWindowDimensions();
  const church = useSettings((s) => s.church);
  const headingRef = useRef<ViewRef>(null);
  const dayRef = useRef<ViewRef>(null);
  const date = useToday();
  // The website's featured prayers change with the day in UTC (its server's day).
  const dayKey = useSyncExternalStore(followUtc, () => featuredDayKey());
  const answer = useApiResource<Today>("/today", {
    query: { date, tz: deviceTimeZone(), church },
  });
  const { shown, failed } = dayResult(answer, date, church);
  const loading = answer.status === "loading";
  // Section III: the website's six of the day, from the whole prayer library.
  const library = usePrayerLibrary(dayKey);
  const { reload: reloadLibrary, failed: prayersMissing } = library;
  const { reload: reloadDay } = answer;
  // What asks for the day again asks for the prayers too, if they are missing; Refresh always does.
  const again = useCallback(() => {
    if (prayersMissing) reloadLibrary();
    return reloadDay();
  }, [prayersMissing, reloadLibrary, reloadDay]);
  const refresh = () => {
    reloadLibrary();
    return reloadDay();
  };
  const refreshControl = usePullToRefresh(refresh, {
    saved: shown !== null,
    server: t("error.generic"),
  });
  const featured = featuredCards(library.items, library.failed, dayKey);

  const [width, setWidth] = useState(0);
  // The website sizes each section by its content (the page less its gutters).
  const content = width > 0 ? width - 2 * space.gutter : 0;
  const columns = homeColumns(content, fontScale);
  const wide = homeWide(content, fontScale);
  const dateOneLine = dateOnOneLine(content, fontScale);

  return (
    <Screen
      header="explore"
      home
      title={t("tabs.explore")}
      titleHidden
      headingRef={headingRef}
      wide
      testID="screen-explore"
      refreshControl={refreshControl}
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
          notices={
            <DayNotices
              day={{ ...answer, reload: again }}
              failed={failed}
              shown={shown}
              onLoaded={() => focusScreenReaderOn(dayRef, 250)}
              // Round 5 (verify r4-offline r3, H1/H2): the featured prayers come from the prayer
              // library this phone keeps; while it is there, the page shows saved copies, and its
              // line says so offline, not the day's "this hasn't been saved…".
              part={library.items !== null}
            />
          }
        />
        <HomeFeatured items={featured} width={content} />
        <HomeMission wide={wide} />
      </View>
    </Screen>
  );
}
