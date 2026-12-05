import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState, type RefObject } from "react";
import { useWindowDimensions, View } from "react-native";

import { spoken, type ViewRef } from "@/a11y";
import { useApiResource, type ResourceState } from "@/api/hooks";
import type {
  ItemDetail,
  ItemSummary,
  LiturgicalDay,
  Readings,
  ReadingsResponse,
  Today,
} from "@/api/types";
import { getPlayer, targetKey, usePlayer, type PrayAlongTarget } from "@/audio";
import { isActiveState, noteOrigin, registerOnScreen } from "@/audio/nowPraying";
import {
  AnchorHeading,
  Button,
  ButtonRow,
  Card,
  Eyebrow,
  GroupedList,
  GroupedRow,
  JumpChips,
  lineHeightFor,
  normalizeLiturgicalColor,
  Notice,
  ReadingsView,
  Text,
  useCardFrame,
} from "@/components";
import { haptics } from "@/feedback/haptics";
import { useHours } from "@/hours/availability";
import { useT, type MessageKey } from "@/i18n";
import { pathForItem } from "@/routes/links";
import { useNav } from "@/routes/nav";
import { useSettings } from "@/store/settings";
import { useTheme } from "@/theme";
import { liturgical, radius, space, type TypeRole } from "@/theme/tokens";
import { rankLabel, seasonLabel } from "./liturgyWords";
import { formatDate } from "./time";

/** Which Mass a readings choice is (the website's ?mass=vigil|day). */
export function massOf(url: string): "vigil" | "day" | null {
  const m = url.match(/[?&]mass=(vigil|day)\b/);
  return m ? (m[1] as "vigil" | "day") : null;
}

/** The Hours shown on Today (the principal Hours of the day), once the website serves them. */
const TODAY_HOURS = ["morning", "midday", "evening", "night"] as const;

/**
 * Pure and tested: the day to draw, and why there is none. The day is drawn only when the
 * answer is for the date and Church chosen (Roman days never show under another Church,
 * nor one day's feast under another date); offline with nothing saved for this date and
 * Church says so.
 */
export function dayResult(
  day: Pick<ResourceState<Today>, "data" | "status" | "error" | "offline">,
  date: string,
  church: string,
): { shown: Today | null; failed: "offline" | "error" | null } {
  const data = day.data;
  const shown = data && data.calendar.church === church && data.date === date ? data : null;
  const failed: "offline" | "error" | null =
    day.status === "error" && day.error
      ? day.error.code === "offline"
        ? "offline"
        : "error"
      : day.status === "ready" && !shown
        ? day.offline
          ? "offline"
          : "error"
        : null;
  return { shown, failed };
}

/** Pure and tested: the sections Today's chips jump to, in the page's order. */
export function dayJumpLinks(
  t: (k: MessageKey) => string,
  data: Today,
  hours: boolean,
): { id: string; title: string }[] {
  return [
    data.readings ? { id: "day-readings", title: t("site:readings.readings") } : null,
    data.saints?.length ? { id: "day-saints", title: t("today.chip.saints") } : null,
    data.prayerOfTheDay ? { id: "day-prayer", title: t("today.chip.prayer") } : null,
    hours ? { id: "day-hours", title: t("today.chip.hours") } : null,
  ].filter((l): l is { id: string; title: string } => l !== null);
}

/** Loading, offline and failure notices of a day (with Try again). */
export function DayNotices({
  day,
  failed,
  shown,
}: {
  day: ResourceState<Today>;
  failed: "offline" | "error" | null;
  shown: Today | null;
}) {
  const t = useT();
  return (
    <>
      {failed ? (
        <View style={{ padding: space.gutter }}>
          <Notice
            live
            tone={failed}
            text={failed === "offline" ? t("offline.nothingSaved") : t("error.generic")}
            action={<Button variant="secondary" label={t("error.retry")} onPress={day.reload} />}
          />
        </View>
      ) : null}
      {shown && day.offline ? (
        <View style={{ paddingHorizontal: space.gutter, paddingTop: space.close }}>
          <Notice tone="offline" text={t("offline.showingSaved")} testID="day-offline" />
        </View>
      ) : null}
    </>
  );
}

