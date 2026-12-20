import { useWindowDimensions, View } from "react-native";

import { announceAfterClosing, loadingA11y } from "@/a11y";
import { problemIn, type Problem } from "@/api/errors";
import { useApiResource, type ResourceState } from "@/api/hooks";
import type { ItemDetail, ItemSummary, Today } from "@/api/types";
import type { PrayAlongTarget } from "@/audio";
import {
  AnchorHeading,
  AnswerProblem,
  Card,
  GroupedList,
  GroupedRow,
  JumpChips,
  lineHeightFor,
  PrayAlongPlayer,
  SavedCopy,
  useCardFrame,
} from "@/components";
import { useCopyShown } from "@/components/LoadProblem";
import { useHours } from "@/hours/availability";
import { useT, type MessageKey } from "@/i18n";
import { contentLang, lineWords } from "@/i18n/content";
import { pathForItem } from "@/routes/links";
import { useNav } from "@/routes/nav";
import { useTheme } from "@/theme";
import { radius, space, type TypeRole } from "@/theme/tokens";

/** Which Mass a readings choice is (the website's ?mass=vigil|day). */
export function massOf(url: string): "vigil" | "day" | null {
  const m = url.match(/[?&]mass=(vigil|day)\b/);
  return m ? (m[1] as "vigil" | "day") : null;
}

/** The Hours listed for today (the principal Hours of the day), once the website serves them. */
const TODAY_HOURS = ["morning", "midday", "evening", "night"] as const;

/**
 * Pure and tested: the day to draw, and why there is none. The day is drawn only when the
 * answer is for the date and Church chosen (Roman days never show under another Church,
 * nor one day's feast under another date); offline with nothing saved for this date and
 * Church says so.
 */
export function dayResult(
  day: Pick<ResourceState<Today>, "data" | "status" | "error" | "copy">,
  date: string,
  church: string,
): { shown: Today | null; failed: Problem | null } {
  const data = day.data;
  const shown = data && data.calendar.church === church && data.date === date ? data : null;
  if (shown || day.status === "loading") return { shown, failed: null };
  return { shown, failed: (day.error && problemIn(day.error)) ?? day.copy ?? "server" };
}

/** Pure and tested: the sections the chips under a day jump to, in the page's order. */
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

/** Why a day is not here, with Try again, or that what is shown of it is this phone's copy. */
export function DayNotices({
  day,
  failed,
  shown,
  onLoaded,
  inset = space.gutter,
  part,
}: {
  day: ResourceState<Today>;
  failed: Problem | null;
  shown: Today | null;
  /** The page shows what this phone keeps besides the day (LoadProblem's `part`). */
  part?: boolean;
  /** Trying again worked: puts the screen reader on the day's heading. */
  onLoaded: () => void;
  /** The side margins (none inside the calendar's panel, which has its own). */
  inset?: number;
}) {
  const t = useT();
  const copyShown = useCopyShown(day.copy);
  return (
    <>
      {failed ? (
        <View style={{ paddingHorizontal: inset, paddingVertical: space.gutter }}>
          <AnswerProblem
            answer={day}
            problem={failed}
            onLoaded={onLoaded}
            // The day is one part of its page, and the reader may be in another by then.
            onCame={() => announceAfterClosing(t("a11y.upToDate"))}
            serverWords={t("error.generic")}
            part={part}
          />
        </View>
      ) : null}
      {shown && day.copy ? (
        <View style={copyShown ? { paddingHorizontal: inset, paddingTop: space.close } : null}>
          <SavedCopy answer={day} testID="day-offline" />
        </View>
      ) : null}
    </>
  );
}

/** The saints of the day, each a card that opens the saint. */
export function DaySaints({ data }: { data: Today }) {
  const t = useT();
  const router = useNav();
  if (!data.saints?.length) return null;
  return (
    <View
      style={{ paddingTop: space.wide, paddingHorizontal: space.gutter, gap: space.close }}
      testID="day-saints"
    >
      <AnchorHeading id="day-saints" look="eyebrow" title={t("calendar.saints")} />
      {data.saints.map((s) => (
        <Card
          key={s.id}
          title={s.title}
          lang={contentLang(t.locale, s)}
          subtitle={lineWords(t, s.subtitle ?? "", s.slug) || undefined}
          onPress={() => {
            const p = pathForItem(s);
            if (p) router.push(p);
          }}
        />
      ))}
    </View>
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
        lang={contentLang(t.locale, item)}
        subtitle={lineWords(t, item.subtitle ?? "") || undefined}
        onPress={path ? () => router.push(path) : undefined}
        // Pray along without leaving the day: the website's boxes (the round megaphone, the
        // app's speed box) inside the prayer's card.
        trailing={
          target ? (
            <PrayAlongPlayer
              heading={false}
              target={target}
              title={item.title}
              path={path ?? undefined}
              testID="day-pray-along"
            />
          ) : undefined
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

/** The chips under a day's header that jump to its parts (only the sections the day has). */
export function DayChips({
  data,
  hoursShown = true,
  inset = space.gutter,
}: {
  data: Today;
  hoursShown?: boolean;
  inset?: number;
}) {
  const t = useT();
  const hours = useHours((s) => s.available) && hoursShown;
  return (
    <View style={{ paddingHorizontal: inset, paddingTop: space.gutter }}>
      <JumpChips links={dayJumpLinks(t, data, hours)} />
    </View>
  );
}

/**
 * The day's sections after the readings on the Calendar (its second column on a wide window):
 * the saints, the prayer of the day and, on today's date once the website serves them, the Hours.
 */
export function DayAside({ data, hours }: { data: Today; hours: boolean }) {
  return (
    <View>
      <DaySaints data={data} />
      {data.prayerOfTheDay ? <DayPrayer item={data.prayerOfTheDay} /> : null}
      {hours ? <DayHours /> : null}
    </View>
  );
}

/** The shape of the readings that are coming, line for line, so nothing jumps when they arrive. */
export function DayBodySkeleton({ what, inset = space.gutter }: { what: string; inset?: number }) {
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
      {...loadingA11y(t("loading.what", { what }))}
      style={{ paddingHorizontal: inset, paddingTop: space.wide, gap: space.close }}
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
