import { useCallback, useEffect, useRef, useState, type ComponentRef } from "react";
import { Keyboard, TextInput } from "react-native";

import { announceAfterClosing, useAnnounced } from "@/a11y";
import { noLongerWaits, whenAccepted } from "@/account/afterAgreement";
import { focusField } from "@/account/forms";
import type { MilestoneFailure } from "@/api/milestones";
import {
  Button,
  FailureNotice,
  FormPanel,
  Notice,
  Screen,
  TextField,
  useScreenHandle,
} from "@/components";
import { haptics } from "@/feedback/haptics";
import { useT } from "@/i18n";
import { useNav } from "@/routes/nav";
import { useClosing } from "@/routes/whenShown";
import { useAccount } from "@/store/account";
import { useMilestones, type MilestoneDraft } from "@/store/milestones";
import { showAgreement } from "@/sync/account";
import { keepDraft, savePersonal } from "./actions";
import {
  MILESTONE_DESCRIPTION_MAX,
  MILESTONE_TITLE_MAX,
  milestoneProblems,
  newPersonalSlug,
  storableWords,
  type MilestoneProblems,
  type MilestoneWords,
} from "./model";
import { failureKey } from "./words";

const NO_PROBLEMS: MilestoneProblems = { title: null, description: null };

/** How long typing rests before the words are written to the phone (as a goal's). */
const DRAFT_DELAY_MS = 600;

/** Where a saved one is: the list the form was opened from, whatever opened it. */
const PERSONAL_PATH = "/profile/milestones?kind=personal";

/** What waits for the Terms & Conditions here (whenAccepted); a preset's slug is its own. */
const WRITING = "personal";

/** The words left from last time, for the member they belong to. */
function draftOf(userId: string | null): MilestoneDraft | null {
  const { owner, draft } = useMilestones.getState();
  return userId !== null && owner === userId ? draft : null;
}

/**
 * Milestones › Add personal milestone (1.4, design D5): a title, which is required, and a
 * description. What is written is kept on the phone until the server has it: a save that does
 * not work says why, keeps every word and offers Try again, which never records the milestone
 * twice. Held for the Terms & Conditions, they open over the form; once they are accepted, it is
 * saved without another press, also when the form has been left meanwhile with the words as they
 * were. Saved, the page closes and the list it came from has the new one.
 */
export function MilestoneForm() {
  const t = useT();
  const nav = useNav();
  const page = useScreenHandle();
  const { shown, close } = useClosing();

  const [me] = useState(() => useAccount.getState().user?.id ?? null);
  const [draft] = useState(() => draftOf(me));
  // What these words are recorded under: the same at every try (src/milestones/actions.ts).
  const [slug, setSlug] = useState(() => draft?.slug ?? newPersonalSlug());
  const [title, setTitle] = useState(draft?.title ?? "");
  const [description, setDescription] = useState(draft?.description ?? "");
  const [restored, setRestored] = useState(draft !== null);
  useAnnounced(restored ? t("site:profile.journal.draftBack") : null);
  const [checked, setChecked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<MilestoneFailure | null>(null);

  const titleRef = useRef<ComponentRef<typeof TextInput>>(null);
  const descriptionRef = useRef<ComponentRef<typeof TextInput>>(null);

  const sending = useRef(false);
  const saved = useRef(false);
  /** The words Save was last pressed on. */
  const pressed = useRef<MilestoneWords | null>(null);

  // The words as they are now, for what runs later (the draft, a save that waited).
  const latest = useRef({ slug, title, description });
  useEffect(() => {
    latest.current = { slug, title, description };
  });
  const keep = useCallback(() => {
    if (saved.current) return;
    const now = latest.current;
    keepDraft(me, now.title.trim() || now.description.trim() ? now : null);
  }, [me]);
  // Kept once typing rests, and when the page closes.
  useEffect(() => {
    const id = setTimeout(keep, DRAFT_DELAY_MS);
    return () => clearTimeout(id);
  }, [keep, slug, title, description]);
  useEffect(() => {
    // Words that waited for the Terms & Conditions are in this form again: Save is the member's.
    noLongerWaits(WRITING);
    return () => {
      keep();
      // Changed since Save was pressed, they are a draft, and nothing sends them by itself.
      const { title, description } = latest.current;
      const sent = pressed.current;
      if (title !== sent?.title || description !== sent.description) noLongerWaits(WRITING);
    };
  }, [keep]);

  const problems = checked ? milestoneProblems({ title, description }) : NO_PROBLEMS;
  const written = storableWords({ title, description });
  const tooLong = (text: string | null, max: number) =>
    t("error.tooLong", { count: text?.length ?? 0, max });

  const save = async () => {
    // One save at a time, and none once saved: the page as last drawn would let a second press
    // in before it draws again.
    if (sending.current || saved.current) return;
    noLongerWaits(WRITING);
    setChecked(true);
    const words = { title, description };
    const found = milestoneProblems(words);
    if (found.title || found.description) {
      focusField(found.title ? titleRef : descriptionRef);
      return;
    }
    // Not on another page, where a save that waited may find the reader.
    if (shown.current) Keyboard.dismiss();
    pressed.current = words;
    sending.current = true;
    setSaving(true);
    const result = await savePersonal(me, slug, words);
    sending.current = false;
    setSaving(false);
    if (result.ok) {
      saved.current = true;
      haptics.success();
      announceAfterClosing(t("milestones.said.recorded", { name: result.value.title }));
      close(() => nav.dismissTo(PERSONAL_PATH));
      return;
    }
    if (result.failure === "signed_out") return;
    setFailure(result.failure);
    haptics.error();
    announceAfterClosing(t(failureKey("save", result.failure)));
    if (result.failure === "agreement") {
      page.keepPress();
      whenAccepted(WRITING, () => void saveNow.current());
      showAgreement();
    }
  };
  const saveNow = useRef(save);
  useEffect(() => {
    saveNow.current = save;
  });

  const discard = () => {
    keepDraft(me, null);
    // Other words are another milestone: what an earlier try may have recorded stays.
    setSlug(newPersonalSlug());
    setTitle("");
    setDescription("");
    setChecked(false);
    setFailure(null);
    setRestored(false);
    noLongerWaits(WRITING);
    // Discard goes with its notice.
    page.focusHeading(250);
    announceAfterClosing(t("journals.discarded"));
  };

  return (
    <Screen
      header="stack"
      title={t("site:profile.milestones.addCustom")}
      testID="screen-milestone-new"
      handle={page}
    >
      <FormPanel>
        {restored ? (
          <Notice
            testID="milestone-draft-notice"
            text={t("site:profile.journal.draftBack")}
            action={
              <Button
                testID="milestone-discard"
                variant="quiet"
                label={t("journals.discard")}
                hint={t("journals.discard.hint")}
                disabled={saving}
                onPress={discard}
              />
            }
          />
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
        {failure ? (
          <FailureNotice
            testID="milestone"
            failure={failure}
            text={t(failureKey("save", failure))}
            busy={saving}
            again={() => void save()}
          />
        ) : null}
        <Button
          testID="milestone-save"
          block
          label={t("site:common.save")}
          busy={saving}
          onPress={() => void save()}
        />
      </FormPanel>
    </Screen>
  );
}
