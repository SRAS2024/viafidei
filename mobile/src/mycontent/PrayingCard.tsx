import { Platform, Pressable, Switch } from "react-native";

import { announce } from "@/a11y";
import { askFirst, Button, formatTime } from "@/components";
import { haptics } from "@/feedback/haptics";
import { READINGS_SESSION, useDone } from "@/inbox/completions";
import { completeSession, stopPrayingSession, undoSession } from "@/inbox/session";
import { counted, useLocale, useT } from "@/i18n";
import { contentLang } from "@/i18n/content";
import { askToRemind } from "@/reminders/ask";
import { prayedItemType, type Reminder } from "@/reminders/model";
import { useScheduleText } from "@/reminders/text";
import { dayState, madeAfterItsTime } from "@/reminders/today";
import { useNav } from "@/routes/nav";
import { formatDate } from "@/screens/time";
import { useFavorites, type Favorite } from "@/store/favorites";
import { useReminders } from "@/store/reminders";
import { useTheme } from "@/theme";
import { space } from "@/theme/tokens";
import { CardFoot, DangerLink, EntryCard, type CardAction } from "./EntryCard";
import { kindWords, lineRepeatsTitle } from "./kinds";
import { prayedKindOf, type PrayingItem } from "./praying";
import { useRemovableCard } from "./removal";
import { favoriteKeyOf } from "./saved";
import { useShownTitle } from "./titles";

/**
 * Pure and tested (1.5 round 5, lane bell): whether another reminder than `id` still prays the
 * item saved as `key` (a favorite's `type:slug`). Then removing `id` leaves the item saved: its
 * card goes, the prayer stays in Saved with that other reminder (F-unsave-with-reminder).
 */
export function anotherPrays(reminders: readonly Reminder[], id: string, key: string): boolean {
  return reminders.some((r) => r.id !== id && favoriteKeyOf(r) === key);
}

/**
 * Pure and tested (1.5 round 5, lane bell): the Remove question's words. "Your downloads stay."
 * only where the card prays an item with a page that can be downloaded (a prayer, the Rosary,
 * the Chaplet): never for a moment of prayer, an Hour or the day's readings. A prayer kept in
 * Saved by another of its reminders is told so (only this reminder goes).
 */
export function removeBodyKey(
  item: Pick<PrayingItem, "reminder">,
  keptByAnother: boolean,
): "saved.removeBody" | "saved.removeBodyPlain" | "saved.removeBodyKept" {
  if (keptByAnother) return "saved.removeBodyKept";
  return favoriteKeyOf(item.reminder) ? "saved.removeBody" : "saved.removeBodyPlain";
}

/**
 * One prayer of Saved › Prayers & Devotions (My Content's Praying in 1.2), as a website card: its
 * name (opens it to pray, as a session: Back and Complete at the top), when it comes round,
 * today's state (prayed, due at its time, or the next day it comes round), its reminder's switch
 * at the top right, and at the foot Complete, Edit and Remove. For the screen reader the card is
 * one stop with those as its actions (EntryCard). When the prayer is also saved (`favorite`, 1.3:
 * one card per item), Remove takes both out of Saved.
 */
