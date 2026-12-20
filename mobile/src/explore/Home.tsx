import { type ReactNode, type RefObject, useState } from "react";
import { Platform, type TextLayoutEvent, useWindowDimensions, View } from "react-native";

import { mainLanguage, spoken, spokenHeading, useVoiceFor, type ViewRef } from "@/a11y";
import { useApiResource } from "@/api/hooks";
import type {
  ItemDetail,
  ItemSummary,
  LiturgicalDay,
  PrayerBody,
  Readings,
  Today,
} from "@/api/types";
import type { PrayAlongTarget } from "@/audio";
import { Button } from "@/components/Button";
import { Focusable, pressedLook } from "@/components/Focusable";
import { Notice } from "@/components/Notice";
import { PrayAlongPlayer } from "@/components/PrayAlongPlayer";
import { Text } from "@/components/Text";
import { laidOutBroken, useWholeWords } from "@/components/wholeWords";
import { useHours } from "@/hours/availability";
import { useT, type MessageKey } from "@/i18n";
import { contentLang } from "@/i18n/content";
import { formatNumber } from "@/i18n/format";
import { pathForItem } from "@/routes/links";
import { useNav } from "@/routes/nav";
import { massOf } from "@/screens/DayView";
import { celebrationWords, dayObligation } from "@/screens/dayWords";
import { massLabel } from "@/screens/liturgyWords";
import { useTheme } from "@/theme";
import { space } from "@/theme/tokens";
import {
  EntryCard,
  EntryCardPlaceholder,
  Grid,
  HomeCard,
  LinkAction,
  LinkRows,
  railColumnsAt,
  SectionHead,
  SkeletonLine,
  Subhead,
} from "./HomeParts";
import {
  cardMeta,
  dayFacts,
  FEATURED_COUNT,
  HOME_HOURS,
  prayerExcerpt,
  QUICK_LINKS,
  railColumns,
  SAINTS_SHOWN,
  todayHeadingParts,
} from "./homeWords";
import { goToTab, usePageNavigation } from "./navigation";

/**
 * The Explore main page's sections (E1), in the website home page's order and look
 * (src/app/page.tsx): the hero, I. Begin here, II. the day (the readings' facts, the prayer of
 * the day, the day's saints, and the app's Hours), III. Featured prayers, IV. the tagline with
 * the two closing panels. Everything 1.1's Today tab had stays a tap away: the readings and the
 * Mass or vigil choice (the calendar page), the saints, the prayer with Pray along, the Hours.
 */

/**
 * A fact's name on Today: in its column beside the value, or, when the column is too narrow
 * for one of its words, across the whole row with the value below it. A name never breaks
 * inside a word: the German iPad store picture showed "Wochentagslesej / ahr" in the column.
 * Its own lines are read as for the buttons (useWholeWords); a wider window or a smaller text
 * size gives the column back. 1.4: at the usual text size the card first gives all its names a
 * wider column (`onWide`, then `wide`), so the value stays beside its name.
 */
export function FactName({
  text,
  wide = false,
  onWide,
}: {
  text: string;
  wide?: boolean;
  onWide?: () => void;
}) {
  const own = useWholeWords(text);
  const { whole } = own;
  const onTextLayout =
    onWide && !wide
      ? (e: TextLayoutEvent) => {
          if (laidOutBroken(text, e.nativeEvent.lines)) onWide();
        }
      : own.onTextLayout;
  const oneWord = !/\s/u.test(text.trim());
  return (
    <Text
      variant="fieldLabel"
      tone="faint"
      onTextLayout={onTextLayout}
      // Across the whole row a single word that is still too wide is set just small enough.
      numberOfLines={whole && oneWord ? 1 : undefined}
      adjustsFontSizeToFit={whole && oneWord ? true : undefined}
      style={{ width: whole ? "100%" : wide ? "50%" : "42%", paddingTop: 2 }}
      testID="home-fact-name"
    >
      {text}
    </Text>
  );
}

