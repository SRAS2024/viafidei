import { useRef, useState, type ComponentRef } from "react";
import { Platform, TextInput, View } from "react-native";

import { announce } from "@/a11y";
import { focusField } from "@/account/forms";
import { DateField } from "@/components/DateField";
import { DraftNotice, NotKeptNotice, useKeptWords } from "@/components/Draft";
import { useOnePress } from "@/components/onePress";
import { Screen, useScreenHandle } from "@/components/Screen";
import { TextField } from "@/components/TextField";
import { useLocale, useT } from "@/i18n";
import { todayHere } from "@/reminders/useToday";
import { useNav } from "@/routes/nav";
import { useClosing } from "@/routes/whenShown";
import { formatDate } from "@/screens/time";
import { findGoal, useGoals } from "@/store/goals";
import { draftToOpen, findJournal, newDraftKey, useJournals } from "@/store/journals";
import { space } from "@/theme/tokens";
import { onto, sameWords } from "@/waiting/compare";
import { useSaving } from "@/waiting/useSaving";
import { WaitsNotice, type Way } from "@/waiting/WaitsNotice";
import { keepDraft, saveAsNew, saveJournal, sendAgain } from "./actions";
import { FORMAT_BAR_ID, FormatBarHost } from "./FormatBar";
import {
  JOURNAL_BODY_MAX,
  JOURNAL_TITLE_MAX,
  JOURNAL_WORDS,
  applyFormat,
  journalProblems,
  type Format,
  type JournalFields,
  type JournalHere,
  type JournalProblems,
  type Selection,
} from "./model";
import type { JournalPlace } from "./paths";
import { saveFailure, savedWords } from "./words";

const NO_PROBLEMS: JournalProblems = { title: null, body: null };

/**
 * The journal's page to write on (1.3, J1), for a new entry (`entry` null) and for a change:
 * Title, Date (today until changed; the calendar sheet) and the text, with the website's six
 * formatting buttons above the keyboard. Save is at the top right. A title is required (the
 * page says so and moves to the field). Saved, it is on this phone and goes to the account, at
 * once or when the internet is back: the page closes either way. One that the account refuses
 * stays in the form, which says why and how to go on: the next Save changes the same entry, and
 * does not make another. What is written and not saved stays on the phone as a draft. `place` is
 * where it was opened (1.4): a new entry opened from a goal is written for that goal.
 */
