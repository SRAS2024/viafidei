/**
 * The Liturgical Calendar as the website draws it (src/app/liturgical-calendar:
 * LiturgicalCalendarBrowser and CalendarReadings): one panel holding the controls ("Choose a
 * date", "Church"), then, under a rule, the day: its season beside the colour's swatch, the
 * celebration, the date, the facts (Rank, Liturgical color, Sunday cycle, Weekday cycle), the
 * calendar's own lines, then the readings under their title and Lectionary number. The app's
 * own extras sit inside it (the week strip, Go to today, the chips to the day's parts) or under
 * it (the saints, the prayer of the day with Pray along, the Hours).
 */
import { useEffect, useRef, useState, type ReactNode, type Ref, type RefObject } from "react";
import { useWindowDimensions, View } from "react-native";

import { focusScreenReaderOn, spoken, useVoiceFor, type ViewRef } from "@/a11y";
import { useApiResource, type ResourceState } from "@/api/hooks";
import type { Fact, LiturgicalDay, Readings, ReadingsResponse, Today } from "@/api/types";
import {
  AnchorHeading,
  Eyebrow,
  Facts,
  FieldLabel,
  Focusable,
  Icon,
  type IconName,
  Notice,
  ReadingsView,
  Text,
  useAnchors,
} from "@/components";
import { useT, type Translate } from "@/i18n";
import { savedMassCopy } from "@/mycontent/savedDays";
import { SaveReadingsBox } from "@/mycontent/SaveReadingsBox";
import { CHURCHES, type Church } from "@/store/settings";
import { useTheme } from "@/theme";
import { liturgical, normalizeLiturgicalColor, siteRadius, space } from "@/theme/tokens";
import { DayBodySkeleton, DayChips, DayNotices, dayResult, massOf } from "./DayView";
import { celebrationWords, colourWords, dayObligation } from "./dayWords";
import { rankLabel, seasonLabel } from "./liturgyWords";
import { deviceTimeZone, formatDate } from "./time";

/** The website's panel (.vf-calendar-panel): a card at most 40rem wide, centred. */
export function CalendarPanel({
  children,
  testID = "calendar-panel",
}: {
  children: ReactNode;
  testID?: string;
}) {
  const { colors } = useTheme();
  // The website's padding: min(1.25rem, 5vw) on a phone, 1.75rem 2rem from 40rem up.
  const roomy = useWindowDimensions().width >= 640;
  return (
    <View style={{ paddingHorizontal: space.gutter }}>
      <View
        testID={testID}
        style={{
          width: "100%",
          maxWidth: 640,
          alignSelf: "center",
          backgroundColor: colors.surfaceCard,
          borderWidth: 1,
          borderColor: colors.ruleStrong,
          borderRadius: siteRadius.control,
          paddingHorizontal: roomy ? 32 : 20,
          paddingVertical: roomy ? 28 : 20,
        }}
      >
        {children}
      </View>
    </View>
  );
}

/**
 * The panel's controls side by side while each has room for its longest value (the website's
 * auto-fit grid of 14rem columns: in points, so larger text stacks them), else one under the
 * other.
 */
export function CalendarControls({ children }: { children: ReactNode }) {
  return (
    <View
      testID="calendar-controls"
      style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 16, rowGap: space.close }}
    >
      {children}
    </View>
  );
}

/**
 * One of the panel's controls: its name above (the website's .vf-label), the value in the
 * field (.vf-input) with the sign that it opens a choice. One stop for the screen reader, as a
 * row of settings is: "Church, Roman (Latin), button".
 */
export function CalendarField({
  ref,
  label,
  value,
  hint,
  icon,
  onPress,
  testID,
}: {
  ref?: Ref<ViewRef>;
  label: string;
  value: string;
  hint?: string;
  icon: IconName;
  onPress: () => void;
  testID: string;
}) {
  const { colors, minTarget } = useTheme();
  const { fontScale } = useWindowDimensions();
  return (
    <View
      style={{
        flexGrow: 1,
        flexShrink: 1,
        flexBasis: Math.round(224 * fontScale),
        minWidth: 0,
        gap: 6,
      }}
    >
      <FieldLabel>{label}</FieldLabel>
      <Focusable
        ref={ref}
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={spoken(`${label}, ${value}`)}
        accessibilityHint={hint}
        onPress={onPress}
        style={({ pressed }) => ({
          minHeight: minTarget,
          flexDirection: "row",
          alignItems: "center",
          gap: space.tight,
          paddingHorizontal: space.close + 2,
          paddingVertical: space.tight,
          backgroundColor: pressed ? colors.surfacePressed : colors.surfaceInput,
          borderWidth: 1,
          borderColor: pressed ? colors.ink : colors.ruleControl,
          borderRadius: siteRadius.control,
        })}
      >
        <Text variant="input" style={{ flex: 1 }}>
          {value}
        </Text>
        <Icon name={icon} size={Math.round(18 * Math.min(fontScale, 2))} color={colors.inkFaint} />
      </Focusable>
    </View>
  );
}

