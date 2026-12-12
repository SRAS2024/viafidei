/**
 * The days of prayer follow the member (1.4, docs/api-v1.md §7.10): `GET /api/v1/me/prayer-days`
 * when nothing waits here, else one `PATCH` whose answer is the merged list. Afterwards the
 * phone's list is that answer with what still waits here (src/store/prayerDays.ts).
 *
 * - Anything that fails (offline, an older server's 404, 429, a server error) leaves the queue as
 *   it is: the next launch, return to the app or prayer sends it again. Sending twice is harmless.
 * - While the Agreement waits, no day prayed is sent: they wait here, and the streak still shows.
 *   A 403 `agreement_required` never opens the Agreement from here, where it would open over a
 *   prayer being prayed: the check at launch does (src/account). What erases or takes back a day
 *   is never held, as on the server.
 * - The account lets a streak's days go 60 days after the last one it heard of. A streak that went
 *   on here meanwhile, unheard, is sent again whole (letGoByAccount in src/streak/days.ts).
 * - A sync that ends after its account signed out changes nothing.
 */
import type { AccountApi, PrayerDaysChange } from "@/api/account";
import { ApiError } from "@/api/errors";
import { todayHere } from "@/reminders/useToday";
import { useAccount } from "@/store/account";
import {
  keepPrayerDaysOf,
  prayerDaysWaiting,
  usePrayerDays,
  whenPrayerDaysRead,
  type Change,
} from "@/store/prayerDays";
import { datesNow } from "@/streak/now";

/** More calls than any queue needs (each takes 400 days): a bound, never reached in practice. */
const MAX_CALLS = 30;

const stillSignedIn = (userId: string) => useAccount.getState().user?.id === userId;

const isAgreementHold = (e: unknown) =>
  e instanceof ApiError && e.status === 403 && e.reason === "agreement_required";

/** Pure and tested: a change as the account takes it (an empty list is left out). */
export function prayerDaysBody(c: Change): PrayerDaysChange {
  return {
    ...(c.clear ? { clear: true as const } : null),
    ...(c.remove.length ? { remove: c.remove } : null),
    ...(c.add.length ? { add: c.add } : null),
  };
}

async function once(a: AccountApi): Promise<void> {
  const userId = useAccount.getState().user?.id;
  if (!userId) return;
  await new Promise<void>((resolve) => whenPrayerDaysRead(resolve));
  if (!stillSignedIn(userId)) return;
  // Another account's days never reach this one.
  keepPrayerDaysOf(userId);
  let held = useAccount.getState().agreementRequired;
  for (let call = 0; call < MAX_CALLS; call++) {
    const change = usePrayerDays.getState().nextChange(held);
    try {
      if (change?.clear && change.clear.on !== todayHere()) {
        // Erased here on an earlier day, and not heard by the account until now: what was prayed
        // since on another phone stays.
        const all = await a.prayerDays();
        if (!stillSignedIn(userId)) return;
        if (all.some((d) => d > change.clear!.on)) {
          usePrayerDays.getState().eraseUpTo(change.clear, all);
          continue;
        }
      }
      const days = change ? await a.changePrayerDays(prayerDaysBody(change)) : await a.prayerDays();
      if (!stillSignedIn(userId)) return;
      const s = usePrayerDays.getState();
      s.answered(userId, days, change, datesNow(s.lastZone));
      // More than one call's worth waited (or more came meanwhile): the rest goes now.
      if (!prayerDaysWaiting(held)) return;
    } catch (e) {
      if (!isAgreementHold(e) || !change || held) return;
      // The account waits for the Agreement: what may go without it (an erase, a day taken back)
      // goes by itself, and the days prayed wait here.
      held = true;
      if (!change.clear && !change.remove.length) return;
    }
  }
}

/** Waits for `work`, but no longer than `ms`: it goes on by itself after that. */
export async function atMost(ms: number, work: Promise<unknown>): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const cap = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, ms);
  });
  await Promise.race([work.catch(() => undefined), cap]);
  clearTimeout(timer);
}

let running: Promise<void> | null = null;
let again = false;

/** Runs the sync; asked again while one is on its way, one more follows it (and is waited for). */
export function syncPrayerDaysWith(a: AccountApi): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    try {
      do {
        again = false;
        await once(a);
      } while (again);
    } finally {
      running = null;
      again = false;
    }
  })();
  return running;
}
