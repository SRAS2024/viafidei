import { useFocusEffect } from "expo-router";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type RefObject,
} from "react";
import { Keyboard, TextInput, View } from "react-native";

import { announceAfterClosing, ScreenFocusContext, type ScreenFocus, type ViewRef } from "@/a11y";
import { focusField } from "@/account/forms";
import type { MilestoneFailure } from "@/api/milestones";
import { Button } from "@/components/Button";
import { FormPanel } from "@/components/Layout";
import { Notice } from "@/components/Notice";
import { useScreenFocus } from "@/components/Screen";
import { TextField } from "@/components/TextField";
import { haptics } from "@/feedback/haptics";
import { useT } from "@/i18n";
import { useNav } from "@/routes/nav";
import { useAccount } from "@/store/account";
import { useMilestones, type MilestoneDraft } from "@/store/milestones";
import { space } from "@/theme/tokens";
import { keepDraft, savePersonal } from "./actions";
import { AGREEMENT_PATH, agreementWaits, showAgreement } from "./agreement";
import {
  MILESTONE_DESCRIPTION_MAX,
  MILESTONE_TITLE_MAX,
  milestoneProblems,
  newPersonalSlug,
  storableWords,
  type MilestoneProblems,
} from "./model";
import { AFTER_RETURN_MS, say, usePageSay } from "./say";
import { failureKey } from "./words";

const NO_PROBLEMS: MilestoneProblems = { title: null, description: null };

/** How long typing rests before the words are written to the phone. */
const DRAFT_DELAY_MS = 600;

/** Where a saved one is: the list the form was opened from, whatever opened it. */
const PERSONAL_PATH = "/profile/milestones?kind=personal";

/** The words left from last time, for the member they belong to. */
function draftOf(userId: string | null): MilestoneDraft | null {
  const { owner, draft } = useMilestones.getState();
  return userId !== null && owner === userId ? draft : null;
}

/**
 * A personal milestone's own page (1.4, design D5): a title, which is required, and a
 * description. What is written is kept on the phone until the server has it: a save that does
 * not work says why and keeps every word, and sent again it never records the milestone twice.
 * Held for the Terms & Conditions, they open over the form; accepted there, it is saved without
 * another press. Saved, the page closes and the list it came from has the new one.
 */
