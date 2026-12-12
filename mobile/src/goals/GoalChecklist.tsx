import { useRef, useState, type ComponentRef } from "react";
import { TextInput, View } from "react-native";

import { focusScreenReaderOn, useAnnounced, type ViewRef } from "@/a11y";
import { promptAgreement } from "@/account/agreementPrompt";
import { focusField } from "@/account/forms";
import { useWhileSignedIn } from "@/account/useMember";
import {
  Button,
  Checkbox,
  IconButton,
  Notice,
  SectionHeader,
  TextField,
  useScreenFocus,
} from "@/components";
import { useT } from "@/i18n";
import { neighbour } from "@/mycontent/removal";
import { useAccount } from "@/store/account";
import { useGoals } from "@/store/goals";
import { space } from "@/theme/tokens";
import { ActionFailure } from "./ActionFailure";
import { addStep, removeStep, tickStep, writeStep } from "./actions";
import { GOAL_STEP_MAX, storableGoalText, type Goal, type GoalStep } from "./model";
import type { GoalActions } from "./useGoalActions";
import { actionFailure, stepsLine } from "./words";

const ADD = "step-add";
const REMOVE = "step-remove-";

/** Whether an action is one of the checklist's, so that what went wrong is said by the steps. */
export const ofChecklist = (of: string): boolean => of === ADD || of.startsWith(REMOVE);

/**
 * A goal's steps: each a checkbox with Remove beside it, under a heading that says how many are
 * done, and New step for a goal in progress. A step is ticked at once, also offline: what was
 * ticked is kept and sent when it can be, and the page says when it has to wait. An archived
 * goal takes no new steps; a finished one can only be read (`closing`: it is about to be).
 * What it asks of the stores it goes on showing while an account signs out, as the page does.
 */
export function GoalChecklist({
  goal,
  closing,
  actions,
}: {
  goal: Goal;
  closing: boolean;
  actions: GoalActions;
}) {
  const t = useT();
  const screen = useScreenFocus();
  const steps = goal.checklist;
  const finished = goal.status === "completed";
  const open = goal.status === "active";
  const typed = useWhileSignedIn(useGoals((s) => s.steps[goal.id]?.label ?? ""));
  const waiting = useGoals((s) => s.ticks.some((k) => k.goalId === goal.id));
  const held = useGoals((s) => s.ticksHeld);
  const onHold = useAccount((s) => s.agreementRequired);
  const waits = useWhileSignedIn(waiting && (held || onHold));
  const refused = useWhileSignedIn(useGoals((s) => s.refused[goal.id]));
  const waitsText = t("goals.ticksWaiting");
  const refusedText = refused
    ? t(refused === "missing" ? "goals.step.gone" : actionFailure(refused))
    : null;
  useAnnounced(waits ? waitsText : null);
  useAnnounced(refusedText);
  const [error, setError] = useState<string | null>(null);
  const [boxes] = useState(() => new Map<string, ViewRef>());
  const field = useRef<ComponentRef<typeof TextInput>>(null);

  const check = (label: string) => {
    const text = storableGoalText(label);
    const problem = !text
      ? t("goals.step.required")
      : text.length > GOAL_STEP_MAX
        ? t("error.tooLong", { count: text.length, max: GOAL_STEP_MAX })
        : null;
    setError(problem);
    return problem;
  };

  /** Whether what is typed can be added; if not, its field is focused, and says why. */
  const ready = () => {
    if (!check(typed)) return true;
    focusField(field);
    return false;
  };

  const add = () => {
    if (!actions.newPress() || !ready()) return;
    let label = "";
    void actions.go({
      of: ADD,
      // What is typed when it is sent: it may have been changed before it is tried again.
      run: () => {
        label = storableGoalText(useGoals.getState().steps[goal.id]?.label ?? "");
        return addStep(goal.id);
      },
      done: () => t("goals.step.added", { label }),
      control: field,
    });
  };
  const again = () => {
    if (actions.failed?.action.of !== ADD || ready()) actions.again();
  };

  const remove = (step: GoalStep) => {
    if (!actions.newPress()) return;
    void actions.go({
      of: `${REMOVE}${step.id}`,
      run: () => removeStep(goal.id, step.id),
      // The button has gone with its step: on to the next one, else the one before it.
      done: (shown) => {
        const ids = steps.map((s) => s.id);
        const next = boxes.get(neighbour(ids, step.id) ?? "") ?? field.current;
        if (shown && next) focusScreenReaderOn({ current: next }, 250);
        else if (shown) screen?.focusHeading(250);
        return t("goals.step.removed", { label: step.label });
      },
    });
  };

  const tick = (step: GoalStep, isCompleted: boolean) => {
    tickStep(goal.id, step.id, isCompleted);
    // Held until the Agreement is accepted: it is shown, as for a favorite.
    if (onHold) promptAgreement("favorite");
  };

  if (!steps.length && !open) return null;
  return (
    <View testID="goal-checklist">
      <SectionHeader title={t("site:profile.goals.checklist")} note={stepsLine(t, goal)} />
      <View style={{ paddingHorizontal: space.gutter, paddingTop: space.tight, gap: space.close }}>
        {steps.map((step) => (
          <View
            key={step.id}
            style={{ flexDirection: "row", alignItems: "flex-start", gap: space.tight }}
          >
            <View style={{ flex: 1 }}>
              <Checkbox
                ref={(node) => {
                  if (node) boxes.set(step.id, node);
                  else boxes.delete(step.id);
                }}
                testID={`step-${step.id}`}
                label={step.label}
                checked={step.isCompleted}
                disabled={finished || closing}
                onChange={(checked) => tick(step, checked)}
              />
            </View>
            {finished ? null : (
              <IconButton
                testID={`${REMOVE}${step.id}`}
                icon="trash"
                label={`${t("site:common.remove")}: ${step.label}`}
                disabled={actions.doing !== null}
                onPress={() => remove(step)}
              />
            )}
          </View>
        ))}
        {waits ? <Notice testID="ticks-waiting" tone="offline" text={waitsText} /> : null}
        {refusedText ? <Notice testID="tick-refused" tone="error" text={refusedText} /> : null}
        {actions.failed && ofChecklist(actions.failed.action.of) ? (
          <ActionFailure {...actions} again={again} />
        ) : null}
        {open ? (
          <>
            <TextField
              ref={field}
              testID="step-new"
              label={t("goals.newStep")}
              value={typed}
              onChangeText={(label) => {
                writeStep(goal.id, label);
                if (error) check(label);
              }}
              error={error}
              liveError={false}
              autoCapitalize="sentences"
              returnKeyType="done"
              submitBehavior="submit"
              onSubmitEditing={add}
            />
            <Button
              testID={ADD}
              block
              variant="secondary"
              icon="plus"
              label={t("site:profile.goals.addChecklist")}
              busy={actions.doing === ADD}
              disabled={actions.doing !== null}
              onPress={add}
            />
          </>
        ) : null}
      </View>
    </View>
  );
}
