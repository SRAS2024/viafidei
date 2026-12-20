import { View } from "react-native";

import { useLocale, useT } from "@/i18n";
import { wordsInUtc } from "@/i18n/format";
import { comma } from "@/i18n/typography";
import { useTheme } from "@/theme";
import { space } from "@/theme/tokens";
import { IconButton } from "./Button";
import { FieldLabel } from "./Eyebrow";
import { Focusable } from "./Focusable";
import { Text } from "./Text";

/**
 * Pure and tested: a time of day in the reader's language, its own 12- or 24-hour clock ("8:00 AM",
 * "20:00", "오후 8:00"). Every time a screen shows goes through it, so one screen never mixes
 * two clocks. Latin has no clock of its own in Intl (it fell back to the phone's): the Holy
 * See's, 24 hours; Tagalog is asked for as Filipino (intlTag).
 */
export function formatTime(hour: number, minute: number, locale: string): string {
  try {
    // The hour itself, whatever zone the phone is in: it is put into words in UTC.
    return wordsInUtc(new Date(Date.UTC(2026, 0, 5, hour, minute)), locale, {
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return `${hour}:${String(minute).padStart(2, "0")}`;
  }
}

/**
 * A time chooser that works by ear: one "adjustable" stop for the hour and one for the
 * minutes (VoiceOver: swipe up or down; TalkBack: volume keys or the actions menu), each
 * also with visible earlier / later buttons. Minutes move by 5.
 */
export function TimeStepper({
  label,
  hour,
  minute,
  onChange,
  testID,
}: {
  label: string;
  hour: number;
  minute: number;
  onChange: (hour: number, minute: number) => void;
  testID?: string;
}) {
  const t = useT();
  const locale = useLocale();
  const { colors, minTarget } = useTheme();
  const time = formatTime(hour, minute, locale);
  const step = (part: "hour" | "minute", dir: 1 | -1) => {
    if (part === "hour") onChange((hour + dir + 24) % 24, minute);
    else {
      const m = minute + dir * 5;
      onChange(m >= 60 ? (hour + 1) % 24 : m < 0 ? (hour + 23) % 24 : hour, ((m % 60) + 60) % 60);
    }
  };
  const names = { hour: t("time.hour"), minute: t("time.minutes") };
  // "Time, Hour". Where a language has one word for both ("Hora"), that word is said once.
  const spokenName = (name: string) => (name === label ? name : `${label}${comma(locale)}${name}`);
  // Each part: its name at the left (the adjustable stop for the screen reader), the
  // visible earlier / later buttons together at the right.
  const part = (which: "hour" | "minute") => (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: space.close,
        borderTopWidth: 1,
        borderTopColor: colors.rule,
        paddingVertical: space.tight,
      }}
    >
      <Focusable
        testID={testID ? `${testID}-${which}` : undefined}
        accessibilityRole="adjustable"
        accessibilityLabel={spokenName(names[which])}
        accessibilityValue={{ text: time }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(e) =>
          step(which, e.nativeEvent.actionName === "increment" ? 1 : -1)
        }
        style={{ flex: 1, minHeight: minTarget, justifyContent: "center" }}
      >
        {/* Drawn only (1.5 round 5, Pixel F-timestepper): the part's stop says its name, and
            read for itself TalkBack gave it a second stop ("Hour") after the slider's. */}
        <Text
          variant="rowTitle"
          accessible={false}
          importantForAccessibility="no"
          accessibilityElementsHidden
          testID={testID ? `${testID}-${which}-words` : undefined}
        >
          {names[which]}
        </Text>
      </Focusable>
      <View
        aria-hidden
        importantForAccessibility="no-hide-descendants"
        style={{ flexDirection: "row", gap: space.tight }}
      >
        <IconButton icon="minus" label="−" onPress={() => step(which, -1)} />
        <IconButton icon="plus" label="+" onPress={() => step(which, 1)} />
      </View>
    </View>
  );
  return (
    <View style={{ gap: space.hair }} testID={testID}>
      <FieldLabel>{label}</FieldLabel>
      <Text
        variant="section"
        aria-hidden
        style={{ fontVariant: ["lining-nums", "tabular-nums"], paddingBottom: space.tight }}
      >
        {time}
      </Text>
      <View style={{ borderBottomWidth: 1, borderBottomColor: colors.rule }}>
        {part("hour")}
        {part("minute")}
      </View>
    </View>
  );
}
