import { useEffect, useRef, useState, type ComponentRef } from "react";
import { TextInput } from "react-native";

import { announceAfterClosing, useAnnounced } from "@/a11y";
import { useAfterAgreement } from "@/account/afterAgreement";
import { focusField } from "@/account/forms";
import type { GoalFailure } from "@/api/goals";
import {
  Button,
  DateField,
  FormPanel,
  Notice,
  Screen,
  TextField,
  useOnePress,
  useScreenHandle,
} from "@/components";
import { haptics } from "@/feedback/haptics";
import { useT } from "@/i18n";
import { useNav } from "@/routes/nav";
import { useWhenShown } from "@/routes/whenShown";
import { useAccount } from "@/store/account";
import { NEW_GOAL, useGoals } from "@/store/goals";
import { createGoal, keepGoalDraft, saveGoal, type Outcome } from "./actions";
import { confirmComplete } from "./confirm";
import {
  draftFields,
  fieldsOf,
  GOAL_DESCRIPTION_MAX,
  GOAL_TITLE_MAX,
  goalProblems,
  NO_FIELDS,
  storableGoalText,
  type Goal,
  type GoalFields,
  type GoalProblems,
} from "./model";
import { goalPath, GOALS_PATH } from "./paths";
import { dayWords, saveFailure } from "./words";

const NO_PROBLEMS: GoalProblems = { title: null, description: null };

/** How long typing rests before it is kept on the phone (as a journal's). */
const DRAFT_DELAY_MS = 600;

/**
 * A goal to write (1.4, design D5): New goal (`goal` null) with Start Goal and, for one that is
 * already done, Already Completed, which asks first; or Edit, with Save. A title is required;
 * the description and the due date are not. What is written is kept on the phone until the
 * server has it: a save that fails says why, keeps every word, and offers Try again, which never
 * makes the goal twice.
 */
