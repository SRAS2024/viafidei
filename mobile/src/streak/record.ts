/**
 * What counts as praying on a day (1.4, design D6), recorded the moment it happens:
 * 1. Complete is pressed, on a prayer opened from its reminder or on its card in Saved
 *    (src/inbox/session.ts);
 * 2. Pray along reaches the end of a prayer, in any player, also behind the lock screen
 *    (src/audio/index.ts);
 * 3. a prayer is kept open long enough to pray it (./usePrayedHere.ts).
 * Nothing else does: not opening the app, a reminder, saving, a journal or a goal.
 *
 * Nothing here may slow, stop or change a prayer, so nothing is drawn, said or felt, nothing
 * waits, and nothing throws.
 */
import { monotonicNow, type Snapshot } from "@/audio/engine";
import { civil } from "@/reminders/model";
import { todayHere } from "@/reminders/useToday";
import { useAccount } from "@/store/account";
import { usePrayerDays, whenPrayerDaysRead } from "@/store/prayerDays";
import { datesToRecord } from "./days";
import { datesNow } from "./now";

/*
 * The evidence of a day, as the phone keeps it for today and yesterday (DayMark), so that
 * "Mark as not prayed" takes back that prayer's own and no other's.
 */
const completed = (session: string) => `done:${session}`;
const OPEN = "open:";
const keptOpen = (paths: readonly string[]) => `${OPEN}${[...new Set(paths)].join(" ")}`;
/** Pray along is never taken back, so which prayer it was is not kept. */
const PRAYED_ALONG = "along";

function quietly(run: () => void): void {
  try {
    run();
  } catch {
    // The day is not counted; the prayer goes on untouched.
  }
}

function record(evidence: string, now: Date, startedAt: Date | null = null): void {
  quietly(() => {
    const owner = useAccount.getState().user?.id;
    if (!owner) return;
    whenPrayerDaysRead(() =>
      quietly(() => {
        const s = usePrayerDays.getState();
        const mine = s.owner === owner;
        const { zone, today, there } = datesNow(mine ? s.lastZone : null, now);
        const startedOn = startedAt ? civil(startedAt, zone) : null;
        const days = datesToRecord(mine ? s.days : [], today, there, startedOn);
        s.record(owner, { today, days, evidence, zone });
      }),
    );
  });
}

/** Complete was pressed for the session `id` (a reminder, or the readings). */
export function recordCompleted(id: string, now = new Date()): void {
  record(completed(id), now);
}

/** When each page's prayer was last marked as not prayed (a clock that only moves forward). */
const takenBackAt = new Map<string, number>();

/**
 * A prayer's page was kept open long enough. `paths`: the addresses it is known by (its own, and
 * the one it was opened with, when the item has moved). `since`: when this visit began; marked as
 * not prayed since then, it does not count again. `startedAt`: when it was last come to, so a
 * prayer prayed over midnight counts for both days, as Pray along does.
 */
export function recordKeptOpen(
  paths: readonly string[],
  opts: { since: number; startedAt: Date; now?: Date },
): void {
  if (paths.some((p) => (takenBackAt.get(p) ?? Number.NEGATIVE_INFINITY) >= opts.since)) return;
  record(keptOpen(paths), opts.now ?? new Date(), opts.startedAt);
}

/**
 * "Mark as not prayed": that prayer's evidence for today goes, both its Complete and its page
 * kept open at `path` (null: it has no page). The day goes only when nothing else says it was
 * prayed and this phone was the one that added it.
 */
export function takeBackCompleted(id: string, path: string | null, now = new Date()): void {
  quietly(() => {
    if (path) takenBackAt.set(path, monotonicNow());
    const owner = useAccount.getState().user?.id;
    if (!owner) return;
    whenPrayerDaysRead(() =>
      quietly(() =>
        usePrayerDays
          .getState()
          .takeBack(
            owner,
            todayHere(now),
            (e) =>
              e === completed(id) ||
              (path !== null &&
                e.startsWith(OPEN) &&
                e.slice(OPEN.length).split(" ").includes(path)),
          ),
      ),
    );
  });
}

/**
 * The listener that watches the one Pray along player for a prayer reaching its end. "Finished"
 * comes only when every line has been prayed (there is no skip), and the player says it again
 * when the speed is changed afterwards, so only the change into it counts. The day is written at
 * once, not on a timer: behind the lock screen Android runs none. A prayer begun the day before
 * counts for that day too.
 */
export function watchPrayAlong(): (s: Pick<Snapshot, "state">) => void {
  let state: Snapshot["state"] = "idle";
  let began: Date | null = null;
  return (s) => {
    const was = state;
    state = s.state;
    if (was === state) return;
    if (was === "preparing" && state === "playing") began = new Date();
    else if (state === "finished") record(PRAYED_ALONG, new Date(), began);
  };
}