/** The hero (HomeHero.tsx): the tagline, a short rule, the page's title, the lede, two buttons. */
export function HomeHero({ headingRef }: { headingRef: RefObject<ViewRef | null> }) {
  const t = useT();
  const nav = useNav();
  const navigation = usePageNavigation();
  const { colors } = useTheme();
  return (
    <View style={{ alignItems: "center", paddingTop: 4 }} testID="home-hero">
      <Text variant="subsection" italic tone="soft" style={{ textAlign: "center" }}>
        {t("site:brand.tagline")}
      </Text>
      <View
        aria-hidden
        style={{
          height: 1,
          width: 56,
          marginVertical: 12,
          backgroundColor: colors.ink,
          opacity: 0.4,
        }}
      />
      <View
        ref={headingRef}
        accessible
        accessibilityRole="header"
        accessibilityLabel={spokenHeading(t("site:home.title"), Platform.OS)}
        testID="home-title"
      >
        <Text
          variant="display"
          style={{ textAlign: "center" }}
          textBreakStrategy="balanced"
          lineBreakStrategyIOS="push-out"
        >
          {t("site:home.title")}
        </Text>
      </View>
      <Text
        variant="lede"
        tone="soft"
        style={{ textAlign: "center", marginTop: 16, maxWidth: 640 }}
        textBreakStrategy="balanced"
      >
        {t("site:home.lede")}
      </Text>
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          justifyContent: "center",
          gap: space.close,
          marginTop: space.wide,
          alignSelf: "stretch",
        }}
      >
        <View style={{ flexGrow: 0, flexShrink: 1, flexBasis: 240, minWidth: 200 }}>
          <Button
            label={t("site:home.ctaExplore")}
            block
            testID="home-explore-prayers"
            onPress={() => nav.push("/explore/prayers")}
          />
        </View>
        <View style={{ flexGrow: 0, flexShrink: 1, flexBasis: 240, minWidth: 200 }}>
          <Button
            label={t("site:home.ctaProfile")}
            variant="secondary"
            block
            testID="home-profile"
            // Profile itself, also when one of its pages is open in its tab.
            onPress={() => {
              if (!goToTab(navigation, "(profile)")) nav.navigate("/profile");
            }}
          />
        </View>
      </View>
    </View>
  );
}

/** I. Begin here (HomeBeginHere.tsx): the welcome beside the first five places to go (44rem). */
export function HomeBeginHere({ wide }: { wide: boolean }) {
  const t = useT();
  const nav = useNav();
  const { colors } = useTheme();
  return (
    <View testID="home-begin">
      <SectionHead n={1} title={t("site:home.quickLinks.title")} />
      <HomeCard padded={false}>
        <View style={{ flexDirection: wide ? "row" : "column" }}>
          <View
            style={{
              flex: wide ? 5 : undefined,
              justifyContent: "center",
              paddingVertical: wide ? 32 : space.wide,
              paddingHorizontal: wide ? 32 : 22,
            }}
          >
            <Subhead>{t("site:home.newcomer.title")}</Subhead>
            <Text variant="body" tone="soft">
              {t("site:home.newcomer.body")}
            </Text>
            <View style={{ marginTop: 20, alignItems: "flex-start" }}>
              <Button
                label={t("site:nav.spiritualLife")}
                testID="home-spiritual-life"
                onPress={() => nav.push("/explore/spiritual-life")}
              />
            </View>
          </View>
          <View
            style={{
              flex: wide ? 7 : undefined,
              justifyContent: "center",
              paddingHorizontal: 22,
              paddingVertical: space.tight,
              borderTopWidth: wide ? 0 : 1,
              borderLeftWidth: wide ? 1 : 0,
              borderColor: colors.rule,
            }}
          >
            <LinkRows
              testID="home-quick-links"
              rows={QUICK_LINKS.map((link) => ({
                key: link.href,
                label: t(link.key),
                testID: `home-ql-${link.href.split("/").pop()}`,
                onPress: () => nav.push(link.href),
              }))}
            />
          </View>
        </View>
      </HomeCard>
    </View>
  );
}

/**
 * Pray along from the prayer of the day (1.1's Today feature), in the part's own place: the
 * same boxes as on the prayer's own page (PrayAlongBox: the round megaphone, then Pause or
 * Resume with a round Stop, and Voice and speed), the state in words under them.
 */
function HomePrayAlong({
  target,
  title,
  path,
}: {
  target: PrayAlongTarget;
  title: string;
  path: string | null;
}) {
  return (
    <View style={{ marginTop: space.close }}>
      <PrayAlongPlayer
        target={target}
        title={title}
        heading={false}
        path={path ?? undefined}
        testID="home-pray-along"
      />
    </View>
  );
}