/**
 * The day's colour, season and rank on one centred line: "● Violet · Advent · Weekday", in
 * the reader's language. The colour is always named (never colour alone); for the screen
 * reader the colour is one stop ("Liturgical colour: Violet") and the season and rank another.
 *
 * With large text the line wraps without a separator at the start of a line: the "·" after
 * the colour fades out when the season moves to the next line, and inside "Advent · Weekday"
 * the space before the "·" does not break, so a break comes only after it.
 */
function ColorLine({ day }: { day: LiturgicalDay }) {
  const t = useT();
  const { colors, scheme } = useTheme();
  const key = normalizeLiturgicalColor(day.color);
  const name = t(`liturgical.${key}` as const);
  const parts = [seasonLabel(t, day), rankLabel(t, day)].filter((p): p is string => Boolean(p));
  const rest = parts.join("\u00a0· ");
  // Words the app said in the reader's language carry no language of their own; the API's
  // own English keeps its tag.
  const own = parts.join() === [day.seasonLabel, day.rankLabel].filter(Boolean).join();
  // The season and rank wrapped under the colour: the colour's own "·" would end its line.
  const top = useRef<{ colour?: number; rest?: number }>({});
  const [wrapped, setWrapped] = useState(false);
  const measured = (which: "colour" | "rest", y: number) => {
    top.current[which] = y;
    const { colour, rest: restY } = top.current;
    if (colour != null && restY != null) setWrapped(restY > colour + 1);
  };
  return (
    <View
      style={{
        flexDirection: "row",
        flexWrap: "wrap",
        justifyContent: "center",
        alignItems: "center",
        // About one space between the colour's name and the middle dot that follows it.
        columnGap: 5,
      }}
    >
      <View
        accessible
        accessibilityRole="text"
        accessibilityLabel={t("liturgical.spoken", { color: name })}
        testID="day-colour"
        onLayout={(e) => measured("colour", e.nativeEvent.layout.y)}
        style={{ flexDirection: "row", alignItems: "center", gap: space.tight - 2 }}
      >
        <View
          style={{
            width: 10,
            height: 10,
            borderRadius: 5,
            backgroundColor: liturgical[key],
            // White on ivory, and the dark colours on charcoal, keep a visible edge.
            borderWidth: key === "white" || key === "unknown" || scheme === "dark" ? 1 : 0,
            borderColor: colors.ruleControl,
          }}
        />
        <Text variant="meta" weight="medium">
          {name}
        </Text>
        {rest ? (
          <Text
            variant="meta"
            tone="faint"
            aria-hidden
            testID="day-colour-sep"
            // Faded, not removed: the line keeps its width, so it never flips back and forth.
            style={{ opacity: wrapped ? 0 : 1 }}
          >
            ·
          </Text>
        ) : null}
      </View>
      {rest ? (
        <Text
          variant="meta"
          tone="faint"
          lang={own ? day.lang : undefined}
          accessibilityLabel={spoken(parts.join(" · "))}
          onLayout={(e) => measured("rest", e.nativeEvent.layout.y)}
          style={{ textAlign: "center" }}
          testID="day-season-rank"
        >
          {rest}
        </Text>
      ) : null}
    </View>
  );
}

/** A centred placeholder line while the day loads (the shape of what is coming). */
function Bar({ width, role }: { width: `${number}%`; role: TypeRole }) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const h = lineHeightFor(role, fontScale);
  return (
    <View style={{ height: h, justifyContent: "center", alignItems: "center" }} aria-hidden>
      <View
        style={{
          width,
          height: Math.max(6, Math.round(h * 0.42)),
          backgroundColor: colors.skeleton,
          borderRadius: radius.small,
        }}
      />
    </View>
  );
}

/**
 * The day's opening, centred (DESIGN-1.1 §4.1): on Today the date and "Today" as the eyebrow,
 * the celebration as the large title (the screen's heading, read "Today, <celebration>"),
 * the colour line, the cycles, the calendar, and a 2 pt rule in the day's colour. On the
 * Calendar the date is the eyebrow and the celebration a section heading.
 */
