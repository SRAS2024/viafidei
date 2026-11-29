import { View } from "react-native";

import { useLocale, useT } from "@/i18n";
import { space } from "@/theme/tokens";
import { Button } from "./Button";
import { Focusable } from "./Focusable";
import { Text } from "./Text";

/** Pure and tested: a time of day in the reader's language ("8:00 AM", "08:00"). */
export function formatTime(hour: number, minute: number, locale: string): string {
  const d = new Date(2026, 0, 5, hour, minute);
  try {
    return new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit" }).format(d);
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
  const time = formatTime(hour, minute, locale);
  const step = (part: "hour" | "minute", dir: 1 | -1) => {
    if (part === "hour") onChange((hour + dir + 24) % 24, minute);
    else {
      const m = minute + dir * 5;
      onChange(m >= 60 ? (hour + 1) % 24 : m < 0 ? (hour + 23) % 24 : hour, ((m % 60) + 60) % 60);
    }
  };
  const part = (which: "hour" | "minute") => (
    <View
      style={{ flexDirection: "row", alignItems: "center", gap: space.tight, flexWrap: "wrap" }}
    >
      <Focusable
        testID={testID ? `${testID}-${which}` : undefined}
        accessibilityRole="adjustable"
        accessibilityLabel={`${label}, ${which === "hour" ? t("time.hour") : t("time.minutes")}`}
        accessibilityValue={{ text: time }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(e) =>
          step(which, e.nativeEvent.actionName === "increment" ? 1 : -1)
        }
        style={{ minHeight: 44, minWidth: 120, justifyContent: "center" }}
      >
        <Text variant="note" weight="medium">
          {which === "hour" ? t("time.hour") : t("time.minutes")}
        </Text>
      </Focusable>
      <View
        aria-hidden
        importantForAccessibility="no-hide-descendants"
        style={{ flexDirection: "row", gap: space.tight }}
      >
        <Button variant="secondary" label="−" onPress={() => step(which, -1)} />
        <Button variant="secondary" label="+" onPress={() => step(which, 1)} />
      </View>
    </View>
  );
  return (
    <View style={{ gap: space.tight }} testID={testID}>
      <Text variant="cardTitle" aria-hidden>
        {time}
      </Text>
      {part("hour")}
      {part("minute")}
    </View>
  );
}