export function JournalForm({ entry, place }: { entry: JournalHere | null; place: JournalPlace }) {
  const t = useT();
  const locale = useLocale();
  const nav = useNav();
  const page = useScreenHandle();
  const { close } = useClosing();

  // The words there are: what waits here of the entry, else the entry's own.
  const [now] = useState<JournalFields>(() => {
    const own = useJournals.getState().waiting.find((w) => w.id === entry?.id);
    return JOURNAL_WORDS.of(own?.fields ?? entry ?? { title: "", body: "", date: todayHere() });
  });
  // The draft left from last time (the page was left without saving), read once.
  const [{ key, draft }] = useState(() => {
    const own = entry?.id ?? newDraftKey(place.goalId);
    const goalTakes = (id: string) => {
      const goal = findGoal(useGoals.getState(), id);
      return goal !== null && goal.status !== "completed";
    };
    return draftToOpen(useJournals.getState().drafts, own, goalTakes) ?? { key: own, draft: null };
  });
  // Put onto those words: a field that was not changed in the draft follows them.
  const [start] = useState(() =>
    draft
      ? onto({ mine: JOURNAL_WORDS.of(draft), base: draft.opened ?? now }, now)
      : { mine: now, base: now },
  );
  const [restored, setRestored] = useState(!sameWords(start.mine, now));
  const [title, setTitle] = useState(start.mine.title);
  const [body, setBody] = useState(start.mine.body);
  const [date, setDate] = useState(start.mine.date);
  const [problems, setProblems] = useState<JournalProblems>(NO_PROBLEMS);
  const [checked, setChecked] = useState(false);
  const [writing, setWriting] = useState(false);

  const words: JournalFields = { title, body, date };
  const saves = useSaving({
    store: useJournals,
    find: (of) => findJournal(useJournals.getState(), of),
    first: entry?.id ?? null,
    fields: words,
    begun: start.base,
    page,
    reason: (failure) => t(saveFailure(failure)),
    quiet: restored,
    again: sendAgain,
    said: (saved) => savedWords(t, saved, entry ? null : place.goalId),
    done: () =>
      close(() => {
        if (nav.canGoBack()) nav.back();
        else nav.replace(entry ? `${place.base}/${entry.id}` : place.home);
      }),
  });
  const { me, id, opened, startFrom, why, text, unkeptText, refused, doing, save, isSaved } = saves;
  const saving = doing !== null;

  const titleRef = useRef<ComponentRef<typeof TextInput>>(null);
  const bodyRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [selection, setSelection] = useState<Selection>({ start: body.length, end: body.length });
  const [forced, setForced] = useState<Selection | undefined>(undefined);

  const newPress = useOnePress();
  useKeptWords(() => {
    if (isSaved()) return;
    const dirty = id ? !sameWords(words, opened) : Boolean(title.trim() || body.trim());
    keepDraft(me, id ?? key, dirty ? { ...words, opened: id ? opened : null } : null);
  }, [title, body, date]);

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

  /** Whether it can be saved; if not, the field that stops it is focused, and says why. */
  const ready = () => {
    setChecked(true);
    const found = check(words);
    if (found.title || found.body) focusField(found.title ? titleRef : bodyRef);
    return !found.title && !found.body;
  };

  /**
   * One of the buttons that save. The page shows that it is saving (and takes no press) only once
   * it has drawn again: the second half of a double press is asked for here.
   */
  const pressed = (of: string, as = saveJournal) => {
    if (!newPress() || !ready()) return;
    const { goalId } = place;
    void save(of, (form) => as({ ...form, entry, goalId, key: form.id ?? key }));
  };

  /** The account's words are on the journal's page, with what becomes of these. */
  const openAccount = () => {
    if (!newPress()) return;
    if (entry && nav.canGoBack()) nav.back();
    else nav.replace(`${place.base}/${id}`);
  };
  const keepAsNew: Way = {
    of: "keep-as-new",
    label: t("waits.keepAsNew"),
    onPress: () => pressed("keep-as-new", saveAsNew),
  };
  const ways: Partial<Record<NonNullable<typeof why>, Way[]>> = {
    missing: [{ of: "as-new", label: t("waits.asNewJournal"), onPress: () => pressed("as-new") }],
    changed: [keepAsNew, { of: "open-newer", label: t("waits.openNewer"), onPress: openAccount }],
    // Not known to be newer (polish lane data, round 3): the account's words are not called so.
    unsure: [
      keepAsNew,
      { of: "open-account", label: t("waits.openAccount"), onPress: openAccount },
    ],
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
    keepDraft(me, key, null);
    setTitle(now.title);
    setBody(now.body);
    setDate(now.date);
    startFrom(now);
    setSelection({ start: now.body.length, end: now.body.length });
    setProblems(NO_PROBLEMS);
    setChecked(false);
    setRestored(false);
  };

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
          onPress: () => pressed("save"),
          testID: "journal-save",
          busy: saving,
        }}
      >
        <View style={{ paddingHorizontal: space.gutter, gap: space.gutter }}>
          {restored && !refused ? (
            <DraftNotice testID="journal" page={page} disabled={saving} onDiscard={discard} />
          ) : null}
          {unkeptText ? (
            <NotKeptNotice store={useJournals} text={unkeptText} saving={saving} />
          ) : null}
          {why ? (
            <WaitsNotice
              testID="journal"
              why={why}
              text={text}
              ways={ways[why]}
              doing={doing}
              again={() => pressed("retry")}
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
            liveError={false}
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
