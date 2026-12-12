import { formatTime } from "@/components/TimeStepper";
import { deviceLocaleTags, translatorFor, type MessageKey, type Translate } from "@/i18n";
import { DEFAULT_LOCALE, resolveLocale } from "@/i18n/locales";
import { comma } from "@/i18n/typography";
import { celebrationWords } from "@/screens/dayWords";
import { useReminders } from "@/store/reminders";
import { useSettings } from "@/store/settings";
import type { Request } from "./model";

type Words = {
  title: string;
  body: string;
  /** Said after the body by the last notice of a reminder that the system has been given. */
  last?: string;
};

type Named = Pick<Request, "kind" | "reminderId" | "date">;

/**
 * What a reminder's notification says, in the app's language (moved out of scheduler.ts in
 * 1.2 so the notifications inbox names a reminder that fired in the same words).
 */
export function notificationWords(req: Named & Pick<Request, "last" | "several">): Words {
  const locale = resolveLocale(useSettings.getState().locale, deviceLocaleTags()) ?? DEFAULT_LOCALE;
  const t = translatorFor(locale);
  return {
    ...(req.several ? severalWords(t, req.several) : wordsOf(t, req)),
    ...(req.last ? { last: t("reminders.last") } : null),
  };
}

/** One notice for several: what each is, with its time where they are not all at the same one. */
function severalWords(t: Translate, all: readonly Request[]): Words {
  const [{ hour, minute }] = all as [Request];
  const apart = all.some((x) => x.hour !== hour || x.minute !== minute);
  const names = all.map((x) => {
    const name = x.kind === "general" ? t("reminders.kind.general") : wordsOf(t, x).title;
    return apart ? `${formatTime(x.hour, x.minute, t.locale)} ${name}` : name;
  });
  return { title: "Via Fidei", body: names.join(comma(t.locale)) };
}

function wordsOf(t: Translate, req: Named): Words {
  const { items, readings } = useReminders.getState();
  const r = items.find((x) => x.id === req.reminderId);
  switch (req.kind) {
    case "readings": {
      // The day's name is known for the days kept on the phone.
      const day = readings.days.find((d) => d.date === req.date);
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
