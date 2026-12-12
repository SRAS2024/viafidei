import type { ItemType } from "@/api/types";
import { READINGS_SESSION } from "@/inbox/completions";
import { readingsSessionHref, sessionHrefFor } from "@/inbox/open";
import {
  prayedItemType,
  READINGS_HOUR,
  type ReadingsPlan,
  type Reminder,
  type Repeat,
} from "@/reminders/model";

/** One prayer of My Content's Praying: a reminder, or the day's readings. */
export type PrayingItem = {
  /** The reminder's id, or "readings": also its session id (?session=) and completions id. */
  id: string;
  hour: number;
  minute: number;
  repeat: Repeat;
  /** A novena's last day (its nine days end there); absent for everything else. */
  until?: string;
  /** Its reminder (notification) is on. */
  notify: boolean;
  /** Where it opens to pray (null: a moment of prayer has no page). */
  href: string | null;
  /** Its editor (null for the readings: always 8:00 a.m., every day). */
  edit: string | null;
  /** The reminder itself (absent for the readings). */
  reminder?: Reminder;
  /**
   * The readings only: what is kept for praying without a connection ("saved" days), or that
   * the chosen Church has no readings yet (nothing is scheduled then).
   */
  readingsNote?: { kind: "saved"; days: number } | { kind: "unavailable" };
};

/**
 * Pure and tested: the prayers the person prays, in the order of the day (earliest first): every
 * reminder they added, each chosen Hour, and the day's readings while their reminder is on.
 * `items` are the reminders in use (src/hours/availability.ts remindersInUse); `today` is the
 * reader's civil date.
 */
export function prayingList(
  items: readonly Reminder[],
  readings: ReadingsPlan,
  today: string,
): PrayingItem[] {
  const out: PrayingItem[] = items
    .filter((r) => r.kind !== "hour" || r.enabled)
    .map((r) => ({
      id: r.id,
      hour: r.hour,
      minute: r.minute,
      repeat: r.repeat,
      ...(r.until !== undefined ? { until: r.until } : null),
      notify: r.enabled && r.notify !== false,
      href: sessionHrefFor(r),
      edit: `/reminders/edit?id=${encodeURIComponent(r.id)}`,
      reminder: r,
    }));
  if (readings.enabled) {
    // The days still to come: after some days offline, those behind are of no use any more.
    const saved = readings.days.filter((d) => d.date >= today).length;
    out.push({
      id: READINGS_SESSION,
      hour: READINGS_HOUR,
      minute: 0,
      repeat: { kind: "daily" },
      notify: readings.notify !== false,
      href: readingsSessionHref(),
      edit: null,
      // As 1.1's Reminders page said it: the week kept on the device, or why none is.
      ...(readings.unavailable && !readings.days.length
        ? { readingsNote: { kind: "unavailable" as const } }
        : saved
          ? { readingsNote: { kind: "saved" as const, days: saved } }
          : null),
    });
  }
  // Stable within a time: the order they were added in.
  return out
    .map((p, i) => ({ p, i }))
    .sort((a, b) => a.p.hour * 60 + a.p.minute - (b.p.hour * 60 + b.p.minute) || a.i - b.i)
    .map(({ p }) => p);
}

/**
 * Pure and tested: what kind of item a prayer of Praying is, when it is not a plain prayer (1.2:
 * a novena or a devotion added with Pray this daily), so its card can say so; null otherwise.
 */
export function prayedKindOf(r: Reminder | undefined): ItemType | null {
  if (r?.kind !== "prayer" || !r.prayer) return null;
  const type = prayedItemType(r.prayer.type);
  return type === "prayer" ? null : type;
}
