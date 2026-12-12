import { useEffect, useRef, useState, type ComponentRef } from "react";
import { Platform, TextInput, View } from "react-native";

import { announce, announceAfterClosing, useAnnounced } from "@/a11y";
import { useAfterAgreement } from "@/account/afterAgreement";
import { focusField } from "@/account/forms";
import type { JournalFailure } from "@/api/journal";
import { Button } from "@/components/Button";
import { DateField } from "@/components/DateField";
import { Notice } from "@/components/Notice";
import { useOnePress } from "@/components/onePress";
import { Screen, useScreenHandle } from "@/components/Screen";
import { TextField } from "@/components/TextField";
import { useLocale, useT } from "@/i18n";
import { useNav } from "@/routes/nav";
import { useWhenShown } from "@/routes/whenShown";
import { formatDate } from "@/screens/time";
import { useAccount } from "@/store/account";
import { findGoal, useGoals } from "@/store/goals";
import { draftToOpen, newDraftKey, useJournals } from "@/store/journals";
import { space } from "@/theme/tokens";
import { keepDraft, saveJournal } from "./actions";
import { failureMessage } from "./failure";
import { FORMAT_BAR_ID, FormatBarHost } from "./FormatBar";
import {
  JOURNAL_BODY_MAX,
  JOURNAL_TITLE_MAX,
  applyFormat,
  journalProblems,
  todayDate,
  type Format,
  type JournalEntry,
  type JournalFields,
  type JournalProblems,
  type Selection,
} from "./model";
import type { JournalPlace } from "./paths";

const NO_PROBLEMS: JournalProblems = { title: null, body: null };

/** How long typing rests before the draft is written to the phone. */
const DRAFT_DELAY_MS = 600;

/**
 * The journal's page to write on (1.3, J1), for a new entry (`entry` null) and for a change:
 * Title, Date (today until changed; the calendar sheet) and the text, with the website's six
 * formatting buttons above the keyboard. Save is at the top right. A title is required (the
 * page says so and moves to the field). What is written is kept on the phone as a draft until
 * the server has it: a save that fails says why, keeps every word, and offers Try again. `place`
 * is where it was opened (1.4): a new entry opened from a goal is written for that goal.
 */
