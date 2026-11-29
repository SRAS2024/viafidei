import { formatTime } from "@/components/TimeStepper";
import { useLocale, useT, type MessageKey } from "@/i18n";
import type { Reminder } from "./model";

export function weekdayName(weekday: number, locale: string): string {
  const d = new Date(2026, 0, 4 + weekday); // 4 January 2026 is a Sunday
  try {
    return new Intl.DateTimeFormat(locale, { weekday: "long" }).format(d);
  } catch {
    return String(weekday);
  }
}

/** "Daily at 8:00 AM", "Every Sunday at 7:00 AM", "Every two weeks on Friday at 6:00 PM". */
export function useScheduleText(): (r: Pick<Reminder, "hour" | "minute" | "repeat">) => string {
  const t = useT();
  const locale = useLocale();
  return (r) => {
    const time = formatTime(r.hour, r.minute, locale);
    if (r.repeat.kind === "daily") return t("reminders.when.daily", { time });
    const day = weekdayName(r.repeat.weekday, locale);
    return t(r.repeat.kind === "weekly" ? "reminders.when.weekly" : "reminders.when.biweekly", {
      day,
      time,
    });
  };
}

export function reminderTitle(r: Reminder, t: (k: MessageKey) => string): string {
  if (r.kind === "prayer") return r.prayer?.title ?? t("reminders.kind.prayer");
  if (r.kind === "hour") return t(`hours.${r.hourKey}` as MessageKey);
  return t(`reminders.kind.${r.kind}` as MessageKey);
}