export function PrayingCard({
  item,
  title: givenTitle,
  today,
  favorite = null,
}: {
  item: PrayingItem;
  title: string;
  today: string;
  favorite?: Favorite | null;
}) {
  const t = useT();
  const locale = useLocale();
  const nav = useNav();
  // 1.5 round 5 (lane bell): a prayer is named as its page is named in the language the app is
  // read in now (./titles.ts), not in the words its reminder was saved with.
  const prayer = item.reminder?.kind === "prayer" ? item.reminder.prayer : undefined;
  const named = useShownTitle(
    prayer ? { type: prayedItemType(prayer.type), slug: prayer.slug, title: givenTitle } : null,
  );
  const title = named?.title ?? givenTitle;
  const when = useScheduleText();
  const { colors, minTarget } = useTheme();
  const done = useDone(item.id, today);
  const setNotifyOf = useReminders((s) => s.setNotify);
  const setReadings = useReminders((s) => s.setReadings);
  const readings = item.id === READINGS_SESSION;
  const removal = useRemovableCard(item.id);
  // Round 8, lane quiet (iOS nit-4, Android A6): another reminder of the same prayer keeps it in
  // Saved, so Remove takes only this reminder, and says so.
  const keptByAnotherNow = useReminders((s) => {
    const key = favoriteKeyOf(item.reminder);
    return key !== null && anotherPrays(s.items, item.id, key);
  });

  // 1.5 round 7 (iOS final F6): added today after its time, it first comes tomorrow.
  const state = dayState(item, done, today, madeAfterItsTime(item, today));
  const status =
    state.kind === "done"
      ? { text: t("myContent.state.done"), done: true }
      : state.kind === "due"
        ? { text: t("myContent.state.due", { time: formatTime(state.hour, state.minute, locale) }) }
        : state.kind === "tomorrow"
          ? {
              text: t("myContent.state.tomorrow", {
                time: formatTime(state.hour, state.minute, locale),
              }),
            }
          : state.kind === "later"
            ? {
                text: t("myContent.state.later", {
                  date: formatDate(state.date, locale, {
                    weekday: "long",
                    month: "long",
                    day: "numeric",
                  }),
                }),
              }
            : state.kind === "ended"
              ? {
                  text: t("myContent.state.ended", {
                    date: formatDate(state.date, locale, { month: "long", day: "numeric" }),
                  }),
                }
              : undefined;
  // A novena's nine days and their last, while they last (F47).
  const untilLine =
    item.until !== undefined && state.kind !== "ended"
      ? t("myContent.until", {
          date: formatDate(item.until, locale, { month: "long", day: "numeric" }),
        })
      : null;
  // A novena or a devotion says what it is first (as the website's cards), unless its name does.
  const kind = prayedKindOf(item.reminder);
  const kindLine = kind ? kindWords(t, { type: kind }) : null;
  const readingsLine =
    item.readingsNote?.kind === "unavailable"
      ? t("reminders.readings.unavailable")
      : item.readingsNote?.kind === "saved"
        ? counted(t, "reminders.readings.saved", item.readingsNote.days)
        : null;
  const lines = [
    kindLine && !lineRepeatsTitle(title, kindLine) ? kindLine : null,
    when(item),
    untilLine,
    item.notify ? null : t("myContent.reminderOff"),
    readingsLine,
  ];

  const complete = () => {
    if (completeSession(item.id)) {
      haptics.success();
      announce(t("myContent.said.done", { title }));
    }
  };
  const undo = () => {
    undoSession(item.id);
    haptics.selection();
    announce(t("myContent.said.undone", { title }));
  };
  const setNotify = async (on: boolean) => {
    if (on && !(await askToRemind(t))) return;
    if (readings) setReadings({ notify: on ? undefined : false });
    else setNotifyOf(item.id, on);
    announce(
      on ? t("myContent.said.reminderOn", { title }) : t("saved.said.reminderOff", { title }),
    );
  };
  const edit = item.edit ? () => nav.push(item.edit!) : undefined;
  // 1.5 round 5: another reminder of the same prayer keeps it saved (asked as the card is).
  const keptByAnother = () => {
    const key = favoriteKeyOf(item.reminder);
    return key !== null && anotherPrays(useReminders.getState().items, item.id, key);
  };
  const remove = () =>
    askFirst(t, {
      title: t(keptByAnother() ? "saved.removeReminderTitle" : "saved.removeTitle"),
      body: t(removeBodyKey(item, keptByAnother()), { title }),
      yes: t("site:profile.saved.remove"),
      onYes: () => {
        const kept = keptByAnother();
        // Its notices go with it, prayed or not, and nothing it prayed comes back (1.5 round 4).
        stopPrayingSession(item.id);
        // The prayer leaves Saved only with its last reminder (1.5 round 5).
        if (favorite && !kept) {
          useFavorites.getState().remove(favorite.type, favorite.slug);
        }
        // Round 7 (iOS final F6): another reminder of it stays, and so does the prayer.
        removal.removed(t(kept ? "saved.said.reminderRemoved" : "saved.said.removed", { title }));
      },
    });

  const actions: CardAction[] = [
    done
      ? { name: "uncomplete", label: t("myContent.action.uncomplete"), onPress: undo }
      : { name: "complete", label: t("myContent.action.complete"), onPress: complete },
    item.notify
      ? {
          name: "reminderOff",
          label: t("myContent.action.reminderOff"),
          onPress: () => void setNotify(false),
        }
      : {
          name: "reminderOn",
          label: t("myContent.action.reminderOn"),
          onPress: () => void setNotify(true),
        },
    ...(edit ? [{ name: "edit", label: t("myContent.action.edit"), onPress: edit }] : []),
    {
      name: "remove",
      label: t(keptByAnotherNow ? "saved.action.removeReminder" : "saved.action.remove"),
      onPress: remove,
    },
  ];

  return (
    <EntryCard
      testID={`praying-${item.id}`}
      focusRef={removal.ref}
      title={title}
      titleLang={item.reminder?.kind === "prayer" ? contentLang(locale, {}) : undefined}
      lines={lines}
      status={status}
      onOpen={item.href ? () => nav.push(item.href!) : undefined}
      openHint={item.href ? t("myContent.prayHint") : undefined}
      actions={actions}
      trailing={
        // 1.5 round 5 (tablet F9): the switch is drawn as before, and a touch anywhere in a whole
        // target around it (48 dp on Android, 44 pt on iPhone) turns it. The screen reader never
        // meets this: the card's own actions turn the reminder on and off (EntryCard).
        <Pressable
          testID={`praying-${item.id}-reminder-target`}
          accessible={false}
          importantForAccessibility="no"
          onPress={() => {
            haptics.selection();
            void setNotify(!item.notify);
          }}
          style={{
            minWidth: minTarget,
            minHeight: minTarget,
            alignItems: "center",
            justifyContent: "center",
            // The switch keeps its place beside the card's name.
            marginTop: -space.tight,
          }}
        >
          <Switch
            testID={`praying-${item.id}-reminder`}
            accessibilityLabel={t("myContent.reminderFor", { title })}
            value={item.notify}
            onValueChange={(on) => {
              haptics.selection();
              void setNotify(on);
            }}
            trackColor={{ true: colors.accent, false: colors.switchTrackOff }}
            ios_backgroundColor={colors.switchTrackOff}
            thumbColor={Platform.OS === "android" ? colors.onAccent : undefined}
          />
        </Pressable>
      }
      foot={
        <CardFoot
          end={
            <DangerLink
              label={t("site:profile.saved.remove")}
              spokenLabel={t(keptByAnotherNow ? "saved.removeReminderNamed" : "saved.removeNamed", {
                title,
              })}
              testID={`praying-${item.id}-remove`}
              onPress={remove}
            />
          }
        >
          <Button
            variant="secondary"
            icon={done ? "check" : undefined}
            label={done ? t("myContent.prayed") : t("myContent.complete")}
            spokenLabel={
              done
                ? t("myContent.uncompleteNamed", { title })
                : t("myContent.completeNamed", { title })
            }
            testID={`praying-${item.id}-complete`}
            onPress={done ? undo : complete}
          />
          {edit ? (
            <Button
              variant="secondary"
              label={t("site:common.edit")}
              spokenLabel={t("myContent.editNamed", { title })}
              testID={`praying-${item.id}-edit`}
              onPress={edit}
            />
          ) : null}
        </CardFoot>
      }
    />
  );
}
