import { create } from "zustand";

import { addDays } from "@/reminders/model";
import { cleanDays, DAYS_PER_CALL, isPrayerDay, letGoByAccount, runOf } from "@/streak/days";
import { changeKept, persist } from "./phone";

/**
 * The days the member prayed (1.4, design D6): dates and nothing else, kept with the account
 * (docs/api-v1.md §7.10) and here, so the streak shows and grows offline. They belong to the
 * account signed in (`owner`). A change made here waits in `pending` (kept across launches)
 * until the account has answered for it; src/sync/prayerDays.ts sends it.
 *
 * `lastZone` and `marks` never leave the phone. The streak is a store of its own, fed from the
 * Prayed marks (src/inbox/completions.ts) and never the other way round.
 */

/**
 * A day the account has not answered for. `sent`: the account may have heard of it (its answer
 * may have been lost), so taking it back must be told too; a day never sent just goes.
 */
export type WaitingDay = { op: "add" | "remove"; sent?: true };

/**
 * What said that a day was prayed, for today and yesterday only, so that "Mark as not prayed",
 * here or on another phone, knows what is left: the evidence (src/streak/record.ts), the days
 * this phone added on the strength of it, and the zone of the prayer before it.
 */
export type DayMark = { evidence: string[]; added: string[]; zoneBefore: string | null };

/** "Erase prayer streak", asked for on the civil day `on` and not yet heard by the account. */
export type WaitingErase = { on: string };

/** One call to the account: what it asks, and the queue's own entries that it answers for. */
export type Change = {
  clear: WaitingErase | null;
  remove: string[];
  add: string[];
  entries: [date: string, entry: WaitingDay][];
};

type PrayerDaysData = {
  /** The account these are for (null: none yet). */
  owner: string | null;
  /** The days prayed, newest first: the account's last answer and what still waits. */
  days: string[];
  pending: Record<string, WaitingDay>;
  clear: WaitingErase | null;
  /** The time zone in which this phone last recorded a prayer. */
  lastZone: string | null;
  marks: Record<string, DayMark>;
};

export type PrayerDaysState = PrayerDaysData & {
  /** Counts every change the account must hear of, so the sync is asked for each. */
  edits: number;
  /** A prayer was prayed: `days` (today first) are added for `owner`, with what said so. */
  record: (
    owner: string,
    prayer: { today: string; days: string[]; evidence: string; zone: string },
  ) => void;
  /** Today's evidence that `undone` names goes; with none left, so do the days it added. */
  takeBack: (owner: string, today: string, undone: (evidence: string) => boolean) => void;
  /** The next call to the account, or null when nothing waits that may be sent now. */
  nextChange: (held: boolean) => Change | null;
  /**
   * The account's answer (to `change`, or to a plain question): its days, and what still waits.
   * `today`, `there`: the rule's dates now (src/streak/now.ts).
   */
  answered: (
    owner: string,
    days: readonly string[],
    change: Change | null,
    dates: { today: string; there: string },
  ) => void;
  /** "Erase prayer streak": nothing is left here, and the account is told to erase it too. */
  erase: (owner: string, today: string) => void;
  /**
   * An erase that waited for days, and the account has days prayed since on another phone
   * (`days` are all it has): only those up to the day it was asked for go.
   */
  eraseUpTo: (clear: WaitingErase, days: readonly string[]) => void;
};

export const PRAYER_DAYS_STORAGE_KEY = "viafidei-prayer-days";

const EVIDENCE_MAX = 700;
const ZONE_MAX = 64;

const empty = (): PrayerDaysData => ({
  owner: null,
  days: [],
  pending: {},
  clear: null,
  lastZone: null,
  marks: {},
});

/** Pure and tested: the account's days with what still waits here: added on top, taken away. */
export function withWaiting(
  days: readonly string[],
  pending: Readonly<Record<string, WaitingDay>>,
): string[] {
  return cleanDays([
    ...days.filter((d) => pending[d]?.op !== "remove"),
    ...Object.keys(pending).filter((d) => pending[d]!.op === "add"),
  ]);
}

