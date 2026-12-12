import { useCallback, useEffect, useRef, useState } from "react";
import { View } from "react-native";

import {
  announce,
  announceAfterClosing,
  focusScreenReaderOn,
  useAnnounced,
  type ViewRef,
} from "@/a11y";
import { useWhileSignedIn } from "@/account/useMember";
import {
  Accordion,
  Button,
  EmptyState,
  LoadProblem,
  problemOf,
  Screen,
  SegmentedControl,
  Text,
  type Problem,
} from "@/components";
import { counted, useT, type Translate } from "@/i18n";
import { useToday } from "@/reminders/useToday";
import { useNav } from "@/routes/nav";
import { useBackOnline, useWhenShown } from "@/routes/whenShown";
import { goalsHere, useGoals } from "@/store/goals";
import { syncGoalTicks } from "@/sync/account";
import { space } from "@/theme/tokens";
import { waitsLine } from "@/waiting/words";
import { refreshGoals } from "./actions";
import { waitsOf, withTicks, type GoalHere, type GoalList } from "./model";
import { goalPath, NEW_GOAL_PATH } from "./paths";
import { ReturnCard, useReturnCards } from "./ReturnCard";
import { stepsLine, whenLine } from "./words";

/** The goals under one half of the toggle; the archived ones are folded under In progress. */
function goalsOf(list: GoalList): GoalHere[] {
  const { current, completed } = goalsHere(useGoals.getState());
  return list === "current" ? current.filter((g) => g.status === "active") : completed;
}

/** What a switch of the toggle (or Try again) brought: how many goals there are. */
function summary(t: Translate, list: GoalList): string {
  const count = goalsOf(list).length;
  if (list === "current") {
    return count ? counted(t, "goals.countCurrent", count) : t("goals.emptyCurrent");
  }
  return count ? counted(t, "goals.countCompleted", count) : t("goals.emptyCompleted");
}

/**
 * Profile › Goals (1.4, design D5). Under the heading, a toggle over the whole width: In
 * progress at the left, Completed at the right, the chosen half filled. In progress has New goal
 * and the goals, and at its end the archived ones, folded; Completed has the finished goals,
 * the latest first. Each goal is one card that opens its page. Both lists are asked for each
 * time the page is shown, and are kept on the phone, so they read offline. What was saved here
 * and is not in the account yet stands in its list, and says so; with a server that has no goals
 * yet, only that is shown. While an account signs out, the page stays as it is until the landing
 * is there (useWhileSignedIn).
 */
