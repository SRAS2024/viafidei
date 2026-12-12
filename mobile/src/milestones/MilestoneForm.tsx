import { useRef, useState, type ComponentRef } from "react";
import { TextInput } from "react-native";

import { focusField } from "@/account/forms";
import {
  Button,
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
import { useParam } from "@/routes/param";
import { useClosing } from "@/routes/whenShown";
import { useAccount } from "@/store/account";
import { findMilestone, NEW_MILESTONE, useMilestones } from "@/store/milestones";
import { sameWords } from "@/waiting/compare";
import { useSaving } from "@/waiting/useSaving";
import { WaitsNotice } from "@/waiting/WaitsNotice";
import { keepDraft, savePersonal, sendMilestoneAgain } from "./actions";
import {
  MILESTONE_DESCRIPTION_MAX,
  MILESTONE_TITLE_MAX,
  milestoneProblems,
  storableWords,
  type MilestoneProblems,
  type MilestoneWords,
} from "./model";
import { savedWords, whyNotThere } from "./words";

const NO_PROBLEMS: MilestoneProblems = { title: null, description: null };

/** Where a saved one is: the list the form was opened from, whatever opened it. */
const PERSONAL_PATH = "/profile/milestones?kind=personal";

/**
 * What the form opens with: for the one that waits under `asked`, its slug and words, else
 * nothing; and the words that were left there last time without saving.
 */
function begin(asked: string | undefined): {
  first: string | null;
  now: MilestoneWords;
  draft: MilestoneWords | null;
} {
  const none: MilestoneWords = { title: "", description: "" };
  const milestones = useMilestones.getState();
  const me = useAccount.getState().user?.id;
  if (!me || milestones.owner !== me) return { first: null, now: none, draft: null };
  const milestone = asked ? findMilestone(milestones, asked) : null;
  // What a finished goal became is the goal's: only the member's own words are changed here.
  const own = milestone?.tier === "personal" && !milestone.goalId ? milestone : null;
  return {
    first: own?.slug ?? null,
    now: own ? { title: own.title, description: own.description ?? "" } : none,
    draft: milestones.drafts[own?.slug ?? NEW_MILESTONE] ?? null,
  };
}

/**
 * Milestones › Add personal milestone (1.4, design D5): a title, which is required, and a
 * description. With `?slug=` it changes the one that waits here under it. Saved, it is on this
 * phone and goes to the account, at once or when the internet is back: the page closes either way
 * and the list it came from has it. One that the account refuses stays in the form, which says
 * why: the next Save changes the same milestone, and does not make another. What is written and
 * not saved stays on the phone as a draft.
 */
export function MilestoneForm() {
  const t = useT();
  const nav = useNav();
  const page = useScreenHandle();
  const { close } = useClosing();
  const asked = useParam("slug");
  const [{ first, now, draft }] = useState(() => begin(asked));
  const [restored, setRestored] = useState(draft !== null && !sameWords(draft, now));
  const [title, setTitle] = useState((draft ?? now).title);
  const [description, setDescription] = useState((draft ?? now).description);
  const [checked, setChecked] = useState(false);

  const words: MilestoneWords = { title, description };
  const saves = useSaving({
    store: useMilestones,
    find: (slug) => findMilestone(useMilestones.getState(), slug),
    first,
    fields: words,
    begun: now,
    page,
    reason: (failure) => t(whyNotThere("personal", failure)),
    quiet: restored,
    again: sendMilestoneAgain,
    said: (saved) => savedWords(t, saved),
    done: () => close(() => nav.dismissTo(PERSONAL_PATH)),
  });
  const { me, id, opened, startFrom, why, text, unkeptText, refused, doing, save, isSaved } = saves;
  const saving = doing !== null;

  const titleRef = useRef<ComponentRef<typeof TextInput>>(null);
  const descriptionRef = useRef<ComponentRef<typeof TextInput>>(null);
  const newPress = useOnePress();

  useKeptWords(() => {
    if (isSaved()) return;
    const dirty = id ? !sameWords(words, opened) : Boolean(title.trim() || description.trim());
    keepDraft(me, id ?? NEW_MILESTONE, dirty ? words : null);
  }, [title, description]);

  const problems = checked ? milestoneProblems(words) : NO_PROBLEMS;
  const written = storableWords(words);
  const tooLong = (typed: string | null, max: number) =>
    t("error.tooLong", { count: typed?.length ?? 0, max });

  /**
   * One of the buttons that save. The page shows that it is saving (and takes no press) only once
   * it has drawn again: the second half of a double press is asked for here.
   */
  const pressed = (of: string) => {
    if (!newPress()) return;
    setChecked(true);
    const found = milestoneProblems(words);
    if (found.title || found.description) {
      focusField(found.title ? titleRef : descriptionRef);
      return;
    }
    void save(of, savePersonal);
  };

  const discard = () => {
    keepDraft(me, first ?? NEW_MILESTONE, null);
    setTitle(now.title);
    setDescription(now.description);
    startFrom(now);
    setChecked(false);
    setRestored(false);
  };

  return (
    <Screen
      header="stack"
      title={t(first ? "milestones.editTitle" : "site:profile.milestones.addCustom")}
      testID="screen-milestone-new"
      handle={page}
    >
      <FormPanel>
        {restored && !refused ? (
          <DraftNotice testID="milestone" page={page} disabled={saving} onDiscard={discard} />
        ) : null}
        {unkeptText ? (
          <NotKeptNotice store={useMilestones} text={unkeptText} saving={saving} />
        ) : null}
        <TextField
          ref={titleRef}
          testID="milestone-title"
          label={t("site:profile.milestones.customTitle")}
          value={title}
          onChangeText={setTitle}
          editable={!saving}
          error={
            problems.title === "required"
              ? t("milestones.titleRequired")
              : problems.title
                ? tooLong(written.title, MILESTONE_TITLE_MAX)
                : null
          }
          liveError={false}
          autoCapitalize="sentences"
          returnKeyType="next"
          // The keyboard stays up on the way to the description.
          submitBehavior="submit"
          onSubmitEditing={() => descriptionRef.current?.focus()}
        />
        <TextField
          ref={descriptionRef}
          testID="milestone-description"
          label={t("site:profile.milestones.customDesc")}
          value={description}
          onChangeText={setDescription}
          editable={!saving}
          error={
            problems.description ? tooLong(written.description, MILESTONE_DESCRIPTION_MAX) : null
          }
          liveError={false}
          multiline
          textAlignVertical="top"
          autoCapitalize="sentences"
        />
        {why ? (
          <WaitsNotice
            testID="milestone"
            why={why}
            text={text}
            doing={doing}
            again={() => pressed("retry")}
          />
        ) : null}
        <Button
          testID="milestone-save"
          block
          label={t("site:common.save")}
          busy={saving}
          onPress={() => pressed("save")}
        />
      </FormPanel>
    </Screen>
  );
}
