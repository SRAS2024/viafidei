import { useRef, useState, type ComponentRef } from "react";
import type { TextInput } from "react-native";

import { focusField } from "@/account/forms";
import {
  Button,
  DateField,
  DraftNotice,
  FormPanel,
  NotKeptNotice,
  Screen,
  TextField,
  useKeptWords,
  useOnePress,
  useScreenHandle,
} from "@/components";
import { useT } from "@/i18n";
import { useNav } from "@/routes/nav";
import { useClosing } from "@/routes/whenShown";
import { findGoal, NEW_GOAL, useGoals } from "@/store/goals";
import { onto, sameWords } from "@/waiting/compare";
import { useSaving } from "@/waiting/useSaving";
import { WaitsNotice, type Way } from "@/waiting/WaitsNotice";
import { keepGoalDraft, saveGoal, saveMine, sendGoalAgain } from "./actions";
import { confirmComplete } from "./confirm";
import {
  fieldsOf,
  GOAL_DESCRIPTION_MAX,
  GOAL_TITLE_MAX,
  goalProblems,
  NO_FIELDS,
  storableGoalText,
  waitsOf,
  type GoalFields,
  type GoalHere,
  type GoalProblems,
} from "./model";
import { goalPath, GOALS_PATH } from "./paths";
import { dayWords, saveFailure, savedWords } from "./words";

const NO_PROBLEMS: GoalProblems = { title: null, description: null };

/**
 * A goal to write (1.4, design D5): New goal (`goal` null) with Start Goal and, for one that is
 * already done, Already Completed, which asks first; or Edit, with Save. A title is required;
 * the description and the due date are not. Saved, it is on this phone and goes to the account,
 * at once or when the internet is back: the page closes either way. One that the account refuses
 * stays in the form, which says why and how to go on (useSaving). What is written and not saved
 * stays on the phone as a draft.
 */
