import { useCallback, useEffect, useRef, useState } from "react";
import { View } from "react-native";

import type { ViewRef } from "@/a11y";
import { useWhileSignedIn } from "@/account/useMember";
import {
  Button,
  LoadProblem,
  NotHere,
  Screen,
  SectionHeader,
  Text,
  useLoading,
  useScreenHandle,
} from "@/components";
import { haptics } from "@/feedback/haptics";
import { useT } from "@/i18n";
import { refreshGoalJournals } from "@/journal/actions";
import type { JournalHere } from "@/journal/model";
import { goalJournal } from "@/journal/paths";
import { useToday } from "@/reminders/useToday";
import { useNav } from "@/routes/nav";
import { findGoal, newGoalOf, useGoals } from "@/store/goals";
import { journalsHere, useJournals } from "@/store/journals";
import { syncGoalTicks } from "@/sync/account";
import { space } from "@/theme/tokens";
import { waitsLine } from "@/waiting/words";
import { ActionFailure } from "./ActionFailure";
import { completeGoal, deleteGoal, loadGoal, setArchived } from "./actions";
import { confirmComplete, confirmDelete } from "./confirm";
import { GoalChecklist, ofChecklist } from "./GoalChecklist";
import { GoalWaits, useGoalWaits } from "./GoalWaits";
import { canChange, isOverdue, withTicks, type GoalHere, type GoalTick } from "./model";
import { GOALS_PATH, goalPath } from "./paths";
import { ReturnCard, useReturnCards } from "./ReturnCard";
import { useGoalActions } from "./useGoalActions";
import { dayWords, whenLine } from "./words";

/** What the page shows: the goal, with the steps ticked here, and the entries written for it. */
type Shown = { goal: GoalHere; entries: JournalHere[] };

function shownOf(goal: GoalHere | null, ticks: GoalTick[], entries: JournalHere[]): Shown | null {
  return (
    goal && { goal: withTicks(goal, ticks), entries: entries.filter((e) => e.goalId === goal.id) }
  );
}

function useShown(id: string): Shown | null {
  const goal = useWhileSignedIn(useGoals((s) => findGoal(s, id)));
  const ticks = useWhileSignedIn(useGoals((s) => s.ticks));
  const entries = useWhileSignedIn(useJournals(journalsHere));
  return shownOf(goal, ticks, entries);
}

/** The same at this moment: what is tried again may have been asked for long before. */
function shownNow(id: string): Shown | null {
  const goals = useGoals.getState();
  return shownOf(findGoal(goals, id), goals.ticks, journalsHere(useJournals.getState()));
}

/**
 * One goal (1.4, design D5): its title, when it is due, its words and its checklist, then what
 * can be done with it (Mark complete, Edit, Archive or Restore, Delete) and the journal entries
 * written for it, with New entry. A finished goal is a record: it can be read and deleted.
 * It is read from the phone's copy, so it opens offline, and asked for each time it is shown.
 * While what was written of it here is not in the account, the page says so over it (GoalWaits).
 */