export function DayHeader({
  variant,
  date,
  data,
  loading = false,
  headingRef,
}: {
  variant: "today" | "calendar";
  date: string;
  data: Today | null;
  loading?: boolean;
  headingRef?: RefObject<ViewRef | null>;
}) {
  const t = useT();
  const day = data?.day ?? null;
  const cal = data?.calendar ?? null;
  const today = variant === "today";
  const fullDate = formatDate(date, t.locale);
  const shortDate = formatDate(date, t.locale, { weekday: "long", month: "long", day: "numeric" });
  const facts = day
    ? [
        day.sundayCycle ? `${t("site:home.today.sundayCycle")}: ${day.sundayCycle}` : null,
        day.weekdayCycle ? `${t("site:home.today.weekdayCycle")}: ${day.weekdayCycle}` : null,
      ].filter((f): f is string => Boolean(f))
    : [];
  const balance = {
    textAlign: "center" as const,
  };
  return (
    <View
      testID={`day-header-${variant}`}
      style={{
        paddingHorizontal: space.gutter,
        paddingTop: today ? space.close : space.wide,
        gap: space.tight,
      }}
    >
      <Eyebrow align="center" accessibilityLabel={fullDate} testID="day-date">
        {today ? t("today.eyebrowToday", { date: shortDate }) : fullDate}
      </Eyebrow>
      {today ? (
        // The screen's heading: "Today" with the day's celebration as its value, so it reads
        // "Today, Saturday of the 1st Week of Advent, heading".
        <View
          ref={headingRef}
          accessible
          accessibilityRole="header"
          accessibilityLabel={t("tabs.today")}
          accessibilityValue={day ? { text: day.celebration } : undefined}
          // One element has one voice: the interface's, so "Today" is said in its language.
          testID="today-heading"
        >
          {day ? (
            <Text
              variant="largeTitle"
              lang={day.lang}
              style={balance}
              textBreakStrategy="balanced"
              lineBreakStrategyIOS="push-out"
              testID="celebration"
            >
              {day.celebration}
            </Text>
          ) : loading ? (
            <Bar width="80%" role="largeTitle" />
          ) : (
            <Text variant="largeTitle" style={balance}>
              {t("tabs.today")}
            </Text>
          )}
        </View>
      ) : day ? (
        <Text
          variant="section"
          accessibilityRole="header"
          lang={day.lang}
          style={balance}
          textBreakStrategy="balanced"
          lineBreakStrategyIOS="push-out"
          testID="celebration"
        >
          {day.celebration}
        </Text>
      ) : null}
      {loading && !day ? (
        <View style={{ gap: space.hair }}>
          <Bar width="56%" role="meta" />
          <Bar width="44%" role="meta" />
        </View>
      ) : null}
      {day ? <ColorLine day={day} /> : null}
      {day?.holyDayOfObligation && day.obligationLabel ? (
        <Text variant="note" weight="medium" style={balance}>
          {day.obligationLabel}
        </Text>
      ) : null}
      {facts.length ? (
        <Text variant="meta" tone="faint" accessibilityLabel={facts.join(". ")} style={balance}>
          {facts.join(" · ")}
        </Text>
      ) : null}
      {cal?.name && day ? (
        <Text variant="meta" tone="faint" style={balance} testID="day-calendar">
          {cal.name}
        </Text>
      ) : null}
      {day ? (
        <View
          aria-hidden
          style={{
            height: 2,
            marginTop: space.hair,
            borderRadius: 1,
            backgroundColor: liturgical[normalizeLiturgicalColor(day.color)],
          }}
        />
      ) : null}
      {cal && !cal.available ? (
        <Notice text={cal.message ?? t("calendar.notAvailable")} testID="church-unavailable" />
      ) : null}
      {cal?.note ? <Notice text={cal.note} /> : null}
    </View>
  );
}

/** The readings of the day, each on its card, with the Mass or vigil choice. */
export function DayReadings({ data, church }: { data: Today; church: string }) {
  const t = useT();
  const [mass, setMass] = useState<"vigil" | "day" | null>(null);
  const chosen = useApiResource<ReadingsResponse>(mass ? "/readings" : null, {
    query: { date: data.date, mass: mass ?? undefined, church },
  });
  const readings: Readings | null | undefined =
    mass && chosen.data?.readings ? chosen.data.readings : data.readings;
  if (!readings) return null;
  return (
    <View style={{ paddingTop: space.wide, gap: space.close }} testID="day-readings">
      <View style={{ paddingHorizontal: space.gutter }}>
        <AnchorHeading id="day-readings" look="eyebrow" title={t("site:readings.readings")} />
      </View>
      <ReadingsView
        readings={readings}
        onChooseMass={(variant) => {
          const m = readings.masses?.find((x) => (x.variant ?? "day") === (variant ?? "day"));
          setMass(m ? massOf(m.url) : null);
        }}
      />
    </View>
  );
}

