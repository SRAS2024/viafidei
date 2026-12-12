import { useMemo } from "react";

import { announce } from "@/a11y";
import { promptAgreement } from "@/account/agreementPrompt";
import { useKeptCopy } from "@/api/hooks";
import { askFirst, Box, BoxRow } from "@/components";
import { haptics } from "@/feedback/haptics";
import { useLocale, useT } from "@/i18n";
import { celebrationWords } from "@/screens/dayWords";
import { deviceTimeZone, formatDate } from "@/screens/time";
import { useAccount } from "@/store/account";
import { readingRef, useIsReadingSaved, useSavedReadings } from "@/store/savedReadings";

/**
 * Save beside the day's readings (1.3): the website's box, filled when the readings are in Saved
 * › Saved Readings (its state is spoken: "Saved, selected"). Saving says so; a saved one asks
 * before it is removed, as the website's Favorite does. The readings belong to the account, so
 * the box shows while signed in; the account takes them once the Agreement is accepted (shown
 * now, as for a favorite).
 */
export function SaveReadingsBox({
  date,
  church,
  mass,
  title,
}: {
  date: string;
  church: string;
  /** The Mass shown ("vigil"), or null for the day's. */
  mass: string | null;
  /** What the day is called, as the website names it ("2nd Sunday of Advent"). */
  title: string;
}) {
  const t = useT();
  const locale = useLocale();
  const user = useAccount((s) => s.user);
  const save = useSavedReadings((s) => s.save);
  const remove = useSavedReadings((s) => s.remove);
  const ref = useMemo(() => readingRef({ date, church, mass }), [date, church, mass]);
  const saved = useIsReadingSaved(ref);
  // What the calendar asks for when it opens them again: they are saved to open offline too.
  useKeptCopy("/today", { date, tz: deviceTimeZone(), church }, saved);
  useKeptCopy("/readings", { date, mass: ref?.mass, church }, saved && Boolean(ref?.mass));
  if (!user || !ref) return null;
  const named = title.trim() || formatDate(date, locale, { month: "long", day: "numeric" });
  // Kept as the website names it (another device may read in another language), said in this one.
  const said = celebrationWords(t, named).text;
  const onPress = () => {
    if (!saved) {
      save({ ...ref, title: named }, user.id);
      haptics.success();
      announce(t("savedReadings.added", { title: said }));
      if (useAccount.getState().agreementRequired) promptAgreement("favorite");
      return;
    }
    askFirst(t, {
      title: t("savedReadings.removeAsk"),
      yes: t("site:save.remove"),
      onYes: () => {
        remove(ref);
        announce(t("savedReadings.removed", { title: said }));
      },
    });
  };
  return (
    <BoxRow>
      <Box
        testID="save-readings"
        // Named by the word it shows (as the website's boxes), so Voice Control finds it.
        label={saved ? t("site:common.savedItem") : t("site:common.saveItem")}
        pressed={saved}
        hint={saved ? t("savedReadings.savedHint") : t("savedReadings.saveHint")}
        onPress={onPress}
      />
    </BoxRow>
  );
}
