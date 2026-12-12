import { useEffect, useRef, useState, type ReactNode } from "react";
import { Alert, View } from "react-native";

import { focusScreenReaderOn, type ViewRef } from "@/a11y";
import { Text } from "@/components";
import { haptics } from "@/feedback/haptics";
import { pluralCategory, useT } from "@/i18n";
import { AFTER_REMOVAL_MS } from "@/mycontent/removal";
import { todayHere } from "@/reminders/useToday";
import { useAccount } from "@/store/account";
import { usePrayerDays } from "@/store/prayerDays";
import { STREAK_SHOWN_FROM } from "@/streak/days";
import { useStreak } from "@/streak/useStreak";
import { syncPrayerDays } from "@/sync/account";
import { atMost } from "@/sync/prayerDays";
import { space } from "@/theme/tokens";
import { Group, GroupRow } from "./Group";

/**
 * The prayer streak in Profile (1.4, design D6). Both draw themselves or nothing, so the pages
 * that hold them stand as they are while there is no streak to show.
 */

/**
 * The line under the member's name ("Prayer streak 🔥 5 days"), while a streak of two days or
 * more is alive. It brings its own space above it: without a streak nothing is left under the
 * name. The screen reader has one stop for it, in words ("Prayer streak, 5 days in a row"); the
 * page still starts on the name. It is not a control, and it changes in silence.
 */
export function PrayerStreak(): ReactNode {
  const t = useT();
  const count = useStreak();
  if (count < STREAK_SHOWN_FROM) return null;
  const form = pluralCategory(t.locale, count);
  return (
    <Text
      variant="lede"
      accessibilityLabel={t(`streak.spoken.${form}`, { count })}
      style={{ textAlign: "center", marginTop: space.tight }}
      textBreakStrategy="balanced"
      lineBreakStrategyIOS="push-out"
      testID="prayer-streak"
    >
      {/* With large text it wraps before the flame, never inside "🔥 5 days". */}
      {`${t("streak.title")} 🔥\u00a0${t(`streak.days.${form}`, { count })}`}
    </Text>
  );
}

/** Erasing waits at most this long for the account's answer before it says what happened. */
const ANSWER_MS = 3000;

/**
 * Profile settings' "Erase prayer streak", while there are prayer days to erase. It stands in
 * the panels' column after Help & about, so it draws a panel of its own (Group) with its row.
 *
 * It asks first. Then the days are gone from this device at once, and from the account when it
 * answers (an erase made offline waits for the next sync: src/sync/prayerDays.ts). What happened
 * takes the row's place, where the screen reader is put on it.
 */
export function ErasePrayerStreakRow(): ReactNode {
  const t = useT();
  const member = useAccount((a) => a.user?.id ?? null);
  const daysNow = usePrayerDays((s) => s.owner === member && s.days.length > 0);
  // After Log out the page is drawn for a moment more, while the landing takes over: the row
  // stays as it was.
  const [hasDays, setHasDays] = useState(daysNow);
  if (member !== null && hasDays !== daysNow) setHasDays(daysNow);
  const waiting = usePrayerDays((s) => s.clear !== null);
  const [step, setStep] = useState<"none" | "erasing" | "erased">("none");
  const shown = useRef(true);
  useEffect(() => {
    shown.current = true;
    return () => {
      shown.current = false;
    };
  }, []);

  const erase = () => {
    if (!member) return;
    setStep("erasing");
    usePrayerDays.getState().erase(member, todayHere());
    void atMost(ANSWER_MS, syncPrayerDays()).then(() => {
      if (!shown.current) return;
      haptics.success();
      setStep("erased");
    });
  };
  const ask = () => {
    if (step === "erasing") return;
    haptics.warning();
    Alert.alert(
      t("streak.erase.title"),
      t("streak.erase.body"),
      [
        { text: t("site:common.cancel"), style: "cancel" },
        { text: t("streak.erase.confirm"), style: "destructive", onPress: erase },
      ],
      { cancelable: true },
    );
  };

  const row = hasDays || step === "erasing";
  if (!row && step !== "erased") return null;
  return (
    <Group title={t("streak.title")} testID="group-prayer-streak">
      {row ? (
        <GroupRow
          testID="erase-streak-row"
          title={t("streak.erase.row")}
          role="button"
          destructive
          busy={step === "erasing"}
          onPress={ask}
        />
      ) : (
        <Erased text={waiting ? t("streak.erase.doneHere") : t("streak.erase.done")} />
      )}
    </Group>
  );
}

/** What happened, in the row's place: the screen reader is put on it once, which says it. */
function Erased({ text }: { text: string }) {
  const ref = useRef<ViewRef>(null);
  useEffect(() => focusScreenReaderOn(ref, AFTER_REMOVAL_MS), []);
  return (
    <View
      ref={ref}
      accessible
      accessibilityLabel={text}
      style={{ paddingVertical: space.close - 2 }}
      testID="streak-erased"
    >
      <Text variant="factValue" tone="soft">
        {text}
      </Text>
    </View>
  );
}