/**
 * The anticipated Masses a day's readings offer besides the one shown (the website's
 * massOptions(date).slice(1)): this evening's vigil on a Saturday or the eve of a holy day.
 * Pure and tested.
 */
export function otherMasses(
  readings: Readings | null | undefined,
): { mass: NonNullable<Readings["masses"]>[number]; which: "vigil" | "day" }[] {
  const masses = readings?.masses ?? [];
  if (masses.length < 2) return [];
  const shown = Math.max(
    0,
    masses.findIndex((m) => m.isActive),
  );
  return masses.flatMap((mass, i) => {
    const which = i === shown ? null : massOf(mass.url);
    return which ? [{ mass, which }] : [];
  });
}

/**
 * Section II's first part (LiturgicalToday.tsx): the day's facts and the way to its readings.
 * "Read today's Mass readings" opens the calendar at the readings (the screen reader lands on
 * them, as the website opens the readings page); the anticipated Masses follow it, as on the
 * website, each opening the calendar at the readings with that Mass chosen.
 */
function ReadingsPart({
  day,
  date,
  readings,
  loading,
  split = false,
}: {
  day: LiturgicalDay | null;
  date: string;
  readings: Readings | null;
  loading: boolean;
  /**
   * Across the section's row (two columns, 40rem): split in two inside, as the website's
   * .vf-home-part--readings: the day and its facts on the left, the way to the readings and
   * the calendar's link on the right (read in that order).
   */
  split?: boolean;
}) {
  const t = useT();
  const nav = useNav();
  const voice = useVoiceFor();
  const facts = day ? dayFacts(day, t) : [];
  // The names' column, wider once one of their words did not fit it (FactName).
  const { fontScale, width } = useWindowDimensions();
  const factsKey = `${fontScale}|${width}|${facts.map((f) => f.label).join("|")}`;
  const [wideAt, setWideAt] = useState<string | null>(null);
  const wide = wideAt === factsKey;
  const name = day ? celebrationWords(t, day.celebration, day.lang) : null;
  const obligation = day ? dayObligation(t, day) : null;
  const others = day ? otherMasses(readings) : [];
  const about = (
    <>
      {day ? (
        // The app's addition: the day's celebration, as 1.1's Today opened with it.
        <View
          accessible
          accessibilityLanguage={voice(name?.lang)}
          testID="home-celebration"
          style={{ marginBottom: space.close }}
        >
          <Text variant="rowTitle" lang={name?.lang}>
            {name?.text}
          </Text>
          {obligation ? (
            <Text variant="meta" weight="medium" lang={obligation.lang} style={{ marginTop: 2 }}>
              {obligation.text}
            </Text>
          ) : null}
        </View>
      ) : null}
      <View style={{ gap: space.tight }} testID="home-facts">
        {day
          ? facts.map((f) => (
              <View
                key={f.key}
                accessible
                accessibilityLabel={spoken(t("explore.fact", { label: f.label, value: f.value }))}
                testID={`home-fact-${f.key}`}
                style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 16 }}
              >
                <FactName
                  text={f.label}
                  wide={wide}
                  onWide={fontScale <= 1 ? () => setWideAt(factsKey) : undefined}
                />
                <Text variant="factValue" style={{ flex: 1, minWidth: wide ? 96 : 120 }}>
                  {f.value}
                </Text>
              </View>
            ))
          : loading
            ? [0, 1, 2, 3].map((i) => <SkeletonLine key={i} width={i % 2 ? "50%" : "80%"} />)
            : null}
      </View>
    </>
  );
  const go = (
    <View style={{ marginTop: split ? 0 : 14, maxWidth: 384 }} testID="home-readings-go">
      <Button
        label={t("site:home.readings.read")}
        block
        testID="home-read-readings"
        onPress={() => nav.push(`/calendar?date=${date}&part=readings`)}
      />
      {others.map(({ mass, which }) => (
        <LinkAction
          key={mass.url}
          label={massLabel(t, mass, date)}
          testID={`home-mass-${which}`}
          onPress={() => nav.push(`/calendar?date=${date}&mass=${which}&part=readings`)}
        />
      ))}
    </View>
  );
  const calendar = (
    <View style={{ paddingTop: split ? 10 : space.close }}>
      <LinkAction
        label={t("site:home.readings.calendar")}
        testID="home-open-calendar"
        onPress={() => nav.push("/calendar")}
      />
    </View>
  );
  return (
    <HomeCard testID="home-readings">
      <Subhead ruled>{t("site:home.readings.title")}</Subhead>
      {split ? (
        // The website's two inner columns, 4rem apart.
        <View style={{ flexDirection: "row", columnGap: 64 }} testID="home-readings-split">
          <View style={{ flex: 1, minWidth: 0 }}>{about}</View>
          <View style={{ flex: 1, minWidth: 0 }}>
            {go}
            {calendar}
          </View>
        </View>
      ) : (
        <>
          {about}
          {go}
          <View style={{ flexGrow: 1 }} />
          {calendar}
        </>
      )}
    </HomeCard>
  );
}

