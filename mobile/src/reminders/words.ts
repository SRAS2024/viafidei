import { deviceLocaleTags, translatorFor, type MessageKey } from "@/i18n";
import { DEFAULT_LOCALE, resolveLocale } from "@/i18n/locales";
import { celebrationWords } from "@/screens/dayWords";
import { useReminders } from "@/store/reminders";
import { useSettings } from "@/store/settings";
import type { Request } from "./model";

/**
 * What a reminder's notification says, in the app's language (moved out of scheduler.ts in
 * 1.2 so the notifications inbox names a reminder that fired in the same words).
 */
export function notificationWords(req: Pick<Request, "kind" | "reminderId" | "date">): {
  title: string;
  body: string;
} {
  const locale = resolveLocale(useSettings.getState().locale, deviceLocaleTags()) ?? DEFAULT_LOCALE;
  const t = translatorFor(locale);
  const r = useReminders.getState().items.find((x) => x.id === req.reminderId);
  switch (req.kind) {
    case "readings": {
      const day = useReminders.getState().readings.days.find((d) => d.date === req.date);
      return {
        title: t("reminders.readings.title"),
        body: day?.celebration
          ? celebrationWords(t, day.celebration, "en").text
          : t("reminders.readings.body"),
      };
    }
    case "rosary":
      return { title: t("reminders.kind.rosary"), body: t("reminders.body.rosary") };
    case "chaplet":
      return { title: t("reminders.kind.chaplet"), body: t("reminders.body.chaplet") };
    case "prayer":
      return { title: r?.prayer?.title ?? "Via Fidei", body: t("reminders.body.prayer") };
    case "hour":
      return {
        title: t(`hours.${r?.hourKey ?? "morning"}` as MessageKey),
        body: t("reminders.body.hour"),
      };
    default:
      return { title: "Via Fidei", body: t("reminders.body.general") };
  }
}