export function GoalsPage({ initial }: { initial: GoalList }) {
  const t = useT();
  const nav = useNav();
  const today = useToday();
  const [list, setList] = useState(initial);
  const chosen = useRef(initial);
  const here = useWhileSignedIn(useGoals(goalsHere));
  const fetched = useWhileSignedIn(useGoals((s) => s.fetched));
  const unavailable = useWhileSignedIn(useGoals((s) => s.unavailable));
  useAnnounced(unavailable ? t("goals.unavailable") : null);
  const ticks = useWhileSignedIn(useGoals((s) => s.ticks));
  const [problems, setProblems] = useState<Record<GoalList, Problem | null>>({
    current: null,
    completed: null,
  });

  /** The half that was just chosen, until what is in it has been said. */
  const toSay = useRef<GoalList | null>(null);

  const load = useCallback(async () => {
    void syncGoalTicks();
    const ask = async (which: GoalList) => {
      const problem = problemOf(await refreshGoals(which));
      setProblems((p) => ({ ...p, [which]: problem }));
      return problem;
    };
    const [inProgress, done] = await Promise.all([ask("current"), ask("completed")]);
    return { current: inProgress, completed: done };
  }, []);
  useWhenShown(load);
  useBackOnline(load, problems.current === "offline" || problems.completed === "offline");

  const { current, completed } = here;
  const active = current.filter((g) => g.status === "active");
  const archived = current.filter((g) => g.status === "archived");
  // A server without goals has no lists: only what was written here stands on the page.
  const shown = unavailable
    ? [...current, ...completed].filter(waitsOf)
    : list === "current"
      ? active
      : completed;
  const shownIds = shown.map((g) => g.id);
  const archivedIds = archived.map((g) => g.id);
  const known = fetched[list] || (list === "current" ? current : completed).length > 0;
  const problem = problems[list];

  // A switch is answered in words, once they are known; the screen reader stays on the toggle.
  // When they cannot be had, the notice that says why is the answer.
  useEffect(() => {
    if (toSay.current !== list || !(known || problem)) return;
    toSay.current = null;
    if (known) announce(summary(t, list));
  }, [t, list, known, problem]);

  const toggle = useRef<ViewRef>(null);
  const cards = useReturnCards(toggle);
  const card = (goal: GoalHere, ids: readonly string[]) => (
    <ReturnCard
      testID={`goal-${goal.id}`}
      id={goal.id}
      ids={ids}
      cards={cards}
      title={goal.title}
      subtitle={whenLine(t, goal, today) ?? undefined}
      meta={goal.status === "completed" ? undefined : [stepsLine(t, withTicks(goal, ticks))]}
      waits={waitsLine(t, waitsOf(goal))}
      hint={t("goals.open.hint")}
      onPress={() => nav.navigate(goalPath(goal.id))}
    />
  );

  return (
    <Screen
      header="stack"
      title={t("site:profile.section.goals")}
      testID="screen-goals"
      list={{
        data: shown,
        keyExtractor: (g) => g.id,
        gap: space.close,
        renderItem: (g) => (
          <View style={{ paddingHorizontal: space.gutter }}>{card(g, shownIds)}</View>
        ),
        footer:
          list === "current" && archived.length && !unavailable ? (
            <View style={{ paddingHorizontal: space.gutter, paddingTop: space.related }}>
              <Accordion
                testID="goals-archived"
                role="header"
                title={t("goals.archived", { count: archived.length })}
              >
                <View style={{ gap: space.close }}>
                  {archived.map((g) => (
                    <View key={g.id}>{card(g, archivedIds)}</View>
                  ))}
                </View>
              </Accordion>
            </View>
          ) : null,
      }}
    >
      {unavailable ? (
        <EmptyState testID="goals-unavailable" text={t("goals.unavailable")} />
      ) : (
        <View
          style={{
            paddingHorizontal: space.gutter,
            paddingTop: space.tight,
            paddingBottom: space.gutter,
            gap: space.gutter,
          }}
        >
          <SegmentedControl
            testID="goals-list"
            label={t("goals.toggle")}
            options={[
              { key: "current", label: t("goals.inProgress") },
              { key: "completed", label: t("goals.completed") },
            ]}
            value={list}
            selectedRef={toggle}
            onChange={(key) => {
              if (key === list) return;
              chosen.current = toSay.current = key;
              setList(key);
            }}
          />
          {problem ? (
            <LoadProblem
              // Its own notice for a half of which nothing is known: said again at a switch.
              key={known ? "known" : list}
              problem={problem}
              saved={known}
              load={async () => (await load())[list]}
              onLoaded={() => {
                // The other half was chosen meanwhile: that is answered for itself.
                if (chosen.current !== list) return;
                focusScreenReaderOn(toggle, 250);
                announceAfterClosing(summary(t, list));
              }}
            />
          ) : null}
          {list === "current" ? (
            <Button
              testID="goal-new"
              block
              icon="plus"
              label={t("site:profile.goals.new")}
              hint={t("goals.new.hint")}
              onPress={() => nav.navigate(NEW_GOAL_PATH)}
            />
          ) : null}
          {shown.length ? null : known ? (
            <EmptyState testID="goals-empty" text={summary(t, list)} />
          ) : problem ? null : (
            <Text variant="meta" tone="faint" accessibilityLiveRegion="polite">
              {t("site:common.loading")}
            </Text>
          )}
        </View>
      )}
    </Screen>
  );
}
