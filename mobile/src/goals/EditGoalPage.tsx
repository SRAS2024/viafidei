import { useCallback, useState } from "react";

import { useWhileSignedIn } from "@/account/useMember";
import { EmptyState, NotHere, Screen, useLoading } from "@/components";
import { useT } from "@/i18n";
import { findGoal, useGoals } from "@/store/goals";
import { loadGoal } from "./actions";
import { GoalForm } from "./GoalForm";
import { canChange, type GoalHere } from "./model";

/**
 * Change a goal: the form of a new one, with its words. It opens on the phone's copy, so it
 * works offline, and keeps the copy it opened with: what is typed stays on the page even when
 * the goal is finished or deleted elsewhere meanwhile. A finished goal can no longer be changed
 * once the account has it.
 */
export function EditGoalPage({ id }: { id: string }) {
  const t = useT();
  const here = useWhileSignedIn(useGoals((s) => findGoal(s, id)));
  const [goal, setGoal] = useState<GoalHere | null>(null);
  if (!goal && here && canChange(here)) setGoal(here);
  const load = useCallback(
    async () => (findGoal(useGoals.getState(), id) ? ({ ok: true } as const) : loadGoal(id)),
    [id],
  );
  const { problem, gone, load: again } = useLoading(load, here !== null);

  if (goal) return <GoalForm goal={goal} />;
  return (
    <Screen
      header="stack"
      title={t("goals.editTitle")}
      titlePending={!here && !gone}
      testID="screen-goal-edit"
    >
      {here ? (
        <EmptyState testID="goal-finished" text={t("goals.failed.completed")} />
      ) : (
        <NotHere
          testID="goal-gone"
          gone={gone ? t("goals.gone") : null}
          problem={problem}
          load={again}
        />
      )}
    </Screen>
  );
}
