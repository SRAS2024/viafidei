import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";

import { watchTheDay } from "@/reminders/useToday";
import { deviceTimeZone } from "@/screens/time";
import { useAccount } from "@/store/account";
import { usePrayerDays } from "@/store/prayerDays";
import { streakOf } from "./days";
import { datesNow } from "./now";

/** The streak of `member` now, in the phone's zone as it is now (0: none, or another's days). */
export function streakHere(member: string | null, now = new Date()): number {
  const { owner, days, lastZone } = usePrayerDays.getState();
  if (member === null || owner !== member || !days.length) return 0;
  const { today, there } = datesNow(lastZone, now);
  return streakOf(days, today, there);
}

/** The zones whose midnight can change it: the phone's, and that of the last prayer. */
function zonesNow(): string[] {
  const { lastZone } = usePrayerDays.getState();
  return lastZone ? [deviceTimeZone(), lastZone] : [deviceTimeZone()];
}

/**
 * The member's prayer streak, in days, kept true while its page is on the screen: it changes as a
 * prayer is recorded or the account answers, at midnight (here, or where this phone last prayed),
 * when the page or the app comes back to the front, and when the phone's zone or clock changes.
 * Only a change of the number draws anything. After Log out the page is drawn for a moment more,
 * while the landing takes over: the number stays as it was.
 */
export function useStreak(): number {
  const member = useAccount((a) => a.user?.id ?? null);
  const [days, setDays] = useState(() => streakHere(member));
  const look = useCallback(() => {
    if (useAccount.getState().user?.id === member) setDays(streakHere(member));
  }, [member]);
  useEffect(() => usePrayerDays.subscribe(look), [look]);
  useFocusEffect(useCallback(() => watchTheDay(look, zonesNow), [look]));
  return days;
}