/**
 * Section II's second part (HomePrayerOfTheDay.tsx): the day's prayer as the website shows it
 * (its title, its category, its first lines in italics), then the app's Pray along.
 */
function PrayerPart({ item, loading }: { item: ItemSummary | null; loading: boolean }) {
  const t = useT();
  const nav = useNav();
  const { fontScale } = useWindowDimensions();
  const path = item ? pathForItem(item) : null;
  // The prayer's own page gives its category, its words and whether it can be prayed aloud.
  const detail = useApiResource<ItemDetail<PrayerBody>>(
    item?.type === "prayer" ? `/items/prayer/${encodeURIComponent(item.slug)}` : null,
  );
  const pa = detail.data?.prayAlong;
  const target: PrayAlongTarget | null = pa
    ? { kind: pa.kind as PrayAlongTarget["kind"], slug: pa.slug, day: pa.day, set: pa.set }
    : null;
  const body = detail.data?.body ?? null;
  // The category in the reader's language ("General" names none), never the kind line.
  const meta = body?.categoryLabel?.trim() || (item ? cardMeta(item, t) : null);
  const voice = useVoiceFor();
  const lang = item ? contentLang(t.locale, item) : undefined;
  const excerpt = item?.excerpt ? { text: item.excerpt, lang } : prayerExcerpt(body);
  const reading = item?.type === "prayer" && !body && detail.status === "loading";
  const open = () => {
    if (path) nav.push(path);
  };
  return (
    <HomeCard testID="home-prayer">
      <Subhead ruled>{t("site:home.prayerOfDay.title")}</Subhead>
      {item ? (
        <>
          <Focusable
            accessibilityRole="link"
            accessibilityLabel={spoken(
              [item.title, meta, excerpt?.text].filter(Boolean).join(". "),
            )}
            accessibilityLanguage={voice(
              mainLanguage([{ text: item.title, lang }, { text: meta }, { ...excerpt }]),
            )}
            testID="home-prayer-link"
            onPress={open}
            style={({ pressed }) => pressedLook(pressed, true)}
          >
            {/* The title in ink, as the website's card (its link colour is for the pointer). */}
            <Text variant="cardTitle" lang={lang}>
              {item.title}
            </Text>
            {meta ? (
              <Text variant="meta" tone="faint" style={{ marginTop: 6 }} testID="home-prayer-meta">
                {meta}
              </Text>
            ) : null}
            {excerpt ? (
              <Text
                variant="note"
                tone="soft"
                italic
                lang={excerpt.lang && excerpt.lang !== t.locale ? excerpt.lang : undefined}
                style={{ marginTop: space.tight }}
                numberOfLines={fontScale > 1.3 ? undefined : 4}
                testID="home-prayer-excerpt"
              >
                {excerpt.text}
              </Text>
            ) : reading ? (
              // The words' room while they are read, so Pray along does not jump down.
              <View aria-hidden style={{ marginTop: space.tight }}>
                <SkeletonLine width="25%" />
                <SkeletonLine />
                <SkeletonLine width="90%" />
                <SkeletonLine width="75%" />
              </View>
            ) : null}
          </Focusable>
          {target ? <HomePrayAlong target={target} title={item.title} path={path} /> : null}
          <View style={{ flexGrow: 1 }} />
          <View style={{ paddingTop: space.close }}>
            <LinkAction
              label={t("site:home.prayerOfDay.prayInFull")}
              hidden
              testID="home-pray-in-full"
              onPress={open}
            />
          </View>
        </>
      ) : loading ? (
        <View aria-hidden>
          <SkeletonLine width="90%" height={20} />
          <SkeletonLine width="60%" height={20} />
          <SkeletonLine width="25%" />
          <SkeletonLine />
          <SkeletonLine width="75%" />
        </View>
      ) : (
        <LinkAction
          label={t("site:home.prayerOfDay.browse")}
          testID="home-browse-prayers"
          onPress={() => nav.push("/explore/prayers")}
        />
      )}
    </HomeCard>
  );
}