export function MilestoneForm() {
  const t = useT();
  const nav = useNav();
  const screen = useScreenFocus();
  const tell = usePageSay();

  const [me] = useState(() => useAccount.getState().user?.id ?? null);
  const [draft] = useState(() => draftOf(me));
  // What these words are recorded under: the same at every try (src/milestones/actions.ts).
  const [slug, setSlug] = useState(() => draft?.slug ?? newPersonalSlug());
  const [title, setTitle] = useState(draft?.title ?? "");
  const [description, setDescription] = useState(draft?.description ?? "");
  const [restored, setRestored] = useState(draft !== null);
  const [checked, setChecked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<MilestoneFailure | null>(null);

  const titleRef = useRef<ComponentRef<typeof TextInput>>(null);
  const descriptionRef = useRef<ComponentRef<typeof TextInput>>(null);

  const sending = useRef(false);
  const saved = useRef(false);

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
  useEffect(() => keep, [keep]);

  useEffect(() => {
    if (restored) return tell(t("site:profile.journal.draftBack"));
    return undefined;
  }, [tell, t, restored]);

  const problems = checked ? milestoneProblems({ title, description }) : NO_PROBLEMS;
  const written = storableWords({ title, description });
  const titleError =
    problems.title === "required"
      ? t("milestones.titleRequired")
      : problems.title === "tooLong"
        ? t("site:profile.journal.titleTooLong", {
            count: written.title.length,
            max: MILESTONE_TITLE_MAX,
          })
        : null;
  const descriptionError = problems.description
    ? t("milestones.descriptionTooLong", {
        count: written.description?.length ?? 0,
        max: MILESTONE_DESCRIPTION_MAX,
      })
    : null;

  const leave = useCallback(() => nav.dismissTo(PERSONAL_PATH), [nav]);

  // Save's own place on the page: the page remembers a press for a second only, and the answer
  // that opens the Terms & Conditions over it may take longer.
  const saveButton = useRef<RefObject<ViewRef | null> | null>(null);
  const aroundSave = useMemo<ScreenFocus | null>(
    () =>
      screen && {
        ...screen,
        notePress: (ref) => {
          saveButton.current = ref;
          screen.notePress(ref);
        },
      },
    [screen],
  );
  const returnToSave = () => {
    if (saveButton.current) screen?.notePress(saveButton.current);
  };

  const showing = useRef(false);
  /** It waits for the Terms & Conditions: saved as soon as they are accepted. */
  const held = useRef(false);

  const save = async () => {
    // One save at a time, and none once saved: the page as last drawn would let a second press
    // in before it draws again.
    if (sending.current || saved.current) return;
    held.current = false;
    setFailure(null);
    setChecked(true);
    const words = { title, description };
    const found = milestoneProblems(words);
    if (found.title || found.description) {
      haptics.error();
      focusField(found.title ? titleRef : descriptionRef);
      return;
    }
    Keyboard.dismiss();
    sending.current = true;
    setSaving(true);
    const result = await savePersonal(me, slug, words);
    sending.current = false;
    setSaving(false);
    if (result.ok) {
      saved.current = true;
      haptics.success();
      announceAfterClosing(t("milestones.said.recorded", { name: result.value.title }));
      // Gone to another page meanwhile: the form closes when the reader is back on it.
      if (showing.current) leave();
      return;
    }
    if (result.failure === "gone") return;
    haptics.error();
    setFailure(result.failure);
    const why = t(failureKey("save", result.failure));
    if (result.failure === "agreement") {
      held.current = true;
      returnToSave();
      if (showAgreement()) {
        say(why, AFTER_RETURN_MS);
        return;
      }
    }
    tell(why);
  };
  const saveNow = useRef(save);
  useEffect(() => {
    saveNow.current = save;
  });

  useFocusEffect(
    useCallback(() => {
      showing.current = true;
      if (saved.current) leave();
      // Accepted: what the reader hears of it first, then the save that waited.
      const id =
        held.current && !agreementWaits()
          ? setTimeout(() => void saveNow.current(), AFTER_RETURN_MS)
          : undefined;
      return () => {
        showing.current = false;
        clearTimeout(id);
      };
    }, [leave]),
  );

  const discard = () => {
    keepDraft(me, null);
    // Other words are another milestone: what an earlier try may have recorded stays.
    setSlug(newPersonalSlug());
    setTitle("");
    setDescription("");
    setChecked(false);
    setFailure(null);
    setRestored(false);
    held.current = false;
    // Discard has left the page: back to its heading, then what happened.
    screen?.focusHeading();
    say(t("journals.discarded"), AFTER_RETURN_MS);
  };

  return (
    <View style={{ gap: space.gutter }}>
      {restored ? (
        <View style={{ paddingHorizontal: space.gutter }}>
          <Notice
            testID="milestone-draft-notice"
            text={t("site:profile.journal.draftBack")}
            action={
              <Button
                variant="quiet"
                label={t("journals.discard")}
                hint={t("journals.discard.hint")}
                onPress={discard}
                testID="milestone-discard"
              />
            }
          />
        </View>
      ) : null}
      <FormPanel>
        <TextField
          ref={titleRef}
          testID="milestone-title"
          label={t("site:profile.milestones.customTitle")}
          value={title}
          onChangeText={setTitle}
          error={titleError}
          liveError={false}
          editable={!saving}
          autoCapitalize="sentences"
          returnKeyType="next"
          onSubmitEditing={() => descriptionRef.current?.focus()}
        />
        <TextField
          ref={descriptionRef}
          testID="milestone-description"
          label={t("site:profile.milestones.customDesc")}
          value={description}
          onChangeText={setDescription}
          error={descriptionError}
          liveError={false}
          editable={!saving}
          multiline
          textAlignVertical="top"
          autoCapitalize="sentences"
        />
        {failure ? (
          <Notice
            testID="milestone-failure"
            tone="error"
            text={t(failureKey("save", failure))}
            action={
              failure === "agreement" ? (
                <Button
                  variant="secondary"
                  label={t("terms.title")}
                  testID="milestone-terms"
                  onPress={() => {
                    returnToSave();
                    nav.push(AGREEMENT_PATH);
                  }}
                />
              ) : undefined
            }
          />
        ) : null}
        <ScreenFocusContext value={aroundSave}>
          <Button
            block
            label={t("site:common.save")}
            busy={saving}
            testID="milestone-save"
            onPress={() => void save()}
          />
        </ScreenFocusContext>
      </FormPanel>
    </View>
  );
}