/** The saints of the day, each a card that opens the saint. */
export function DaySaints({ data, variant }: { data: Today; variant: "today" | "calendar" }) {
  const t = useT();
  const router = useNav();
  if (!data.saints?.length) return null;
  return (
    <View
      style={{ paddingTop: space.wide, paddingHorizontal: space.gutter, gap: space.close }}
      testID="day-saints"
    >
      <AnchorHeading
        id="day-saints"
        look="eyebrow"
        title={variant === "today" ? t("site:saints.today.title") : t("calendar.saints")}
      />
      {data.saints.map((s) => (
        <Card
          key={s.id}
          title={s.title}
          subtitle={s.subtitle || undefined}
          onPress={() => {
            const p = pathForItem(s);
            if (p) router.push(p);
          }}
        />
      ))}
    </View>
  );
}

/**
 * Pray along from Today without leaving it (DESIGN-1.1 §4.1): a pill that starts the prayer;
 * while it is under way, Pause (or Resume) and Stop. While Today is focused the card is the
 * prayer's player, so the global Now praying bar is not drawn twice.
 */
function DayPrayAlong({
  target,
  title,
  path,
}: {
  target: PrayAlongTarget;
  title: string;
  path: string | null;
}) {
  const t = useT();
  const key = targetKey(target);
  const rate = useSettings((s) => s.rate);
  const mine = usePlayer((s) => s.key === key);
  const state = usePlayer((s) => s.state);
  const underWay = mine && isActiveState(state);
  useFocusEffect(useCallback(() => registerOnScreen(key), [key]));
  if (!underWay) {
    return (
      <View style={{ alignItems: "flex-start" }}>
        <Button
          label={t("site:prayAlong.play", { title: "" }).replace(/[\s:：]+$/u, "")}
          spokenLabel={t("site:prayAlong.play", { title })}
          icon="megaphone"
          pill
          testID="day-pray-along"
          onPress={() => {
            haptics.light();
            noteOrigin(key, path);
            void getPlayer().start(target, title, rate);
          }}
        />
      </View>
    );
  }
  const paused = state === "paused";
  return (
    <ButtonRow>
      <Button
        label={paused ? t("prayAlong.resumeShort") : t("prayAlong.pauseShort")}
        spokenLabel={t(paused ? "site:prayAlong.resume" : "site:prayAlong.pause", { title })}
        icon={paused ? "play" : "pause"}
        pill
        testID="day-pray-along-main"
        onPress={() => {
          haptics.selection();
          if (paused) getPlayer().resume();
          else getPlayer().pause();
        }}
      />
      <Button
        variant="secondary"
        label={t("prayAlong.stopShort")}
        spokenLabel={t("site:prayAlong.stop", { title })}
        icon="stop"
        pill
        testID="day-pray-along-stop"
        onPress={() => getPlayer().stop()}
      />
    </ButtonRow>
  );
}

/** The prayer of the day: its card, and Pray along when the prayer can be prayed aloud. */
export function DayPrayer({ item }: { item: ItemSummary }) {
  const t = useT();
  const router = useNav();
  const path = pathForItem(item);
  // The prayer's own page says whether it can be prayed aloud (the rolling cache: the person
  // has not opened it, so it is not kept for offline reading until they do).
  const detail = useApiResource<ItemDetail>(
    item.type === "prayer" ? `/items/prayer/${encodeURIComponent(item.slug)}` : null,
  );
  const pa = detail.data?.prayAlong;
  const target: PrayAlongTarget | null = pa
    ? { kind: pa.kind as PrayAlongTarget["kind"], slug: pa.slug, day: pa.day, set: pa.set }
    : null;
  return (
    <View
      style={{ paddingTop: space.wide, paddingHorizontal: space.gutter, gap: space.close }}
      testID="day-prayer"
    >
      <AnchorHeading id="day-prayer" look="eyebrow" title={t("today.prayerOfTheDay")} />
      <Card
        title={item.title}
        subtitle={item.subtitle || undefined}
        onPress={path ? () => router.push(path) : undefined}
        trailing={
          target ? <DayPrayAlong target={target} title={item.title} path={path} /> : undefined
        }
      />
    </View>
  );
}