/**
 * Pure and tested: the day's facts as the website's calendar lists them, in the reader's
 * language: Rank (with the holy day of obligation beside it), Liturgical color, Sunday cycle
 * ("Year A"), Weekday cycle ("Year II").
 */
export function calendarFacts(t: Translate, day: LiturgicalDay): Fact[] {
  const rank = rankLabel(t, day);
  const obligation = dayObligation(t, day)?.text;
  const colour = colourWords(t, day);
  const facts: (Fact | null)[] = [
    rank
      ? { label: t("site:facts.rank"), value: obligation ? `${rank} · ${obligation}` : rank }
      : null,
    colour ? { label: t("liturgical.label"), value: colour } : null,
    day.sundayCycle
      ? {
          label: t("site:home.today.sundayCycle"),
          value: t("calendar.cycleYear", { cycle: day.sundayCycle }),
        }
      : null,
    day.weekdayCycle
      ? {
          label: t("site:home.today.weekdayCycle"),
          value: t("calendar.cycleYear", { cycle: day.weekdayCycle }),
        }
      : null,
  ];
  return facts.filter((f): f is Fact => f !== null);
}

/** The day's opening in the panel: the season and its colour, the celebration, the date, the facts. */
function CalendarDayHeader({
  data,
  date,
  headingRef,
}: {
  data: Today;
  date: string;
  headingRef: RefObject<ViewRef | null>;
}) {
  const t = useT();
  const voice = useVoiceFor();
  const { colors } = useTheme();
  const day = data.day;
  const cal = data.calendar;
  const season = day ? seasonLabel(t, day) : undefined;
  const name = day ? celebrationWords(t, day.celebration, day.lang) : null;
  return (
    <View testID="calendar-day">
      {day ? (
        <>
          {season ? (
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: space.tight }}
              testID="day-season"
            >
              {/* The vestment colour itself (named in the facts below: never colour alone). */}
              <View
                aria-hidden
                testID="day-swatch"
                style={{
                  width: 14,
                  height: 14,
                  borderRadius: 7,
                  borderWidth: 1,
                  borderColor: colors.ruleControl,
                  backgroundColor: liturgical[normalizeLiturgicalColor(day.color)],
                }}
              />
              <Eyebrow lang={season === day.seasonLabel ? day.lang : undefined}>{season}</Eyebrow>
            </View>
          ) : null}
          <View
            ref={headingRef}
            accessible
            accessibilityRole="header"
            accessibilityLabel={name?.text}
            accessibilityLanguage={voice(name?.lang)}
            testID="celebration"
          >
            <Text
              variant="subsection"
              lang={name?.lang}
              textBreakStrategy="balanced"
              lineBreakStrategyIOS="push-out"
              style={{ marginTop: space.hair }}
            >
              {name?.text}
            </Text>
          </View>
          <Text
            variant="note"
            italic
            tone="soft"
            style={{ marginTop: space.hair }}
            testID="day-date"
          >
            {formatDate(date, t.locale)}
          </Text>
          <View style={{ marginTop: space.close }}>
            <Facts facts={calendarFacts(t, day)} />
          </View>
        </>
      ) : null}
      {cal?.name && day ? (
        <Text variant="meta" tone="faint" style={{ marginTop: space.close }} testID="day-calendar">
          {cal.name}
        </Text>
      ) : null}
      {cal && !cal.available ? (
        <View style={{ marginTop: space.close }}>
          <Notice text={cal.message ?? t("calendar.notAvailable")} testID="church-unavailable" />
        </View>
      ) : null}
      {cal?.note ? (
        <View style={{ marginTop: space.close }}>
          <Notice text={cal.note} />
        </View>
      ) : null}
    </View>
  );
}

/** The calendar's `?mass=` (the website's readings link): the Mass to open with, or null. */
export function calendarMassParam(v: unknown): "vigil" | "day" | null {
  return v === "vigil" || v === "day" ? v : null;
}

/**
 * 1.3: the calendar's `?church=` (a saved reading opens in the Church it was saved under): one
 * of the Churches the app knows, or null.
 */
export function calendarChurchParam(v: unknown): Church | null {
  return typeof v === "string" && (CHURCHES as readonly string[]).includes(v)
    ? (v as Church)
    : null;
}

/**
 * Opened at the readings (`?part=readings`: the main page's "Read today's Mass readings", an
 * anticipated Mass's link, the readings' reminder): once the readings are drawn, the page
 * scrolls to their heading and the screen reader lands on it. After the screen's own heading
 * focus (450 ms), so that one does not take it back.
 */