export function GoalForm({ goal }: { goal: Goal | null }) {
  const t = useT();
  const nav = useNav();
  const page = useScreenHandle();
  const shown = useWhenShown();
  const afterAgreement = useAfterAgreement();
  const key = goal?.id ?? NEW_GOAL;
  const [me] = useState(() => useAccount.getState().user?.id ?? null);

  // The words the form opened with: what Discard returns to, and what "changed" means.
  const [opened] = useState<GoalFields>(() => (goal ? fieldsOf(goal) : NO_FIELDS));
  // Left from last time: a save that failed, or a form that was closed without saving.
  const [draft] = useState(() => useGoals.getState().drafts[key] ?? null);
  const [restored, setRestored] = useState(draft !== null);
  useAnnounced(restored ? t("site:profile.journal.draftBack") : null);
  const [fields, setFields] = useState<GoalFields>({ ...opened, ...draft?.fields });
  const [problems, setProblems] = useState(NO_PROBLEMS);
  const [failure, setFailure] = useState<GoalFailure | null>(draft?.failed ? "offline" : null);
  /** What was asked for last: Already Completed, or not. Try again asks for the same. */
  const [completed, setCompleted] = useState(draft?.completed ?? false);
  const [busy, setBusy] = useState(false);
  const title = useRef<ComponentRef<typeof TextInput>>(null);
  const description = useRef<ComponentRef<typeof TextInput>>(null);

  const newPress = useOnePress();
  const finished = useRef(false);
  const latest = useRef(fields);
  useEffect(() => {
    latest.current = fields;
  });
  useEffect(() => {
    const keep = () => {
      if (!finished.current) keepGoalDraft(me, key, draftFields(opened, latest.current));
    };
    const id = setTimeout(keep, DRAFT_DELAY_MS);
    return () => clearTimeout(id);
  }, [fields, me, key, opened]);
  useEffect(
    () => () => {
      if (!finished.current) keepGoalDraft(me, key, draftFields(opened, latest.current));
    },
    [me, key, opened],
  );

  /** A change to the form; a field that was refused is looked at again as it is corrected. */
  const write = (change: Partial<GoalFields>) => {
    const next = { ...fields, ...change };
    setFields(next);
    if (problems.title || problems.description) setProblems(goalProblems(next));
  };

  /** Whether it can be sent; if not, the field that stops it is focused, and says why. */
  const ready = () => {
    const found = goalProblems(fields);
    setProblems(found);
    if (found.title) focusField(title);
    else if (found.description) focusField(description);
    return !found.title && !found.description;
  };

  const save = async (asCompleted: boolean) => {
    if (finished.current || !ready()) return;
    setBusy(true);
    setCompleted(asCompleted);
    const result: Outcome<Goal | null> = goal
      ? await saveGoal(goal.id, opened, fields)
      : await createGoal(fields, asCompleted);
    setBusy(false);
    if (!result.ok) {
      if (result.failure === "signed_out") return;
      setFailure(result.failure);
      haptics.error();
      announceAfterClosing(t(saveFailure(result.failure)));
      if (result.failure === "agreement") {
        page.keepPress();
        afterAgreement(() => void save(asCompleted));
      }
      return;
    }
    finished.current = true;
    haptics.success();
    const said = goal
      ? t("goals.saved")
      : asCompleted
        ? t("goals.finished", { title: storableGoalText(fields.title) })
        : t("goals.started");
    announceAfterClosing(said);
    // The page was left while this was on its way: what is in front stays.
    if (!shown.current) return;
    const started = goal || asCompleted ? null : result.value;
    if (started) nav.replace(goalPath(started.id));
    else if (nav.canGoBack()) nav.back();
    else nav.replace(goal ? goalPath(goal.id) : GOALS_PATH);
  };

  /** One of the buttons that send the form. */
  const pressed = (asCompleted: boolean) => {
    if (newPress()) void save(asCompleted);
  };
  const alreadyCompleted = () => {
    if (!newPress() || !ready()) return;
    confirmComplete(t, storableGoalText(fields.title), () => void save(true));
  };

  const discard = () => {
    useGoals.getState().setDraft(key, null);
    setFields(opened);
    setProblems(NO_PROBLEMS);
    setFailure(null);
    setRestored(false);
    // Discard goes with its notice.
    page.focusHeading(250);
    announceAfterClosing(t("journals.discarded"));
  };

  const tooLong = (text: string, max: number) =>
    t("goals.tooLong", { count: storableGoalText(text).length, max });
  const final = failure === "completed" || failure === "missing" || failure === "unavailable";
  return (
    <Screen
      header="stack"
      title={t(goal ? "goals.editTitle" : "site:profile.goals.new")}
      testID={goal ? "screen-goal-edit" : "screen-goal-new"}
      handle={page}
    >
      <FormPanel>
        {restored ? (
          <Notice
            testID="goal-form-draft"
            text={t("site:profile.journal.draftBack")}
            action={
              <Button
                testID="goal-form-discard"
                variant="quiet"
                label={t("journals.discard")}
                hint={t("journals.discard.hint")}
                disabled={busy}
                onPress={discard}
              />
            }
          />
        ) : null}
        <TextField
          ref={title}
          testID="goal-form-title"
          label={t("site:profile.goals.title")}
          value={fields.title}
          onChangeText={(text) => write({ title: text })}
          editable={!busy}
          error={
            problems.title === "required"
              ? t("goals.titleRequired")
              : problems.title
                ? tooLong(fields.title, GOAL_TITLE_MAX)
                : null
          }
          liveError={false}
          autoCapitalize="sentences"
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => description.current?.focus()}
        />
        <TextField
          ref={description}
          testID="goal-form-description"
          label={t("site:profile.goals.description")}
          value={fields.description}
          onChangeText={(text) => write({ description: text })}
          editable={!busy}
          error={problems.description ? tooLong(fields.description, GOAL_DESCRIPTION_MAX) : null}
          liveError={false}
          multiline
          textAlignVertical="top"
          autoCapitalize="sentences"
        />
        <DateField
          testID="goal-form-due"
          label={t("site:profile.goals.dueDate")}
          value={fields.dueDate}
          text={fields.dueDate ? dayWords(t, fields.dueDate) : t("goals.noDueDate")}
          onChange={(dueDate) => write({ dueDate })}
          remove={{
            label: t("goals.removeDue"),
            said: t("goals.dueRemoved"),
            onPress: () => {
              // Start Goal comes up where this button was.
              if (newPress()) write({ dueDate: null });
            },
          }}
          disabled={busy}
        />
        {failure ? (
          <Notice
            testID="goal-form-failure"
            tone={failure === "offline" ? "offline" : "error"}
            text={t(saveFailure(failure))}
            action={
              final ? undefined : (
                <Button
                  testID="goal-form-retry"
                  variant="secondary"
                  label={t("error.retry")}
                  busy={busy}
                  onPress={() => pressed(completed)}
                />
              )
            }
          />
        ) : null}
        {goal ? (
          <Button
            testID="goal-save"
            block
            label={t("site:common.save")}
            busy={busy}
            onPress={() => pressed(false)}
          />
        ) : (
          <>
            <Button
              testID="goal-start"
              block
              label={t("site:profile.goals.startGoal")}
              busy={busy && !completed}
              disabled={busy}
              onPress={() => pressed(false)}
            />
            <Button
              testID="goal-already"
              block
              variant="secondary"
              label={t("site:profile.goals.alreadyCompleted")}
              busy={busy && completed}
              disabled={busy}
              onPress={alreadyCompleted}
            />
          </>
        )}
      </FormPanel>
    </Screen>
  );
}