/** The Liturgy of the Hours, once the website serves them: the principal Hours. */
export function DayHours() {
  const t = useT();
  const router = useNav();
  const available = useHours((s) => s.available);
  if (!available) return null;
  return (
    <View testID="day-hours">
      <View style={{ paddingHorizontal: space.gutter, paddingTop: space.wide }}>
        <AnchorHeading
          id="day-hours"
          look="eyebrow"
          title={t("site:label.guide.liturgyOfTheHours")}
        />
      </View>
      <GroupedList>
        {TODAY_HOURS.map((h) => (
          <GroupedRow
            key={h}
            title={t(`hours.${h}` as MessageKey)}
            onPress={() => router.push(`/hours/${h}`)}
          />
        ))}
      </GroupedList>
    </View>
  );
}

/** Today's chips under the header (only the sections the day has). */
export function DayChips({ data }: { data: Today }) {
  const t = useT();
  const hours = useHours((s) => s.available);
  return (
    <View style={{ paddingHorizontal: space.gutter, paddingTop: space.gutter }}>
      <JumpChips links={dayJumpLinks(t, data, hours)} />
    </View>
  );
}

/** The day's sections after the readings (the right pane on a wide Today). */
export function DayAside({ data, variant }: { data: Today; variant: "today" | "calendar" }) {
  return (
    <View>
      <DaySaints data={data} variant={variant} />
      {data.prayerOfTheDay ? <DayPrayer item={data.prayerOfTheDay} /> : null}
      {variant === "today" ? <DayHours /> : null}
    </View>
  );
}

/** The shape of the readings that are coming, line for line, so nothing jumps when they arrive. */
export function DayBodySkeleton({ what }: { what: string }) {
  const t = useT();
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const frame = useCardFrame();
  const line = (w: `${number}%`, role: TypeRole, key?: number | string) => {
    const h = lineHeightFor(role, fontScale);
    return (
      <View key={key} style={{ height: h, justifyContent: "center" }}>
        <View
          style={{
            width: w,
            height: Math.max(6, Math.round(h * 0.42)),
            backgroundColor: colors.skeleton,
            borderRadius: radius.small,
          }}
        />
      </View>
    );
  };
  return (
    <View
      testID="day-skeleton"
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={t("loading.what", { what })}
      aria-busy
      style={{ paddingHorizontal: space.gutter, paddingTop: space.wide, gap: space.close }}
    >
      <View style={{ paddingBottom: space.tight }}>{line("24%", "label")}</View>
      {[0, 1].map((i) => (
        <View key={i} style={[frame, { padding: space.card, gap: space.hair }]}>
          {line("42%", "subsection")}
          {line("30%", "meta")}
          <View style={{ paddingTop: space.tight }}>
            {Array.from({ length: 4 }, (_, j) => line(j % 3 === 2 ? "68%" : "100%", "body", j))}
          </View>
        </View>
      ))}
    </View>
  );
}

/** Kept for 1.0 callers: the whole loading shape of a day (header lines and readings). */
export function DaySkeleton({ what }: { what: string; dateLabel?: string }) {
  return <DayBodySkeleton what={what} />;
}

/**
 * A day as the Calendar shows it: the header, then the readings, the saints and the prayer
 * of the day; loading shows the day's shape, offline with nothing saved for this date and
 * Church says so, with Try again.
 */
export function DayState({
  day,
  date,
  church,
  what,
}: {
  day: ResourceState<Today>;
  date: string;
  church: string;
  what: string;
  /** 1.0's date line (the header now always shows the date). */
  dateLabel?: string;
}) {
  const { shown, failed } = dayResult(day, date, church);
  return (
    <View testID="day-state">
      {shown || day.status === "loading" ? (
        <DayHeader variant="calendar" date={date} data={shown} loading={day.status === "loading"} />
      ) : null}
      <DayNotices day={day} failed={failed} shown={shown} />
      {day.status === "loading" && !shown ? <DayBodySkeleton what={what} /> : null}
      {shown ? (
        <View key={`${date}|${church}`}>
          <DayReadings data={shown} church={church} />
          <DayAside data={shown} variant="calendar" />
        </View>
      ) : null}
    </View>
  );
}

/** For 1.0 callers: one day's body (the readings, saints and prayer), as the Calendar draws it. */
export function DayView({ data, church }: { data: Today; church: string; dateLabel?: string }) {
  return (
    <View>
      <DayHeader variant="calendar" date={data.date} data={data} />
      <DayReadings data={data} church={church} />
      <DayAside data={data} variant="calendar" />
    </View>
  );
}
