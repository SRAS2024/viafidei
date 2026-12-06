import { READINGS_SESSION } from "@/inbox/completions";
import { readingsSessionHref, sessionHrefFor } from "@/inbox/open";
import { READINGS_HOUR, type ReadingsPlan, type Reminder, type Repeat } from "@/reminders/model";

/** One prayer of My Content's Praying: a reminder, or the day's readings. */
export type PrayingItem = {
  /** The reminder's id, or "readings": also its session id (?session=) and completions id. */
  id: string;
  hour: number;
  minute: number;
  repeat: Repeat;
  /** Its reminder (notification) is on. */
  notify: boolean;
  /** Where it opens to pray (null: a moment of prayer has no page). */
  href: string | null;
  /** Its editor (null for the readings: always 8:00 a.m., every day). */
  edit: string | null;
  /** The reminder itself (absent for the readings). */
  reminder?: Reminder;
};

/**
 * Pure and tested: the prayers the person prays, in the order of the day (earliest first): every
 * reminder they added, each chosen Hour, and the day's readings while their reminder is on.
 * `items` are the reminders in use (src/hours/availability.ts remindersInUse).
 */
export function prayingList(items: readonly Reminder[], readings: ReadingsPlan): PrayingItem[] {
  const out: PrayingItem[] = items
    .filter((r) => r.kind !== "hour" || r.enabled)
    .map((r) => ({
      id: r.id,
      hour: r.hour,
      minute: r.minute,
      repeat: r.repeat,
      notify: r.enabled && r.notify !== false,
      href: sessionHrefFor(r),
      edit: `/reminders/edit?id=${encodeURIComponent(r.id)}`,
      reminder: r,
    }));
  if (readings.enabled) {
    out.push({
      id: READINGS_SESSION,
      hour: READINGS_HOUR,
      minute: 0,
      repeat: { kind: "daily" },
      notify: readings.notify !== false,
      href: readingsSessionHref(),
      edit: null,
    });
  }
  // Stable within a time: the order they were added in.
  return out
    .map((p, i) => ({ p, i }))
    .sort((a, b) => a.p.hour * 60 + a.p.minute - (b.p.hour * 60 + b.p.minute) || a.i - b.i)
    .map(({ p }) => p);
}