export const READINGS_JUMP_MS = 500;

/**
 * The day's readings as the website's calendar shows them: the choice of Mass, then the Mass
 * shown ("Saturday of the 34th Week in Ordinary Time · Lectionary 508"), then the
 * readings and their credits. Under the app's "Readings" heading, which the chips jump to.
 */
function CalendarReadings({
  data,
  church,
  initialMass = null,
  jump = false,
  onJumped,
}: {
  data: Today;
  church: string;
  /** The Mass a link asked for (the vigil on a Saturday). */
  initialMass?: "vigil" | "day" | null;
  /** Open at the readings: scroll to their heading and put the screen reader on it, once. */
  jump?: boolean;
  onJumped?: () => void;
}) {
  const t = useT();
  const anchors = useAnchors();
  const [mass, setMass] = useState<"vigil" | "day" | null>(initialMass);
  const hasReadings = Boolean(data.readings);
  useEffect(() => {
    if (!jump || !hasReadings) return undefined;
    const id = setTimeout(() => {
      anchors.jumpTo("day-readings");
      onJumped?.();
    }, READINGS_JUMP_MS);
    return () => clearTimeout(id);
  }, [jump, hasReadings, anchors, onJumped]);
  // With the phone's time zone, as the day: it says whose calendar the Mass is from.
  const chosen = useApiResource<ReadingsResponse>(mass ? "/readings" : null, {
    query: { date: data.date, tz: deviceTimeZone(), mass: mass ?? undefined, church },
    spare: savedMassCopy({ date: data.date, church, mass, variant: null }),
  });
  const readings: Readings | null | undefined =
    mass && chosen.data?.readings ? chosen.data.readings : data.readings;
  if (!readings) return null;
  // The Mass whose readings are drawn (the chosen one once they have come).
  const shownMass = mass && chosen.data?.readings ? mass : null;
  const title = readings.title ? celebrationWords(t, readings.title, "en") : null;
  const titleLine = [
    title?.text,
    readings.lectionaryNumber
      ? t("calendar.lectionary", { number: readings.lectionaryNumber })
      : null,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <View style={{ paddingTop: space.wide, gap: space.close }} testID="day-readings">
      <AnchorHeading id="day-readings" look="eyebrow" title={t("site:readings.readings")} />
      <ReadingsView
        readings={readings}
        inset={0}
        title={
          <>
            {titleLine ? (
              <Text
                variant="note"
                italic
                tone="soft"
                lang={title?.lang}
                accessibilityLabel={spoken(titleLine)}
                testID="readings-title"
              >
                {titleLine}
              </Text>
            ) : null}
            {/* 1.3: Save keeps these readings in Saved › Saved Readings. */}
            <SaveReadingsBox
              date={readings.date || data.date}
              church={church}
              mass={shownMass}
              title={readings.title ?? ""}
              day={data}
              massReadings={shownMass ? chosen.data : null}
            />
          </>
        }
        onChooseMass={(variant) => {
          const m = readings.masses?.find((x) => (x.variant ?? "day") === (variant ?? "day"));
          setMass(m ? massOf(m.url) : null);
        }}
      />
    </View>
  );
}

/**
 * The day in the panel, under its rule: its notices (offline, failed, with Try again), its
 * shape while it loads, then the day's opening, the chips to its parts and its readings.
 */
export function CalendarDayResult({
  day,
  date,
  church,
  what,
  hours,
  mass = null,
  jumpToReadings = false,
  onJumped,
}: {
  day: ResourceState<Today>;
  date: string;
  church: string;
  what: string;
  /** The page also lists the Hours (today's). */
  hours: boolean;
  /** The Mass a link asked for, for this day. */
  mass?: "vigil" | "day" | null;
  /** A link asked for the readings: they take the screen reader once drawn. */
  jumpToReadings?: boolean;
  onJumped?: () => void;
}) {
  const { shown, failed } = dayResult(day, date, church);
  const headingRef = useRef<ViewRef>(null);
  return (
    <View testID="day-state">
      <DayNotices
        day={day}
        failed={failed}
        shown={shown}
        inset={0}
        onLoaded={() => focusScreenReaderOn(headingRef, 250)}
      />
      {day.status === "loading" && !shown ? <DayBodySkeleton what={what} inset={0} /> : null}
      {shown ? (
        <View key={`${date}|${church}`}>
          <CalendarDayHeader data={shown} date={date} headingRef={headingRef} />
          {/* The app's own: chips that jump to the day's parts (Today's, 1.1). */}
          <DayChips data={shown} hoursShown={hours} inset={0} />
          <CalendarReadings
            data={shown}
            church={church}
            initialMass={mass}
            jump={jumpToReadings}
            onJumped={onJumped}
          />
        </View>
      ) : null}
    </View>
  );
}
