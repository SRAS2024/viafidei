import { create } from "zustand";

import {
  HOURS,
  prayedItemType,
  type HourKey,
  type PrayedItem,
  type ReadingDay,
  type Reminder,
} from "@/reminders/model";
import { changeKept, persist } from "./phone";

/**
 * The reminders on this phone (never synced: they belong to this phone's clock). They stay while
 * nobody is signed in; before another member comes in they go to the shelf of the one whose they
 * are (src/account/door.ts).
 */
export type RemindersState = {
  items: Reminder[];
  readings: {
    enabled: boolean;
    /** 1.2: false while the 8:00 reminder is off (the readings stay in My Content). */
    notify?: boolean;
    days: ReadingDay[];
    church: string | null;
    /** The last download said this Church has no readings yet (nothing is scheduled). */
    unavailable: boolean;
  };
  /** The time zone the schedule was last made in (a change reschedules). */
  scheduledTz: string | null;
  save: (r: Reminder) => void;
  remove: (id: string) => void;
  /** 1.2: its reminder on or off; the prayer stays in My Content either way. */
  setNotify: (id: string, on: boolean) => void;
  /** 1.2: no longer one of My Content's prayers (an Hour is unchosen, any other is deleted). */
  stopPraying: (id: string) => void;
  setReadings: (patch: Partial<RemindersState["readings"]>) => void;
  setScheduledTz: (tz: string | null) => void;
  /**
   * 1.5: the item a prayer reminder prays lives at another address now (an old slug, a merged
   * duplicate): the reminder follows it, and is scheduled again with the new link.
   */
  moveItem: (from: { type: string; slug: string }, to: Required<PrayedItem>) => void;
};

export const REMINDERS_STORAGE_KEY = "viafidei-reminders";
const SLUG = /^[a-z0-9][a-z0-9-]{0,199}$/i;
/** An item's id, as the API gives it (a cuid). */
const ID = /^[a-z0-9_-]{1,64}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** The seven Hours, off until chosen, at their customary times. */
export function hourReminders(): Reminder[] {
  return HOURS.map((h) => ({
    id: `hour-${h.key}`,
    kind: "hour" as const,
    enabled: false,
    hour: h.hour,
    minute: h.minute,
    repeat: { kind: "daily" as const },
    hourKey: h.key,
  }));
}

/**
 * Pure and tested: only well-formed reminders survive what was stored; the Hours are always there.
 * A prayer reminder keeps the type of what it prays (1.2: a novena or a devotion too); one stored
 * by 1.1 (always type "prayer") or with no known type is read as a prayer, so none is lost.
 */
export function cleanReminders(persisted: unknown): Reminder[] {
  const p = (persisted && typeof persisted === "object" ? persisted : {}) as { items?: unknown };
  const raw = Array.isArray(p.items) ? p.items : [];
  const ok = raw.filter((x): x is Reminder => {
    if (!x || typeof x !== "object") return false;
    const r = x as Reminder;
    if (
      typeof r.id !== "string" ||
      !["general", "rosary", "chaplet", "prayer", "hour"].includes(r.kind)
    )
      return false;
    if (!Number.isInteger(r.hour) || r.hour < 0 || r.hour > 23) return false;
    if (!Number.isInteger(r.minute) || r.minute < 0 || r.minute > 59) return false;
    const rp = r.repeat as Reminder["repeat"] | undefined;
    if (!rp || !["daily", "weekly", "biweekly"].includes(rp.kind)) return false;
    if (
      rp.kind !== "daily" &&
      !(Number.isInteger(rp.weekday) && rp.weekday >= 0 && rp.weekday <= 6)
    )
      return false;
    if (rp.kind === "biweekly" && !DATE.test(rp.anchor)) return false;
    if (
      r.kind === "prayer" &&
      !(r.prayer && SLUG.test(r.prayer.slug) && typeof r.prayer.title === "string")
    )
      return false;
    if (r.kind === "hour" && !HOURS.some((h) => h.key === r.hourKey)) return false;
    return true;
  });
  // `notify` is kept only as false (off); anything else is the default, on. A novena's end is
  // kept only as a civil date.
  const tidy = (r: Reminder): Reminder => {
    const { notify, until, ...base } = r;
    const rest = typeof until === "string" && DATE.test(until) ? { ...base, until } : base;
    const kept =
      r.kind === "prayer" && r.prayer
        ? {
            ...rest,
            prayer: {
              type: prayedItemType(r.prayer.type),
              slug: r.prayer.slug,
              title: r.prayer.title,
              ...(typeof r.prayer.id === "string" && ID.test(r.prayer.id)
                ? { id: r.prayer.id }
                : null),
            },
          }
        : rest;
    return notify === false ? { ...kept, notify: false } : kept;
  };
  const hours = hourReminders().map((h) => ok.find((r) => r.id === h.id) ?? h);
  return [...hours, ...ok.filter((r) => r.kind !== "hour")].map(tidy);
}