/**
 * The days a prayer was prayed on here that the account lacks (`kept` is what it has) though it
 * has the day before: marked as not prayed on another phone, where another prayer was prayed that
 * day. They stand. Without the day before, the days may have been erased there, and nothing is
 * brought back.
 */
function prayedHereToo(
  marks: Readonly<Record<string, DayMark>>,
  kept: ReadonlySet<string>,
  pending: Readonly<Record<string, WaitingDay>>,
): string[] {
  return Object.keys(marks).filter((d) => !kept.has(d) && !pending[d] && kept.has(addDays(d, -1)));
}

/** The marks that Undo can still need: today's and yesterday's (and tomorrow's, lived east of here). */
function recentMarks(marks: Record<string, DayMark>, today: string): Record<string, DayMark> {
  const from = addDays(today, -1);
  const to = addDays(today, 1);
  return Object.fromEntries(Object.entries(marks).filter(([d]) => d >= from && d <= to));
}

const sameDays = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((d, i) => d === b[i]);

const samePending = (a: PrayerDaysData["pending"], b: PrayerDaysData["pending"]) =>
  Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((d) => a[d] === b[d]);

const text = (v: unknown, max: number): string | null =>
  typeof v === "string" && v.length > 0 && v.length <= max ? v : null;

/** Pure and tested: only what is well formed survives what was stored. */
export function cleanPrayerDays(persisted: unknown): PrayerDaysData {
  const p = (persisted && typeof persisted === "object" ? persisted : {}) as Record<
    string,
    unknown
  >;
  const owner = text(p.owner, 200);
  // Days that are nobody's are kept for nobody.
  if (!owner) return empty();
  const pending: Record<string, WaitingDay> = {};
  for (const [date, raw] of Object.entries((p.pending ?? {}) as Record<string, unknown>)) {
    const op = (raw as WaitingDay | null)?.op;
    if (!isPrayerDay(date) || (op !== "add" && op !== "remove")) continue;
    pending[date] = { op, ...((raw as WaitingDay).sent === true ? { sent: true } : null) };
  }
  const marks: Record<string, DayMark> = {};
  for (const [date, raw] of Object.entries((p.marks ?? {}) as Record<string, unknown>)) {
    if (!isPrayerDay(date) || !raw || typeof raw !== "object") continue;
    const m = raw as Record<string, unknown>;
    const evidence = (Array.isArray(m.evidence) ? m.evidence : [])
      .map((e) => text(e, EVIDENCE_MAX))
      .filter((e): e is string => e !== null);
    if (!evidence.length) continue;
    marks[date] = {
      evidence,
      added: cleanDays(m.added),
      zoneBefore: text(m.zoneBefore, ZONE_MAX),
    };
  }
  return {
    owner,
    days: withWaiting(cleanDays(p.days), pending),
    pending,
    clear: isPrayerDay((p.clear as WaitingErase | null)?.on)
      ? { on: (p.clear as WaitingErase).on }
      : null,
    lastZone: text(p.lastZone, ZONE_MAX),
    marks,
  };
}

let read = false;
const whenReadQueue: (() => void)[] = [];

/** What was kept has been read (or could not be): what waited for it is done, in order. */
function nowRead(): void {
  read = true;
  for (const run of whenReadQueue.splice(0)) run();
}

/**
 * Runs `run` once the kept days have been read: at once, except in the first moments after a
 * launch. A prayer marked in those moments is then added to the days that were kept, not
 * written over them.
 */
export function whenPrayerDaysRead(run: () => void): void {
  if (read) run();
  else whenReadQueue.push(run);
}

