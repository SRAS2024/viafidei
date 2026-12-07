import { useEffect, useRef, useState, type ComponentRef } from "react";
import { Platform, TextInput, View } from "react-native";

import { announce, announceAfterClosing } from "@/a11y";
import { focusField } from "@/account/forms";
import type { JournalFailure } from "@/api/journal";
import { Button } from "@/components/Button";
import { Focusable } from "@/components/Focusable";
import { FieldLabel } from "@/components/Eyebrow";
import { Icon } from "@/components/Icon";
import { Notice } from "@/components/Notice";
import { Screen } from "@/components/Screen";
import { TextField } from "@/components/TextField";
import { Text } from "@/components/Text";
import { DatePicker } from "@/components/DatePicker";
import { useLocale, useT } from "@/i18n";
import { useNav } from "@/routes/nav";
import { formatDate } from "@/screens/time";
import { useAccount } from "@/store/account";
import { NEW_DRAFT, useJournals } from "@/store/journals";
import { useTheme } from "@/theme";
import { border, siteRadius, space } from "@/theme/tokens";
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

const NO_PROBLEMS: JournalProblems = { title: null, body: null };

/** How long typing rests before the draft is written to the phone. */
const DRAFT_DELAY_MS = 600;

/** Where a finished or abandoned editor goes back to. */
export const JOURNALS_PATH = "/saved/journals";

/**
 * The journal's page to write on (1.3, J1), for a new entry (`entry` null) and for a change:
 * Title, Date (today until changed; the calendar sheet) and the text, with the website's six
 * formatting buttons above the keyboard. Save is at the top right. A title is required (the
 * page says so and moves to the field). What is written is kept on the phone as a draft until
 * the server has it: a save that fails says why, keeps every word, and offers Try again.
 */
export function JournalForm({ entry }: { entry: JournalEntry | null }) {
  const t = useT();
  const locale = useLocale();
  const nav = useNav();
  const { colors, minTarget } = useTheme();
  const key = entry?.id ?? NEW_DRAFT;

  // The entry as it was when the page opened: what Discard returns to and what "changed" means.
  const [base] = useState<JournalFields>(() =>
    entry
      ? { title: entry.title, body: entry.body, date: entry.date }
      : { title: "", body: "", date: todayDate() },
  );
  // The draft left from last time (a failed save, or leaving without saving), read once.
  const [draft] = useState(() => useJournals.getState().drafts[key] ?? null);
  const [restored, setRestored] = useState(Boolean(draft));
  const [title, setTitle] = useState(draft?.title ?? base.title);
  const [body, setBody] = useState(draft?.body ?? base.body);
  const [date, setDate] = useState(draft?.date ?? base.date);
  const [failure, setFailure] = useState<JournalFailure | null>(draft?.failed ? "offline" : null);
  const [problems, setProblems] = useState<JournalProblems>(NO_PROBLEMS);
  const [checked, setChecked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [picking, setPicking] = useState(false);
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
  const finished = useRef(false);
  const sending = useRef(false);
  const dirtyOf = (f: JournalFields) =>
    entry
      ? f.title !== base.title || f.body !== base.body || f.date !== base.date
      : Boolean(f.title.trim() || f.body.trim());
  useEffect(() => {
    const id = setTimeout(() => {
      if (finished.current) return;
      const f = latest.current;
      const current = useJournals.getState().drafts[key];
      keepDraft(me, key, dirtyOf(f) ? { ...f, failed: current?.failed ?? false } : null);
    }, DRAFT_DELAY_MS);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, body, date]);
  useEffect(
    () => () => {
      if (finished.current) return;
      const f = latest.current;
      const current = useJournals.getState().drafts[key];
      keepDraft(me, key, dirtyOf(f) ? { ...f, failed: current?.failed ?? false } : null);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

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
    // One save at a time, and none once saved: `saving` is the page as last drawn, so a second
    // press before it draws again (a quick double tap, a key pressed twice) still read false
    // and sent the journal twice. The ref is current the moment the first press takes it.
    if (sending.current || finished.current) return;
    setFailure(null);
    setChecked(true);
    const found = check({ title, body });
    if (found.title || found.body) {
      // Say what is wrong and put the cursor in that field (the field speaks its error): the
      // keyboard and the screen reader both, as the account forms do.
      focusField(found.title ? titleRef : bodyRef);
      return;
    }
    sending.current = true;
    setSaving(true);
    const result = await saveJournal(entry?.id ?? null, { title, body, date }).finally(() => {
      sending.current = false;
    });
    setSaving(false);
    if (!result.ok) {
      setFailure(result.failure);
      return;
    }
    finished.current = true;
    announceAfterClosing(t("journals.saved"));
    if (nav.canGoBack()) nav.back();
    else nav.replace(JOURNALS_PATH);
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
    announce(t("journals.discarded"));
  };

  const spokenDate = formatDate(date, locale);
  const message = failure ? failureMessage(failure) : null;
  const pageTitle = entry
    ? t("site:profile.journal.editEntry")
    : t("site:profile.journal.newEntry");

  return (
    <FormatBarHost active={writing} onFormat={format}>
      {(barHeight) => (
        <Screen
          header="stack"
          title={pageTitle}
          align="start"
          testID={entry ? "screen-journal-edit" : "screen-journal-new"}
          headerAction={{
            label: t("site:profile.journal.save"),
            onPress: () => void save(),
            testID: "journal-save",
          }}
          footer={barHeight ? <View style={{ height: barHeight }} /> : undefined}
        >
          <View style={{ paddingHorizontal: space.gutter, gap: space.gutter }}>
            {restored ? (
              <Notice
                testID="journal-draft-notice"
                text={t("site:profile.journal.draftBack")}
                live
                action={
                  <Button
                    variant="quiet"
                    label={t("journals.discard")}
                    hint={t("journals.discard.hint")}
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
                live
                text={t(message.key, message.vars)}
                action={
                  failure === "unavailable" || failure === "missing" ? undefined : (
                    <Button
                      variant="secondary"
                      label={t("error.retry")}
                      onPress={() => void save()}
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
              error={titleError}
              liveError={false}
              autoCapitalize="sentences"
              returnKeyType="next"
              onSubmitEditing={() => bodyRef.current?.focus()}
            />
            <View style={{ gap: space.hair + 2 }}>
              <FieldLabel>{t("site:facts.date")}</FieldLabel>
              <Focusable
                testID="journal-date"
                accessibilityRole="button"
                accessibilityLabel={t("site:facts.date")}
                accessibilityValue={{ text: spokenDate }}
                accessibilityHint={t("journals.date.hint")}
                onPress={() => setPicking(true)}
                style={({ pressed }) => ({
                  minHeight: minTarget,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: space.close,
                  paddingHorizontal: space.close + 2,
                  paddingVertical: space.tight,
                  borderRadius: siteRadius.control,
                  borderWidth: border.hairline,
                  borderColor: colors.ruleControl,
                  backgroundColor: pressed ? colors.surfacePressed : colors.surfaceInput,
                })}
              >
                <Text variant="input" style={{ flexShrink: 1 }}>
                  {spokenDate}
                </Text>
                <Icon name="calendar" size={22} color={colors.ink} />
              </Focusable>
            </View>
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
          <DatePicker
            key={date}
            visible={picking}
            value={date}
            onChange={(d) => setDate(d)}
            onClose={() => setPicking(false)}
          />
        </Screen>
      )}
    </FormatBarHost>
  );
}
