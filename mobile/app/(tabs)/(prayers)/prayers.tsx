import type { ReactNode } from "react";
import { useWindowDimensions, View } from "react-native";

import { useApiResource } from "@/api/hooks";
import type { Catalog } from "@/api/types";
import {
  Button,
  Card,
  Focusable,
  GroupedList,
  GroupedRow,
  Icon,
  Notice,
  Screen,
  Text,
} from "@/components";
import { useT, type MessageKey } from "@/i18n";
import { HUB_GROUPS } from "@/routes/hub";
import { useNav } from "@/routes/nav";
import { gridColumnsFor, inRows, useTheme, useWindowClass } from "@/theme";
import { LONG_WORD, longestWord } from "@/theme/layout";
import { radius, space } from "@/theme/tokens";

/** The guides the website names first (owner item 16). */
const FEATURED = [
  { slug: "how-to-pray-the-rosary", title: "hub.rosary" as const },
  { slug: "how-to-pray-the-divine-mercy-chaplet", title: "hub.chaplet" as const },
];

/**
 * A button drawn as a search field (DESIGN-1.1 §4.2): the magnifier and the placeholder; it
 * opens Search with the keyboard up. Spoken "Search, button. Opens search."
 */
function SearchFieldButton() {
  const t = useT();
  const router = useNav();
  const { colors, minTarget } = useTheme();
  const { fontScale } = useWindowDimensions();
  return (
    <Focusable
      testID="hub-search"
      accessibilityRole="button"
      accessibilityLabel={t("site:nav.search")}
      accessibilityHint={t("nav.searchHint")}
      onPress={() => router.push("/search")}
      style={({ pressed }) => ({
        minHeight: minTarget + 4,
        flexDirection: "row",
        alignItems: "center",
        gap: space.tight + 2,
        paddingHorizontal: space.close + 2,
        borderRadius: radius.control,
        borderWidth: 1,
        borderColor: colors.ruleControl,
        backgroundColor: pressed ? colors.surfacePressed : colors.surfaceInput,
      })}
    >
      <Icon
        name="search"
        size={Math.round(20 * Math.min(fontScale, 1.6))}
        color={colors.inkFaint}
      />
      {/* With large text the words wrap whole (never cut short); the button grows. */}
      <Text
        variant="input"
        tone="faint"
        style={{ flex: 1 }}
        numberOfLines={fontScale > 1.3 ? undefined : 2}
      >
        {t("hub.searchField")}
      </Text>
    </Focusable>
  );
}

/**
 * Prayers tab (DESIGN-1.1 §4.2): every section of the website, grouped as its menu, with
 * counts. A search field at the top, the two featured guides side by side, then each group
 * as a card of rows; on a tablet the groups stand in two columns (medium) or three
 * (expanded), read row by row; one column again with very large text.
 */
export default function PrayersHub() {
  const t = useT();
  const router = useNav();
  const { fontScale } = useWindowDimensions();
  const { windowClass, multiColumn } = useWindowClass();
  const catalog = useApiResource<Catalog>("/catalog");
  const counts = new Map(catalog.data?.sections.map((s) => [s.key, s.count]) ?? []);
  const perRow = gridColumnsFor(windowClass, multiColumn);
  // Side by side, unless the text is large or a title has a word too long for half a phone
  // ("Barmherzigkeitsrosenkranz"): then each card takes the whole width, no word broken.
  const featuredStacked =
    fontScale > 1.3 ||
    (windowClass === "compact" && FEATURED.some((f) => longestWord(t(f.title)) > LONG_WORD));

  const groups: { key: string; title: MessageKey; rows: ReactNode }[] = [
    ...HUB_GROUPS.map((g) => ({
      key: g.title,
      title: g.title,
      rows: g.sections.map((s) => {
        const count = counts.get(s.key);
        return (
          <GroupedRow
            key={s.key}
            testID={`hub-${s.key}`}
            title={t(s.title)}
            value={
              count != null ? t("hub.count", { count: count.toLocaleString(t.locale) }) : undefined
            }
            onPress={() => router.push(`/explore/${s.key}`)}
          />
        );
      }),
    })),
    {
      key: "calendar",
      title: "tabs.calendar" as MessageKey,
      rows: [
        <GroupedRow
          key="calendar"
          testID="hub-calendar"
          title={t("site:nav.liturgicalCalendar")}
          onPress={() => router.navigate("/calendar")}
        />,
      ],
    },
  ];

  return (
    <Screen
      title={t("site:nav.prayers")}
      lede={t("tabs.prayers.lede")}
      testID="screen-prayers"
      wide
    >
      <View style={{ paddingHorizontal: space.gutter, gap: space.gutter }}>
        <SearchFieldButton />
        {catalog.status === "error" && catalog.error && !catalog.data ? (
          <Notice
            tone={catalog.error.code === "offline" ? "offline" : "error"}
            text={catalog.error.code === "offline" ? t("hub.offline") : t("error.generic")}
            action={
              <Button variant="secondary" label={t("error.retry")} onPress={catalog.reload} />
            }
          />
        ) : null}
        {/* The two guides the website names first, side by side (stacked with large text). */}
        <View
          testID="hub-featured"
          style={{
            flexDirection: featuredStacked ? "column" : "row",
            gap: space.close,
          }}
        >
          {FEATURED.map((f) => (
            <View key={f.slug} style={featuredStacked ? undefined : { flex: 1 }}>
              <Card
                testID={`featured-${f.slug}`}
                title={t(f.title)}
                subtitle={t("hub.featuredDetail")}
                onPress={() => router.push(`/guides/${f.slug}`)}
                fill={!featuredStacked}
              />
            </View>
          ))}
        </View>
      </View>
      <View testID="hub-groups" style={{ paddingBottom: space.wide }}>
        {inRows(groups, perRow).map((row, r) => (
          <View
            key={r}
            testID={`hub-row-${r}`}
            style={
              perRow > 1
                ? {
                    flexDirection: "row",
                    alignItems: "flex-start",
                    paddingHorizontal: space.gutter,
                    gap: space.close,
                  }
                : undefined
            }
          >
            {row.map((g) => (
              <View key={g.key} style={perRow > 1 ? { flex: 1 } : undefined}>
                <GroupedList title={t(g.title)} inset={perRow === 1} testID={`hub-group-${g.key}`}>
                  {g.rows}
                </GroupedList>
              </View>
            ))}
            {/* An odd last row keeps the grid's column widths. */}
            {perRow > 1
              ? Array.from({ length: perRow - row.length }, (_, i) => (
                  <View key={`gap-${i}`} style={{ flex: 1 }} aria-hidden />
                ))
              : null}
          </View>
        ))}
      </View>
    </Screen>
  );
}