export const usePrayerDays = create<PrayerDaysState>()(
  persist(
    (set, get) => ({
      ...empty(),
      edits: 0,
      record: (owner, { today, days, evidence, zone }) =>
        set((s) => {
          if (!isPrayerDay(today)) return s;
          // Another account's days never meet this one's (signing in drops them already).
          const mine = s.owner === owner ? s : { ...empty(), owner };
          const fresh = cleanDays(days).filter((d) => !mine.days.includes(d));
          const mark = mine.marks[today] ?? {
            evidence: [],
            added: [],
            zoneBefore: mine.lastZone,
          };
          const known = mark.evidence.includes(evidence);
          if (mine === s && known && !fresh.length && s.lastZone === zone) return s;
          const pending = { ...mine.pending };
          for (const d of fresh) {
            // Taken back a moment ago and prayed again: the account may know the day.
            pending[d] = pending[d] ? { op: "add", sent: true } : { op: "add" };
          }
          return {
            owner,
            days: cleanDays([...fresh, ...mine.days]),
            pending,
            clear: mine.clear,
            lastZone: zone.slice(0, ZONE_MAX),
            marks: recentMarks(
              {
                ...mine.marks,
                [today]: {
                  evidence: known ? mark.evidence : [...mark.evidence, evidence],
                  added: cleanDays([...mark.added, ...fresh]),
                  zoneBefore: mark.zoneBefore,
                },
              },
              today,
            ),
            edits: fresh.length ? s.edits + 1 : s.edits,
          };
        }),
      takeBack: (owner, today, undone) =>
        set((s) => {
          const mark = s.owner === owner ? s.marks[today] : undefined;
          if (!mark) return s;
          const evidence = mark.evidence.filter((e) => !undone(e));
          if (evidence.length === mark.evidence.length) return s;
          if (evidence.length) return { marks: { ...s.marks, [today]: { ...mark, evidence } } };
          // Nothing says any more that this day was prayed: what this phone added for it goes,
          // except a day that has a prayer of its own.
          const marks = { ...s.marks };
          delete marks[today];
          const gone = mark.added.filter((d) => !marks[d]);
          const pending = { ...s.pending };
          for (const d of gone) {
            if (pending[d]?.op === "add" && !pending[d].sent) delete pending[d];
            else pending[d] = { op: "remove" };
          }
          return {
            days: s.days.filter((d) => !gone.includes(d)),
            pending,
            marks,
            lastZone: mark.zoneBefore,
            edits: gone.length ? s.edits + 1 : s.edits,
          };
        }),
      nextChange: (held) => {
        const s = get();
        const dates = cleanDays(Object.keys(s.pending));
        const of = (op: WaitingDay["op"]) =>
          dates.filter((d) => s.pending[d]!.op === op).slice(0, DAYS_PER_CALL);
        const remove = of("remove");
        // The account holds a prayer back until its Agreement is accepted: it is not sent at all.
        const add = held ? [] : of("add");
        if (s.clear === null && !remove.length && !add.length) return null;
        const pending = { ...s.pending };
        const unsent = add.filter((d) => !pending[d]!.sent);
        for (const d of unsent) pending[d] = { op: "add", sent: true };
        if (unsent.length) set({ pending });
        return {
          clear: s.clear,
          remove,
          add,
          entries: [...remove, ...add].map((d) => [d, pending[d]!]),
        };
      },
      answered: (owner, server, change, { today, there }) =>
        set((s) => {
          if (s.owner !== null && s.owner !== owner) return s;
          const pending = { ...s.pending };
          // An entry changed while it was on its way waits for the next call.
          for (const [d, entry] of change?.entries ?? []) {
            if (pending[d] === entry) delete pending[d];
          }
          const clear = change && change.clear === s.clear ? null : s.clear;
          const run = runOf(s.days, today, there);
          for (const d of letGoByAccount(run, (day) => day in s.pending, server, today)) {
            pending[d] = { op: "add", sent: true };
          }
          const kept = new Set(server);
          const marks = { ...s.marks };
          // A day sent and not kept has not come yet (a clock that was wrong): it was no day.
          for (const d of change?.add ?? []) if (!kept.has(d) && !pending[d]) delete marks[d];
          for (const d of prayedHereToo(marks, kept, pending)) {
            pending[d] = { op: "add", sent: true };
            // From now on this phone is what says it, so undone here too, it goes.
            marks[d] = { ...marks[d]!, added: cleanDays([...marks[d]!.added, d]) };
          }
          // Erased meanwhile: the account's days are as good as gone.
          const days = withWaiting(clear === null ? server : [], pending);
          if (
            s.owner === owner &&
            s.clear === clear &&
            samePending(s.pending, pending) &&
            sameDays(s.days, days)
          ) {
            return s;
          }
          return { owner, days, pending, clear, marks };
        }),
      erase: (owner, today) =>
        set((s) => ({ ...empty(), owner, clear: { on: today }, edits: s.edits + 1 })),
      eraseUpTo: (clear, server) =>
        set((s) => {
          if (s.clear !== clear) return s;
          const pending = { ...s.pending };
          for (const d of cleanDays(server)) {
            if (d <= clear.on && !pending[d]) pending[d] = { op: "remove" };
          }
          return { clear: null, pending, days: withWaiting(server, pending) };
        }),
    }),
    {
      name: PRAYER_DAYS_STORAGE_KEY,
      version: 1,
      partialize: ({ owner, days, pending, clear, lastZone, marks }) => ({
        owner,
        days,
        pending,
        clear,
        lastZone,
        marks,
      }),
      merge: (persisted, current) => ({ ...current, ...cleanPrayerDays(persisted) }),
      onRehydrateStorage: () => nowRead,
    },
  ),
);