export function JournalForm({ entry, place }: { entry: JournalEntry | null; place: JournalPlace }) {
  const t = useT();
  const locale = useLocale();
  const nav = useNav();
  const page = useScreenHandle();
  const shown = useWhenShown();
  const afterAgreement = useAfterAgreement();

  // The entry as it was when the page opened: what Discard returns to and what "changed" means.
  const [base] = useState<JournalFields>(() =>
    entry
      ? { title: entry.title, body: entry.body, date: entry.date }
      : { title: "", body: "", date: todayDate() },
  );
  // The draft left from last time (a failed save, or leaving without saving), read once.
  const [{ key, draft }] = useState(() => {
    const own = entry?.id ?? newDraftKey(place.goalId);
    const goalTakes = (id: string) => {
      const goal = findGoal(useGoals.getState(), id);
      return goal !== null && goal.status !== "completed";
    };
    return draftToOpen(useJournals.getState().drafts, own, goalTakes) ?? { key: own, draft: null };
  });
  const [restored, setRestored] = useState(Boolean(draft));
  useAnnounced(restored ? t("site:profile.journal.draftBack") : null);
  const [title, setTitle] = useState(draft?.title ?? base.title);
  const [body, setBody] = useState(draft?.body ?? base.body);
  const [date, setDate] = useState(draft?.date ?? base.date);
  const [failure, setFailure] = useState<JournalFailure | null>(draft?.failed ? "offline" : null);
  const [problems, setProblems] = useState<JournalProblems>(NO_PROBLEMS);
  const [checked, setChecked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [writing, setWriting] = useState(false);

  const titleRef = useRef<ComponentRef<typeof TextInput>>(null);
  const bodyRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [selection, setSelection] = useState<Selection>({ start: body.length, end: body.length });
  const [forced, setForced] = useState<Selection | undefined>(undefined);

  // Keep the writing as a draft (resting 0.6 s after the last key), and when the page closes:
  // for the member who opened it only (a page closed by signing out keeps nothing).
  const [me] = useState(() => useAccount.getState().user?.id ?? null);
  const latest = useRef({ title, body, date });
  useEffect(() => {
    latest.current = { title, body, date };
  });
  const newPress = useOnePress();
  const finished = useRef(false);
  const keep = () => {
    if (finished.current) return;
    const f = latest.current;
    const dirty = entry
      ? f.title !== base.title || f.body !== base.body || f.date !== base.date
      : Boolean(f.title.trim() || f.body.trim());
    // What a save left with the draft stays: that it failed, and a new entry's id.
    const { id, failed = false } = useJournals.getState().drafts[key] ?? {};
    keepDraft(me, key, dirty ? { ...f, failed, ...(id ? { id } : {}) } : null);
  };
  useEffect(() => {
    const id = setTimeout(keep, DRAFT_DELAY_MS);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, body, date]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => keep, []);

  const check = (f: Pick<JournalFields, "title" | "body">) => {
    const found = journalProblems(f);
    setProblems(found);
    return found;
  };

  const titleError =
    checked && problems.title === "required"
      ? t("journals.titleRequired")
      : problems.title === "tooLong"
        ? t("site:profile.journal.titleTooLong", {
            count: title.trim().length,
            max: JOURNAL_TITLE_MAX,
          })
        : null;
  const bodyError =
    problems.body === "tooLong"
      ? t("site:profile.journal.bodyTooLong", { count: body.length, max: JOURNAL_BODY_MAX })
      : null;

  const save = async () => {
    // Once it is saved the page is closing: a press then saves nothing more.
    if (finished.current) return;
    setChecked(true);
    const found = check({ title, body });
    if (found.title || found.body) {
      // Say what is wrong and put the cursor in that field (the field speaks its error): the
      // keyboard and the screen reader both, as the account forms do.
      focusField(found.title ? titleRef : bodyRef);
      return;
    }
    setSaving(true);
    const result = await saveJournal(entry?.id ?? null, { title, body, date }, place.goalId, key);
    setSaving(false);
    if (!result.ok) {
      if (result.failure === "signed_out") return;
      const why = failureMessage(result.failure);
      setFailure(result.failure);
      announceAfterClosing(t(why.key, why.vars));
      // The Agreement waits: it is shown, and once it is accepted the journal is saved.
      if (result.failure === "agreement") {
        page.keepPress();
        afterAgreement(() => void save());
      }
      return;
    }
    finished.current = true;
    // Its goal was deleted while it was written: the entry is in the member's journals.
    const alone = !entry && place.goalId !== null && !result.value.goalId;
    const said = t(alone ? "journals.savedWithoutGoal" : "journals.saved");
    announceAfterClosing(said);
    // The page was left while this was on its way: what is in front stays.
    if (!shown.current) return;
    if (nav.canGoBack()) nav.back();
    else nav.replace(entry ? `${place.base}/${entry.id}` : place.home);
  };

  /**
   * Save, or Try again. The page shows that it is saving (and takes no press) only once it has
   * drawn again: a second press before that (a quick double tap, a key pressed twice) sent the
   * journal twice.
   */
  const pressed = () => {
    if (newPress()) void save();
  };

  const format = (f: Format) => {
    const next = applyFormat(body, selection, f);
    setBody(next.text);
    setSelection(next.selection);
    setForced(next.selection);
    setProblems((p) => ({ ...p, body: null }));
    announce(t("journals.format.added", { name: t(`journals.format.${f}`) }));
    bodyRef.current?.focus();
  };

  const discard = () => {
    useJournals.getState().setDraft(key, null);
    setTitle(base.title);
    setBody(base.body);
    setDate(base.date);
    setSelection({ start: base.body.length, end: base.body.length });
    setProblems(NO_PROBLEMS);
    setChecked(false);
    setFailure(null);
    setRestored(false);
    // Discard goes with its notice.
    page.focusHeading(250);
    announceAfterClosing(t("journals.discarded"));
  };

  const message = failure ? failureMessage(failure) : null;
  const pageTitle = entry
    ? t("site:profile.journal.editEntry")
    : t("site:profile.journal.newEntry");

  return (
    <FormatBarHost active={writing} onFormat={format}>
      <Screen
        header="stack"
        title={pageTitle}
        align="start"
        testID={entry ? "screen-journal-edit" : "screen-journal-new"}
        handle={page}
        headerAction={{
          label: t("site:profile.journal.save"),
          onPress: pressed,
          testID: "journal-save",
          busy: saving,
        }}
      >
        <View style={{ paddingHorizontal: space.gutter, gap: space.gutter }}>
          {restored ? (
            <Notice
              testID="journal-draft-notice"
              text={t("site:profile.journal.draftBack")}
              action={
                <Button
                  variant="quiet"
                  label={t("journals.discard")}
                  hint={t("journals.discard.hint")}
                  disabled={saving}
                  onPress={discard}
                  testID="journal-discard"
                />
              }
            />
          ) : null}
          {message ? (
            <Notice
              testID="journal-failure"
              tone="error"
              text={t(message.key, message.vars)}
              action={
                failure === "unavailable" || failure === "missing" ? undefined : (
                  <Button
                    variant="secondary"
                    label={t("error.retry")}
                    onPress={pressed}
                    busy={saving}
                    testID="journal-retry"
                  />
                )
              }
            />
          ) : null}
          <TextField
            ref={titleRef}
            testID="journal-title"
            label={t("site:profile.journal.title")}
            value={title}
            onChangeText={(v) => {
              setTitle(v);
              if (checked || problems.title) check({ title: v, body });
            }}
            editable={!saving}
            error={titleError}
            liveError={false}
            autoCapitalize="sentences"
            returnKeyType="next"
            onSubmitEditing={() => bodyRef.current?.focus()}
          />
          <DateField
            testID="journal-date"
            label={t("site:facts.date")}
            value={date}
            text={formatDate(date, locale)}
            onChange={setDate}
            disabled={saving}
          />
          <TextField
            ref={bodyRef}
            testID="journal-body"
            label={t("site:profile.journal.body")}
            hint={t("journals.body.hint")}
            value={body}
            onChangeText={(v) => {
              setBody(v);
              if (problems.body) check({ title, body: v });
            }}
            editable={!saving}
            error={bodyError}
            multiline
            minHeight={260}
            textAlignVertical="top"
            autoCapitalize="sentences"
            selection={forced}
            onSelectionChange={(e) => {
              setSelection(e.nativeEvent.selection);
              setForced(undefined);
            }}
            onFocus={() => setWriting(true)}
            onBlur={() => setWriting(false)}
            inputAccessoryViewID={Platform.OS === "ios" ? FORMAT_BAR_ID : undefined}
          />
        </View>
      </Screen>
    </FormatBarHost>
  );
}