/** Section II's third part (HomeToday.tsx): up to five of the day's saints. */
function SaintsPart({
  saints,
  loading,
  failed,
}: {
  saints: ItemSummary[] | null;
  loading: boolean;
  failed: boolean;
}) {
  const t = useT();
  const nav = useNav();
  const shown = (saints ?? []).slice(0, SAINTS_SHOWN);
  const more = (saints?.length ?? 0) - shown.length;
  return (
    <HomeCard testID="home-saints">
      <Subhead ruled>{t("site:saints.today.title")}</Subhead>
      {failed ? (
        <Text variant="note" tone="soft">
          {t("site:home.saints.error")}
        </Text>
      ) : saints && shown.length ? (
        <>
          <LinkRows
            compact
            testID="home-saints-list"
            rows={shown.map((s) => ({
              key: s.id,
              label: s.title,
              lang: contentLang(t.locale, s),
              testID: `home-saint-${s.slug}`,
              onPress: () => {
                const p = pathForItem(s);
                if (p) nav.push(p);
              },
            }))}
          />
          <View style={{ flexGrow: 1 }} />
          <View style={{ paddingTop: space.close }}>
            <LinkAction
              label={
                more > 0
                  ? t("site:home.saints.seeMore", { count: formatNumber(more, t.locale) })
                  : t("site:home.saints.fullList")
              }
              testID="home-saints-more"
              // The calendar's day lists every saint of the feast (the website's /saints/today).
              onPress={() => nav.push("/calendar")}
            />
          </View>
        </>
      ) : saints ? (
        <View style={{ gap: space.tight }}>
          <Text variant="note" tone="soft">
            {t("site:home.saints.none")}
          </Text>
          <LinkAction
            label={t("site:home.saints.browseAll")}
            testID="home-saints-browse"
            onPress={() => nav.push("/explore/saints")}
          />
        </View>
      ) : loading ? (
        <View aria-hidden>
          {(["60%", "80%", "50%", "75%", "60%"] as const).map((w, i) => (
            <SkeletonLine key={i} width={w} height={16} />
          ))}
        </View>
      ) : null}
    </HomeCard>
  );
}

/** The app's fourth part, once the Hours are served: the principal Hours (1.1's Today). */
function HoursPart() {
  const t = useT();
  const nav = useNav();
  const available = useHours((s) => s.available);
  if (!available) return null;
  return (
    <HomeCard testID="home-hours">
      <Subhead ruled>{t("site:label.guide.liturgyOfTheHours")}</Subhead>
      <LinkRows
        compact
        rows={HOME_HOURS.map((h) => ({
          key: h,
          label: t(`hours.${h}` as MessageKey),
          testID: `home-hours-${h}`,
          onPress: () => nav.push(`/hours/${h}`),
        }))}
      />
    </HomeCard>
  );
}

/**
 * II. The day (HomeTodaySection.tsx): the reader's date as the heading, then the readings'
 * facts, the prayer of the day and the day's saints as balanced parts (three across on a wide
 * window, the readings above the other two on a medium one), then the Hours.
 */