export function GoalForm({ goal }: { goal: GoalHere | null }) {
  const t = useT();
  const nav = useNav();
  const page = useScreenHandle();
  const { close } = useClosing();

  // The words there are: what waits here of the goal, else the goal's own.
  const [now] = useState<GoalFields>(() => {
    const own = useGoals.getState().waiting.find((w) => w.id === goal?.id);
    const words = own?.fields ?? goal;
    return words ? fieldsOf(words) : NO_FIELDS;
  });
  // The words left from last time (the page was left without saving), put onto those: a field
  // that was not changed follows them.
  const [start] = useState(() => {
    const draft = useGoals.getState().drafts[goal?.id ?? NEW_GOAL];
    return draft ? onto({ mine: draft.fields, base: draft.opened }, now) : { mine: now, base: now };
  });
  const [restored, setRestored] = useState(!sameWords(start.mine, now));
  const [fields, setFields] = useState(start.mine);
  const [problems, setProblems] = useState(NO_PROBLEMS);
  /** What was asked for last: Already Completed, or not. Try again asks for the same. */
  const [completed, setCompleted] = useState(goal?.status === "completed");
  const title = useRef<ComponentRef<typeof TextInput>>(null);
  const description = useRef<ComponentRef<typeof TextInput>>(null);

  const saves = useSaving({
    store: useGoals,
    find: (of) => findGoal(useGoals.getState(), of),
    first: goal?.id ?? null,
    fields,
    begun: start.base,
    page,
    reason: (failure) => t(saveFailure(failure)),
    quiet: restored,
    over: (failure, of) => {
      // Finished elsewhere: its page shows it, and says what can become of what was written.
      if (failure !== "completed") return false;
      close(() => {
        if (goal && nav.canGoBack()) nav.back();
        else nav.replace(goalPath(of));
      });
      return true;
    },
    again: sendGoalAgain,
    said: (saved) => {
      if (goal || waitsOf(saved)) return savedWords(t, saved);
      return saved.status === "completed"
        ? t("goals.finished", { title: saved.title })
        : t("goals.started");
    },
    done: ({ id: savedAs, status }) =>
      close(() => {
        if (!goal && status !== "completed") nav.replace(goalPath(savedAs));
        else if (nav.canGoBack()) nav.back();
        else nav.replace(goal ? goalPath(savedAs) : GOALS_PATH);
      }),
  });
  const { me, id, opened, startFrom, why, text, unkeptText, refused, doing, save, isSaved } = saves;
  const busy = doing !== null;

  const newPress = useOnePress();
  useKeptWords(() => {
    if (isSaved()) return;
    keepGoalDraft(me, id ?? NEW_GOAL, sameWords(fields, opened) ? null : { fields, opened });
  }, [fields]);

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

  const send = (of: string, as: typeof saveGoal, asCompleted: boolean) => {
    setCompleted(asCompleted);
    void save(of, (form) => as({ ...form, goal, completed: asCompleted }));
  };
  /** One of the buttons that send the form as it is. */
  const pressed = (of: string, as = saveGoal, asCompleted = completed) => {
    if (newPress() && ready()) send(of, as, asCompleted);
  };
  const alreadyCompleted = () => {
    if (!newPress() || !ready()) return;
    confirmComplete(t, storableGoalText(fields.title), () => send("already", saveGoal, true));
  };

  /** The account's words are on the goal's page, with what becomes of these. */
  const openAccount = () => {
    if (!newPress()) return;
    if (goal && nav.canGoBack()) nav.back();
    else nav.replace(goalPath(id ?? ""));
  };
  const keepOwn: Way = {
    of: "keep-mine",
    label: t("waits.keepMine"),
    onPress: () => pressed("keep-mine", saveMine),
  };
  const ways: Partial<Record<NonNullable<typeof why>, Way[]>> = {
    missing: [{ of: "as-new", label: t("waits.asNewGoal"), onPress: () => pressed("as-new") }],
    changed: [keepOwn, { of: "open-newer", label: t("waits.openNewer"), onPress: openAccount }],
    // Not known to be newer (polish lane data, round 3): the account's words are not called so.
    unsure: [keepOwn, { of: "open-account", label: t("waits.openAccount"), onPress: openAccount }],
  };

  const discard = () => {
    keepGoalDraft(me, goal?.id ?? NEW_GOAL, null);
    setFields(now);
    startFrom(now);
    setProblems(NO_PROBLEMS);
    setRestored(false);
  };

  const tooLong = (typed: string, max: number) =>
    t("error.tooLong", { count: storableGoalText(typed).length, max });
  return (
    <Screen
      header="stack"
      title={t(goal ? "goals.editTitle" : "site:profile.goals.new")}
      testID={goal ? "screen-goal-edit" : "screen-goal-new"}
      handle={page}
    >
      <FormPanel>
        {restored && !refused ? (
          <DraftNotice testID="goal-form" page={page} disabled={busy} onDiscard={discard} />
        ) : null}
        {unkeptText ? <NotKeptNotice store={useGoals} text={unkeptText} saving={busy} /> : null}
        <TextField
          ref={title}
          testID="goal-form-title"
          label={t("site:profile.goals.title")}
          value={fields.title}
          onChangeText={(typed) => write({ title: typed })}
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
          onChangeText={(typed) => write({ description: typed })}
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
        {why ? (
          <WaitsNotice
            testID="goal-form"
            why={why}
            text={text}
            ways={ways[why]}
            doing={doing}
            again={() => pressed("retry")}
          />
        ) : null}
        {goal ? (
          <Button
            testID="goal-save"
            block
            label={t("site:common.save")}
            busy={busy}
            onPress={() => pressed("save")}
          />
        ) : (
          <>
            <Button
              testID="goal-start"
              block
              label={t("site:profile.goals.startGoal")}
              busy={busy && !completed}
              disabled={busy}
              onPress={() => pressed("start", saveGoal, false)}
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
