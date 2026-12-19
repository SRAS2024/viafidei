import type { RefObject } from "react";

import { askFirst, type ScreenHandle } from "@/components";
import { useT } from "@/i18n";
import { sendAgain as sendJournalAgain } from "@/journal/actions";
import {
  saveFailure as journalSaveFailure,
  savedWords as journalSavedWords,
} from "@/journal/words";
import { todayHere } from "@/reminders/useToday";
import { useNav } from "@/routes/nav";
import { findGoal, useGoals } from "@/store/goals";
import { inOrder } from "@/waiting/model";
import type { Saved } from "@/waiting/send";
import { useWaits, type PageWaits } from "@/waiting/useWaits";
import { WaitsNotice, type Way } from "@/waiting/WaitsNotice";
import { waitsText } from "@/waiting/words";
import { discardMine, keepAsJournal, keepMine, sendGoalAgain } from "./actions";
import { GOAL_WORDS, waitsOf, type GoalHere } from "./model";
import { goalPath } from "./paths";
import { asJournal, saveFailure, savedWords, stepFailure } from "./words";

/**
 * How one goal stands with all that was written of it here, its words and its steps, for its
 * page (useWaits). `busy`: something else is asked for on the page.
 */
export function useGoalWaits(
  id: string,
  goal: GoalHere | undefined,
  page: ScreenHandle,
  shown: RefObject<boolean>,
  busy: boolean,
): PageWaits {
  const t = useT();
  const ofWords = goal?.waits !== undefined;
  return useWaits({
    id,
    waits: goal && waitsOf(goal),
    stillWaits: () => {
      const now = findGoal(useGoals.getState(), id);
      return now !== null && waitsOf(now) !== undefined;
    },
    store: useGoals,
    calm: (waits) => t(waitsText(waits)),
    reason: (why) => t((ofWords ? saveFailure : stepFailure)(why)),
    went: t("goals.saved"),
    page,
    shown,
    busy,
  });
}

/** What was written for a goal that was finished meanwhile, as an entry of its journal. */
function leftOver(t: ReturnType<typeof useT>, goal: GoalHere) {
  const { waiting, waitingSteps } = useGoals.getState();
  const own = waiting.find((w) => w.id === goal.id);
  const steps = inOrder(waitingSteps.filter((w) => w.goalId === goal.id)).map((w) => w.label);
  return asJournal(t, goal, own?.fields ?? GOAL_WORDS.of(goal), steps, todayHere());
}

/**
 * On a goal's page while something of it is not in the account: that it goes there by itself, or
 * why it did not, with the way on. One that was changed elsewhere too shows the newer words, and
 * the member says which stand, theirs or the newer ones; one that this phone cannot tell from a
 * change made there ("unsure", polish lane data round 3) shows the account's words, and the member
 * says which stand, theirs or the account's; one that was finished elsewhere can keep what was
 * written as a journal.
 */
export function GoalWaits({
  goal,
  words: { waits, why, text, live, sayKey, doing, pressed, letGo },
  disabled,
}: {
  goal: GoalHere;
  words: PageWaits;
  /** Something else is under way on the page. */
  disabled: boolean;
}) {
  const t = useT();
  const nav = useNav();
  if (!waits) return null;
  const { id } = goal;
  const press = (of: string, run: () => Promise<Saved<GoalHere>>) =>
    pressed(of, { run, saved: (saved) => savedWords(t, saved), again: sendGoalAgain });

  const open = (label: string): Way => ({
    of: "open-mine",
    label,
    onPress: () => nav.navigate(`${goalPath(id)}/edit`),
  });
  const letGoOf = (label: string): Way => ({
    of: "discard-mine",
    label,
    danger: true,
    onPress: () =>
      askFirst(t, {
        title: t("waits.discardTitle"),
        body: t("waits.discardBody"),
        yes: t("waits.discard"),
        onYes: () => letGo(() => discardMine(id), t("waits.discarded")),
      }),
  });
  const keepOwn: Way = {
    of: "keep-mine",
    label: t("waits.keepMine"),
    onPress: press("keep-mine", () => keepMine(id)),
  };
  const left = why === "completed" ? leftOver(t, goal) : null;
  const ways: Partial<Record<NonNullable<typeof why>, Way[]>> = {
    invalid: goal.waits && [open(t("site:common.edit"))],
    missing: [
      {
        of: "as-new",
        label: t("waits.asNewGoal"),
        onPress: press("as-new", () => sendGoalAgain(id)),
      },
    ],
    changed: [open(t("waits.openMine")), keepOwn, letGoOf(t("waits.keepNewer"))],
    // Not known to be newer: the account's words are not called so.
    unsure: [open(t("waits.openMine")), keepOwn, letGoOf(t("waits.keepAccount"))],
    completed: left
      ? [
          {
            of: "as-journal",
            label: t("waits.asJournal"),
            onPress: pressed("as-journal", {
              run: () => keepAsJournal(id, left),
              saved: (entry) => journalSavedWords(t, entry, id),
              reason: (failure) => t(journalSaveFailure(failure)),
              again: sendJournalAgain,
            }),
          },
          letGoOf(t("waits.discard")),
        ]
      : undefined,
  };
  return (
    <WaitsNotice
      testID="goal-words"
      why={why}
      text={text}
      live={live}
      sayKey={sayKey}
      written={left && [left.title, left.body].filter(Boolean).join("\n\n")}
      ways={why ? ways[why] : undefined}
      doing={doing}
      disabled={disabled}
      again={press("retry", () => sendGoalAgain(id))}
    />
  );
}