export function HomeTodaySection({
  date,
  data,
  loading,
  failed,
  notices,
  headingRef,
  columns,
  dateOneLine = false,
}: {
  date: string;
  data: Today | null;
  loading: boolean;
  failed: boolean;
  /** The day's notices (offline, the calendar not served, a failure with Retry). */
  notices?: ReactNode;
  /** The day's heading: the screen reader's place once trying again has worked. */
  headingRef?: RefObject<ViewRef | null>;
  columns: number;
  /** The date on one line (dateOnOneLine): else the weekday takes its own, as on a phone. */
  dateOneLine?: boolean;
}) {
  const t = useT();
  const heading = todayHeadingParts(date, t.locale);
  const cal = data?.calendar ?? null;
  const readings = (
    <ReadingsPart
      key="readings"
      day={data?.day ?? null}
      date={date}
      readings={data?.readings ?? null}
      loading={loading}
      split={columns === 2}
    />
  );
  const prayer = (
    <PrayerPart key="prayer" item={data?.prayerOfTheDay ?? null} loading={loading && !data} />
  );
  const saints = (
    <SaintsPart
      key="saints"
      saints={data ? (data.saints ?? []) : null}
      loading={loading}
      failed={failed && !data}
    />
  );
  return (
    <View testID="home-today">
      <SectionHead
        n={2}
        title={heading.whole}
        lines={dateOneLine ? [heading.oneLine] : [heading.first, heading.second]}
        headingRef={headingRef}
        testID="home-date"
      />
      {notices}
      {cal && !cal.available ? (
        <View style={{ marginBottom: space.gutter }}>
          <Notice text={cal.message ?? t("calendar.notAvailable")} testID="church-unavailable" />
        </View>
      ) : null}
      {cal?.note ? (
        <View style={{ marginBottom: space.gutter }}>
          <Notice text={cal.note} />
        </View>
      ) : null}
      <View style={{ gap: 20 }}>
        {columns >= 3 ? (
          <Grid columns={3}>{[readings, prayer, saints]}</Grid>
        ) : columns === 2 ? (
          <>
            {readings}
            <Grid columns={2}>{[prayer, saints]}</Grid>
          </>
        ) : (
          <>
            {readings}
            {prayer}
            {saints}
          </>
        )}
        <HoursPart />
      </View>
    </View>
  );
}

/**
 * III. Featured prayers (HomeFeatured.tsx): the website's six prayers of the day as cards, each
 * with its category ("General" names none). `items` null: their shapes while the library is read.
 */
export function HomeFeatured({ items, width }: { items: ItemSummary[] | null; width: number }) {
  const t = useT();
  const nav = useNav();
  const { fontScale } = useWindowDimensions();
  const english = t.locale !== "en" ? "en" : undefined;
  const count = items?.length ?? FEATURED_COUNT;
  // The website's rail: six cards three across from 44rem (an iPad held upright), else one.
  const cols = railColumnsAt(railColumns(count), width, fontScale);
  return (
    <View testID="home-featured">
      <SectionHead n={3} title={t("site:home.featured.title")} />
      <Grid columns={cols} testID="home-featured-grid">
        {items
          ? items.map((p) => (
              <EntryCard
                key={p.id}
                testID={`home-featured-${p.slug}`}
                title={p.title}
                // The cards' titles are the stored English, as on the website.
                lang={p.translated ? undefined : english}
                meta={cardMeta(p, t)}
                action={t("site:common.open")}
                onPress={() => {
                  const path = pathForItem(p) ?? `/prayers/${encodeURIComponent(p.slug)}`;
                  nav.push(path);
                }}
              />
            ))
          : Array.from({ length: FEATURED_COUNT }, (_, i) => (
              <EntryCardPlaceholder key={i} testID="home-featured-placeholder" />
            ))}
      </Grid>
    </View>
  );
}

/** IV. The tagline, with the two closing panels (HomeMission.tsx), side by side from 44rem. */
export function HomeMission({ wide }: { wide: boolean }) {
  const t = useT();
  const panel = (title: MessageKey, body: MessageKey, testID: string) => (
    <HomeCard key={testID} testID={testID}>
      <Subhead>{t(title)}</Subhead>
      <Text variant="body" tone="soft">
        {t(body)}
      </Text>
    </HomeCard>
  );
  return (
    <View testID="home-mission">
      <SectionHead n={4} title={t("site:brand.tagline")} />
      <Grid columns={wide ? 2 : 1}>
        {[
          panel("site:home.mission.title", "site:home.mission.body", "home-mission-panel"),
          panel("site:home.catholic.title", "site:home.catholic.body", "home-catholic-panel"),
        ]}
      </Grid>
    </View>
  );
}