function cleanReadings(persisted: unknown): RemindersState["readings"] {
  const p = (persisted && typeof persisted === "object" ? persisted : {}) as { readings?: unknown };
  const r = (p.readings && typeof p.readings === "object" ? p.readings : {}) as Record<
    string,
    unknown
  >;
  const days = Array.isArray(r.days)
    ? (r.days as ReadingDay[]).filter((d) => d && DATE.test(d.date)).slice(0, 14)
    : [];
  return {
    enabled: r.enabled === true,
    ...(r.notify === false ? { notify: false } : null),
    days,
    church: typeof r.church === "string" ? r.church : null,
    unavailable: r.unavailable === true,
  };
}

export const useReminders = create<RemindersState>()(
  persist(
    (set, get) => ({
      items: hourReminders(),
      readings: { enabled: false, days: [], church: null, unavailable: false },
      scheduledTz: null,
      save: (r) => {
        const rest = get().items.filter((x) => x.id !== r.id);
        const i = get().items.findIndex((x) => x.id === r.id);
        const items = [...rest];
        items.splice(i < 0 ? items.length : i, 0, r);
        set({ items });
      },
      remove: (id) => set({ items: get().items.filter((x) => x.id !== id || x.kind === "hour") }),
      setNotify: (id, on) =>
        set({
          items: get().items.map((x) => {
            if (x.id !== id) return x;
            const { notify: _was, ...rest } = x;
            // On: prayed and reminded (an Hour turned on is chosen too).
            return on ? { ...rest, enabled: true } : { ...rest, notify: false };
          }),
        }),
      stopPraying: (id) => {
        const r = get().items.find((x) => x.id === id);
        if (!r) return;
        if (r.kind !== "hour") {
          get().remove(id);
          return;
        }
        // The Hour goes back to its place among the seven, not chosen, its reminder on again.
        const { notify: _was, ...rest } = r;
        set({ items: get().items.map((x) => (x.id === id ? { ...rest, enabled: false } : x)) });
      },
      setReadings: (patch) => set({ readings: { ...get().readings, ...patch } }),
      setScheduledTz: (scheduledTz) => set({ scheduledTz }),
      moveItem: (from, to) => {
        const prays = (r: Reminder) =>
          r.kind === "prayer" &&
          r.prayer?.slug === from.slug &&
          prayedItemType(r.prayer.type) === prayedItemType(from.type);
        if (!SLUG.test(to.slug) || !get().items.some(prays)) return;
        set({
          items: get().items.map((r) =>
            prays(r) && r.prayer
              ? {
                  ...r,
                  prayer: {
                    type: prayedItemType(to.type),
                    slug: to.slug,
                    title: to.title || r.prayer.title,
                    id: to.id,
                  },
                }
              : r,
          ),
        });
      },
    }),
    {
      name: REMINDERS_STORAGE_KEY,
      version: 1,
      partialize: (s) => ({ items: s.items, readings: s.readings, scheduledTz: s.scheduledTz }),
      merge: (persisted, current) => ({
        ...current,
        items: cleanReminders(persisted),
        readings: cleanReadings(persisted),
        scheduledTz:
          typeof (persisted as { scheduledTz?: unknown })?.scheduledTz === "string"
            ? (persisted as { scheduledTz: string }).scheduledTz
            : null,
      }),
    },
  ),
);

export function isHourKey(v: unknown): v is HourKey {
  return HOURS.some((h) => h.key === v);
}

const NO_READINGS: RemindersState["readings"] = {
  enabled: false,
  days: [],
  church: null,
  unavailable: false,
};

/** Another member, or the account was deleted: the seven Hours, off, are all that is left. */
export function forgetReminders(): void {
  changeKept(useReminders, () => ({
    items: hourReminders(),
    readings: NO_READINGS,
    scheduledTz: null,
  }));
}

/** A member's reminders, for their shelf (src/account/shelf.ts); null when they have set none. */
export type RemindersPart = Pick<RemindersState, "items" | "readings">;

const asAtFirst = (r: Reminder) =>
  JSON.stringify(r) === JSON.stringify(hourReminders().find((h) => h.id === r.id));

export function takeReminders(): RemindersPart | null {
  const { items, readings } = useReminders.getState();
  const own = !items.every(asAtFirst) || readings.enabled || readings.notify === false;
  return own ? { items, readings } : null;
}

/** Puts them in again. What was set here since stands, and twice does no more. */
export function giveBackReminders(part: unknown): void {
  const [items, readings] = [cleanReminders(part), cleanReadings(part)];
  useReminders.setState((s) => {
    const here = new Set(s.items.map((r) => r.id));
    return {
      items: [
        ...s.items.map((r) => (asAtFirst(r) && items.find((back) => back.id === r.id)) || r),
        ...items.filter((r) => !here.has(r.id)),
      ],
      readings: s.readings.enabled || s.readings.notify === false ? s.readings : readings,
    };
  });
}
