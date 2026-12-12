import { Platform, Switch } from "react-native";

import { announce } from "@/a11y";
import { askFirst, Button, formatTime } from "@/components";
import { haptics } from "@/feedback/haptics";
import { READINGS_SESSION, useCompletions, useDone } from "@/inbox/completions";
import { completeSession, undoSession } from "@/inbox/session";
import { counted, useLocale, useT } from "@/i18n";
import { contentLang } from "@/i18n/content";
import { askPermission } from "@/reminders/scheduler";
import { useScheduleText } from "@/reminders/text";
import { dayState } from "@/reminders/today";
import { useNav } from "@/routes/nav";
import { formatDate } from "@/screens/time";
import { useFavorites, type Favorite } from "@/store/favorites";
import { useReminders } from "@/store/reminders";
import { useTheme } from "@/theme";
import { CardFoot, DangerLink, EntryCard, type CardAction } from "./EntryCard";
import { favoriteGroup, lineRepeatsTitle } from "./kinds";
import { prayedKindOf, type PrayingItem } from "./praying";
import { useRemovableCard } from "./removal";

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
  title,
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
  const when = useScheduleText();
  const { colors } = useTheme();
  const done = useDone(item.id, today);
  const setNotifyOf = useReminders((s) => s.setNotify);
  const setReadings = useReminders((s) => s.setReadings);
  const stopPraying = useReminders((s) => s.stopPraying);
  const readings = item.id === READINGS_SESSION;
  const removal = useRemovableCard(item.id);

  const state = dayState(item, done, today);
  const status =
    state.kind === "done"
      ? { text: t("myContent.state.done"), done: true }
      : state.kind === "due"
        ? { text: t("myContent.state.due", { time: formatTime(state.hour, state.minute, locale) }) }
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
  const kindLine = kind ? t(favoriteGroup(kind).one) : null;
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
    if (on && !(await askPermission())) {
      announce(t("reminders.denied"));
      return;
    }
    if (readings) setReadings({ notify: on ? undefined : false });
    else setNotifyOf(item.id, on);
    announce(
      on ? t("myContent.said.reminderOn", { title }) : t("saved.said.reminderOff", { title }),
    );
  };
  const edit = item.edit ? () => nav.push(item.edit!) : undefined;
  const remove = () =>
    askFirst(t, {
      title: t("saved.removeTitle"),
      body: t("saved.removeBody", { title }),
      yes: t("site:profile.saved.remove"),
      onYes: () => {
        if (readings) setReadings({ enabled: false, days: [], unavailable: false });
        else stopPraying(item.id);
        if (favorite) useFavorites.getState().remove(favorite.type, favorite.slug);
        useCompletions.getState().forget(item.id);
        removal.removed(t("saved.said.removed", { title }));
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
    { name: "remove", label: t("saved.action.remove"), onPress: remove },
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
      }
      foot={
        <CardFoot
          end={
            <DangerLink
              label={t("site:profile.saved.remove")}
              spokenLabel={t("saved.removeNamed", { title })}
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