/** Whether something waits that the account would take now (a prayer held back does not count). */
export function prayerDaysWaiting(held: boolean): boolean {
  const s = usePrayerDays.getState();
  return s.clear !== null || Object.values(s.pending).some((p) => p.op === "remove" || !held);
}

/** The login ended, or the account is deleted: no day of prayer stays on this phone. */
export function forgetPrayerDays(): void {
  whenPrayerDaysRead(() => changeKept(usePrayerDays, empty));
}

/**
 * What only this phone knows of the days of `owner`, for their shelf (src/account/shelf.ts): the
 * changes their account has not heard of, and what Undo needs (the marks and the time zone).
 * Null when it is nothing.
 */
export type PrayerDaysPart = Pick<PrayerDaysData, "pending" | "clear" | "marks" | "lastZone">;

export function takeUnsentPrayerDays(owner: string): PrayerDaysPart | null {
  const { owner: of, pending, clear, marks, lastZone } = usePrayerDays.getState();
  const some = Object.keys(pending).length || Object.keys(marks).length || clear || lastZone;
  return of === owner && some ? { pending, clear, marks, lastZone } : null;
}

/**
 * Puts such a part in again, day by day. What was recorded here since stands, and twice does no
 * more; after an erase asked for since, nothing from before it comes back.
 */
export function giveBackPrayerDays(owner: string, part: unknown): void {
  const back = cleanPrayerDays({ ...(part as object | null), owner, days: [] });
  usePrayerDays.setState((s) => {
    const mine = s.owner === owner ? s : { ...empty(), owner };
    if (mine.clear) return s;
    const pending = { ...back.pending, ...mine.pending };
    return {
      owner,
      pending,
      days: withWaiting(back.clear ? [] : mine.days, pending),
      clear: back.clear,
      lastZone: mine.lastZone ?? back.lastZone,
      marks: { ...back.marks, ...mine.marks },
    };
  });
}

/**
 * Signed in as `owner`: another account's days leave the phone (they are never sent to this one).
 * True when there were any, or anything else of it.
 */
export function keepPrayerDaysOf(owner: string): boolean {
  const of = usePrayerDays.getState().owner;
  const another = of !== null && of !== owner;
  if (another) changeKept(usePrayerDays, empty);
  return another;
}