export function GoalPage({ id }: { id: string }) {
  const t = useT();
  const nav = useNav();
  const today = useToday();
  const page = useScreenHandle();
  const now = useShown(id);
  // A goal that is being finished or deleted stays drawn as it was until the page has closed.
  const [leaving, setLeaving] = useState<Shown | null>(null);
  const here = leaving ?? now;
  const goal = here?.goal;

  const load = useCallback(async () => {
    void syncGoalTicks();
    // Only this phone has it: there is nothing of it in the account to ask for.
    if (newGoalOf(id)) return { ok: true } as const;
    const [asked, journals] = await Promise.all([loadGoal(id), refreshGoalJournals(id)]);
    return asked.ok ? journals : asked;
  }, [id]);
  const { problem, gone, load: again, shown } = useLoading(load, Boolean(goal));

  // What the server said of a step ticked here is told once.
  useEffect(() => () => useGoals.getState().setRefused(id, null), [id]);

  const actions = useGoalActions(id, page, shown);
  const words = useGoalWaits(id, goal, page, shown, actions.doing !== null);
  const archive = useRef<ViewRef>(null);
  const newEntry = useRef<ViewRef>(null);
  const cards = useReturnCards(newEntry);

  if (!here || !goal) {
    return (
      <Screen
        header="stack"
        title={t("site:profile.section.goals")}
        titlePending={!gone}
        align="start"
        testID="screen-goal"
        handle={page}
        list={{ data: NONE, renderItem: () => null, keyExtractor: (e) => e.id }}
      >
        <NotHere
          testID="goal-gone"
          gone={gone ? t("goals.gone") : null}
          problem={problem}
          load={again}
        />
      </Screen>
    );
  }

  const { entries } = here;
  const { doing, failed, newPress } = actions;
  const finished = goal.status === "completed";
  const archived = goal.status === "archived";
  // It has gone from the account: it can only be saved as a new one, changed, or deleted.
  const there = words.why !== "missing";
  const busy = doing !== null || words.doing !== null;

  /** Finishes or deletes the goal, which closes the page. */
  const leave = (of: string, ask: typeof completeGoal, said: () => string) =>
    void actions.go({
      of,
      run: async () => {
        setLeaving(shownNow(id));
        const result = await ask(id);
        // Not done, or another page has been opened over this one meanwhile: it stays.
        if (!result.ok || !shown.current) setLeaving(null);
        return result;
      },
      done: (inFront) => {
        haptics.success();
        if (inFront) {
          if (nav.canGoBack()) nav.back();
          else nav.replace(GOALS_PATH);
        }
        return said();
      },
    });
  const complete = () => {
    if (!newPress()) return;
    confirmComplete(t, goal.title, () =>
      leave("complete", completeGoal, () => {
        const { title } = findGoal(useGoals.getState(), id) ?? goal;
        return t("goals.finished", { title });
      }),
    );
  };
  const remove = () => {
    if (!newPress()) return;
    confirmDelete(t, goal, entries.length > 0, () =>
      leave("delete", deleteGoal, () => t("goals.deleted")),
    );
  };
  const putAway = () => {
    if (!newPress()) return;
    void actions.go({
      of: "archive",
      run: () => setArchived(id, !archived),
      done: () => {
        haptics.success();
        return t(archived ? "goals.restored" : "goals.archivedSaid");
      },
      control: archive,
    });
  };

  const when = whenLine(t, goal, today);
  const journal = goalJournal(id);
  const entryIds = entries.map((e) => e.id);
  return (
    <Screen
      header="stack"
      title={goal.title}
      align="start"
      testID="screen-goal"
      handle={page}
      list={{
        data: entries,
        keyExtractor: (e) => e.id,
        gap: space.close,
        renderItem: (e) => (
          <View style={{ paddingHorizontal: space.gutter }}>
            <ReturnCard
              testID={`journal-${e.id}`}
              id={e.id}
              ids={entryIds}
              cards={cards}
              title={e.title}
              subtitle={dayWords(t, e.date)}
              waits={waitsLine(t, e.waits)}
              hint={t("journals.open.hint")}
              onPress={() => nav.navigate(`${journal.base}/${e.id}`)}
            />
          </View>
        ),
      }}
    >
      <View style={{ paddingHorizontal: space.gutter, gap: space.close }}>
        {archived ? (
          <Text variant="meta" tone="soft" testID="goal-archived">
            {t("goals.archivedStatus")}
          </Text>
        ) : null}
        {when ? (
          <Text variant="meta" tone={isOverdue(goal, today) ? "error" : "soft"} testID="goal-when">
            {when}
          </Text>
        ) : null}
        {problem ? <LoadProblem problem={problem} saved load={again} /> : null}
        <GoalWaits goal={goal} words={words} disabled={doing !== null} />
        {goal.description ? (
          <Text variant="body" testID="goal-description">
            {goal.description}
          </Text>
        ) : null}
      </View>
      <GoalChecklist goal={goal} closing={leaving !== null} actions={actions} words={words} />
      <View
        style={{ paddingHorizontal: space.gutter, paddingTop: space.related, gap: space.close }}
      >
        {failed && !ofChecklist(failed.action.of) ? <ActionFailure {...actions} /> : null}
        {goal.status === "active" && there ? (
          <Button
            testID="goal-complete"
            block
            label={t("site:profile.goals.complete")}
            busy={doing === "complete"}
            disabled={busy}
            onPress={complete}
          />
        ) : null}
        {canChange(goal) && !archived ? (
          <Button
            testID="goal-edit"
            block
            variant="secondary"
            label={t("site:profile.goals.edit")}
            disabled={busy}
            onPress={() => nav.navigate(`${goalPath(id)}/edit`)}
          />
        ) : null}
        {finished || !there ? null : (
          <Button
            ref={archive}
            testID="goal-archive"
            block
            variant="secondary"
            label={t(archived ? "goals.restore" : "site:profile.goals.archive")}
            busy={doing === "archive"}
            disabled={busy}
            onPress={putAway}
          />
        )}
        <Button
          testID="goal-delete"
          block
          variant="danger"
          label={t("site:profile.goals.delete")}
          busy={doing === "delete"}
          disabled={busy}
          onPress={remove}
        />
      </View>
      {finished && !entries.length ? null : (
        <View style={{ paddingBottom: entries.length ? space.close : 0 }}>
          <SectionHeader title={t("site:profile.section.journals")} />
          <View
            style={{ paddingHorizontal: space.gutter, paddingTop: space.close, gap: space.close }}
          >
            {finished ? null : (
              <Button
                ref={newEntry}
                testID="goal-journal-new"
                block
                variant="secondary"
                icon="plus"
                label={t("site:profile.journal.newEntry")}
                hint={t("journals.new.hint")}
                onPress={() => nav.navigate(`${journal.base}/new`)}
              />
            )}
            {entries.length ? null : (
              <Text variant="meta" tone="faint" testID="goal-journal-empty">
                {t("site:profile.journal.empty")}
              </Text>
            )}
          </View>
        </View>
      )}
    </Screen>
  );
}

const NONE: readonly JournalHere[] = [];
