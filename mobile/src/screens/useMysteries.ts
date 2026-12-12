import { useCallback, useState } from "react";

import type { ItemDetail, RosarySet } from "@/api/types";
import { targetKey, usePlayer, type PrayAlongTarget, type Snapshot } from "@/audio";
import { isActiveState } from "@/audio/nowPraying";
import { rosarySetOn } from "@/i18n/content";
import { weekdayOf } from "@/reminders/model";
import { usePrayingDay, useToday } from "@/reminders/useToday";
import { useWhenShown } from "@/routes/whenShown";

type PrayAlong = ItemDetail["prayAlong"];

/** What Pray along prays for a set: the website's own target, or the guide's with this set. */
function targetOf(set: RosarySet, guide: PrayAlong): PrayAlongTarget | null {
  const own = set.prayAlong ?? (guide ? { ...guide, set: set.key } : null);
  return own && { kind: own.kind as PrayAlongTarget["kind"], slug: own.slug, set: own.set };
}

/**
 * The Rosary's sets of mysteries as its page marks, shows and prays them, by the days each set
 * carries and the day it is where the phone is (`said`, the website's, are those of the day it
 * answered, which may be long past).
 *
 * The mark moves at midnight. What is on show does not: they are the mysteries of the day the
 * page is prayed on (usePrayingDay), and others that were chosen, or that are being prayed, stay
 * under the hand for that day, and to the end of the prayer. On another day the page is on that
 * day's own again.
 */
export function useMysteries(sets: RosarySet[], said: string, guide: PrayAlong) {
  const todays = rosarySetOn(weekdayOf(useToday()), sets) ?? said;
  const day = usePrayingDay();
  const own = rosarySetOn(weekdayOf(day), sets) ?? said;
  /** The set that stays on show, and the day it was chosen or prayed on. */
  const [held, setHeld] = useState<{ key: string; on: string } | null>(null);
  /** The set being prayed, if it is one of these. */
  const prayedOf = useCallback(
    (player: Snapshot) =>
      isActiveState(player.state)
        ? sets.find((s) => {
            const target = targetOf(s, guide);
            return target !== null && targetKey(target) === player.key;
          })?.key
        : undefined,
    [sets, guide],
  );
  const prayed = usePlayer(prayedOf);
  if (prayed && !held) setHeld({ key: prayed, on: day });
  useWhenShown(
    useCallback(() => {
      const praying = prayedOf(usePlayer.getState());
      setHeld((h) => (h && h.on !== day && h.key !== praying ? null : h));
    }, [prayedOf, day]),
  );
  const set = sets.find((s) => s.key === (held?.key ?? own)) ?? sets[0];
  return {
    set,
    target: set ? targetOf(set, guide) : null,
    todays,
    choose: (key: string) => setHeld({ key, on: day }),
  };
}
