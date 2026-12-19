import { useCallback, useEffect, useRef, useState, type ComponentRef } from "react";
import { TextInput, View } from "react-native";

import { focusScreenReaderOn, useInFront, type ViewRef } from "@/a11y";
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
  useAnchors,
} from "@/components";
import { useT } from "@/i18n";
import { neighbour } from "@/mycontent/removal";
import { offlineNow } from "@/offline/network";
import { useAccount } from "@/store/account";
import { useGoals } from "@/store/goals";
import { space } from "@/theme/tokens";
import type { PageWaits } from "@/waiting/useWaits";
import { asNetworkIs } from "@/waiting/words";
import { ActionFailure } from "./ActionFailure";
import { addStep, removeStep, sendGoalAgain, tickStep, writeStep } from "./actions";
import { GOAL_STEP_MAX, storableGoalText, type Goal, type GoalStep } from "./model";
import type { GoalActions } from "./useGoalActions";
import { actionFailure, stepsLine } from "./words";

const ADD = "step-add";
const REMOVE = "step-remove-";
/** So long after a tick the screen reader still stands on the step that was ticked. */
const THERE_STILL_MS = 5000;

/** Whether an action is one of the checklist's, so that what went wrong is said by the steps. */
export const ofChecklist = (of: string): boolean => of.startsWith(REMOVE);

/**
 * A goal's steps: each a checkbox with Remove beside it, under a heading that says how many are
 * done, and New step for a goal in progress. A step is ticked and added at once, also offline:
 * what was ticked is kept and sent when it can be, and the page says when it has to wait; a new
 * step says so itself (`words` tells why, over the goal's own). An archived goal takes no new
 * steps; a finished one can only be read (`closing`: it is about to be). What it asks of the
 * stores it goes on showing while an account signs out, as the page does.
 */
export function GoalChecklist({
  goal,
  closing,
  actions,
  words,
}: {
  goal: Goal;
  closing: boolean;
  actions: GoalActions;
  words: PageWaits;
}) {
  const t = useT();
  const screen = useScreenFocus();
  const steps = goal.checklist;
  const finished = goal.status === "completed";
  const open = goal.status === "active";
  const typed = useWhileSignedIn(useGoals((s) => s.steps[goal.id] ?? ""));
  const waiting = useGoals((s) => s.ticks.some((k) => k.goalId === goal.id));
  const held = useGoals((s) => s.ticksHeld);
  const onHold = useAccount((s) => s.agreementRequired);
  const ticksWait = useWhileSignedIn(waiting && (held || onHold));
  const refused = useWhileSignedIn(useGoals((s) => s.refused[goal.id]));
  const [error, setError] = useState<string | null>(null);
  const [boxes] = useState(() => new Map<string, ViewRef>());
  const field = useRef<ComponentRef<typeof TextInput>>(null);
  const anchors = useAnchors();
  const inFront = useInFront();

  /** A step has gone, and the screen reader's place with it: on to the next, else the one before. */
  const handOn = useCallback(
    (id: string, among: string[]) => {
      const next = boxes.get(neighbour(among, id) ?? "") ?? field.current;
      if (next) focusScreenReaderOn({ current: next }, 250);
      else screen?.focusHeading(250);
    },
    [boxes, screen],
  );
  // The server may know no more of the step that has just been ticked.
  const ticked = useRef<{ id: string; among: string[] } | null>(null);
  useEffect(() => {
    const last = ticked.current;
    if (!last || steps.some((s) => s.id === last.id)) return;
    ticked.current = null;
    if (inFront()) handOn(last.id, last.among);
  }, [steps, inFront, handOn]);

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

  const busy = actions.doing !== null || words.doing !== null;
  // The one that is being added: whether it has to wait is known once there is an answer.
  const onItsWay = words.doing === ADD ? steps.at(-1)?.id : undefined;
  const add = () => {
    if (!actions.newPress() || busy || !ready()) return;
    const label = storableGoalText(typed);
    const added = t("goals.step.added", { label });
    void words.go(ADD, {
      run: () => addStep(goal.id),
      saved: ({ checklist }) =>
        checklist.some((s) => s.waits && s.label === label)
          ? `${added}. ${t(asNetworkIs("waits.saved", offlineNow()))}`
          : added,
      again: sendGoalAgain,
      control: field,
    });
  };

  const ids = () => steps.map((s) => s.id);

  const remove = (step: GoalStep) => {
    if (!actions.newPress()) return;
    void actions.go({
      of: `${REMOVE}${step.id}`,
      run: () => removeStep(goal.id, step.id),
      done: (shown) => {
        if (shown) handOn(step.id, ids());
        return t("goals.step.removed", { label: step.label });
      },
    });
  };

  const tick = (step: GoalStep, isCompleted: boolean) => {
    const last = { id: step.id, among: ids() };
    ticked.current = last;
    setTimeout(() => {
      if (ticked.current === last) ticked.current = null;
    }, THERE_STILL_MS);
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
                note={step.waits && step.id !== onItsWay ? t("waits.new") : null}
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
                disabled={busy}
                onPress={() => remove(step)}
              />
            )}
          </View>
        ))}
        {ticksWait ? (
          <Notice live testID="ticks-waiting" tone="offline" text={t("goals.ticksWaiting")} />
        ) : null}
        {refused ? (
          <Notice
            live
            testID="tick-refused"
            tone="error"
            text={t(refused === "missing" ? "goals.step.gone" : actionFailure(refused))}
          />
        ) : null}
        {actions.failed && ofChecklist(actions.failed.action.of) ? (
          <ActionFailure {...actions} />
        ) : null}
        {open ? (
          <>
            <View
              // A step added above it moves the field down, behind the keyboard it keeps.
              onLayout={() => {
                if (field.current?.isFocused()) anchors.keepAboveKeyboard(field);
              }}
            >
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
            </View>
            <Button
              testID={ADD}
              block
              variant="secondary"
              icon="plus"
              label={t("site:profile.goals.addChecklist")}
              busy={words.doing === ADD}
              disabled={busy}
              onPress={add}
            />
          </>
        ) : null}
      </View>
    </View>
  );
}
