import { createRef, useEffect, useRef, useState, type ComponentRef } from "react";
import { Keyboard, Linking, TextInput, View } from "react-native";

import { announce, announceAfterClosing, focusScreenReaderOn, type ViewRef } from "@/a11y";
import { focusField } from "@/account/forms";
import { formOpened } from "@/account/lastWords";
import { nameOf, useMember, useWhileSignedIn } from "@/account/useMember";
import {
  Button,
  Checkbox,
  DraftNotice,
  Focusable,
  FormPanel,
  Notice,
  NotKeptNotice,
  PrivacyNote,
  Screen,
  Text,
  TextField,
  useScreenHandle,
} from "@/components";
import { haptics } from "@/feedback/haptics";
import { useT, type Translate } from "@/i18n";
import { useHasSupportLines } from "@/parish/web/memory";
import { usePageNow } from "@/routes/usePageNow";
import { useSupport } from "@/store/support";
import {
  hasWords,
  MEMBERS_FIELDS,
  NO_WORDS,
  storableSupportText,
  SUPPORT_ADDRESS,
  SUPPORT_FIELDS,
  SUPPORT_LIMITS,
  supportProblems,
  type SupportField,
  type SupportOutcome,
} from "@/support/model";
import { keepSupportWords, sendSupport, stillHere } from "@/support/send";
import { useTheme } from "@/theme";
import { space } from "@/theme/tokens";

/** A field whose return key goes on to the next one. */
const GOES_ON = { returnKeyType: "next", submitBehavior: "submit" } as const;

type Input = ComponentRef<typeof TextInput>;
const formInputs = () => ({
  name: createRef<Input>(),
  email: createRef<Input>(),
  subject: createRef<Input>(),
  message: createRef<Input>(),
});

type Arrived = Exclude<SupportOutcome, { kind: "error" }>;

/** "Your request has reached our support team. …" and its number, when the desk gave one. */
const arrivedWords = (t: Translate, done: Arrived): string[] =>
  done.kind === "queued"
    ? [t("site:support.queued.body")]
    : [
        t("site:support.sent.body"),
        ...(done.number === null ? [] : [t("site:support.sent.number", { number: done.number })]),
      ];

const thankYou = (t: Translate, done: Arrived): string =>
  [`${t("site:support.sent.title")}.`, ...arrivedWords(t, done)].join(" ");

/**
 * Support: a request to Averentium's support desk, as a visitor or as the signed-in member. What
 * is typed stays on the phone until the website has it (src/store/support.ts), whatever page is
 * opened meanwhile and however sending it ends.
 */
export default function SupportScreen() {
  const t = useT();
  const { minTarget } = useTheme();
  const page = useScreenHandle();
  const pageNow = usePageNow();
  const user = useMember();
  const me = user?.id ?? null;
  const typed = useSupport((s) => (s.owner === me ? s.typed : NO_WORDS));
  const drawn = useWhileSignedIn(typed);
  const words = user ? drawn : typed;
  const asked = user ? MEMBERS_FIELDS : SUPPORT_FIELDS;

  // Left from last time: closed without sending, or sent without an answer.
  const [restored, setRestored] = useState(() => hasWords(words));
  const [checked, setChecked] = useState(false);
  /** The field the website found wrong, until it is written in again. */
  const [refused, setRefused] = useState<SupportField | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Arrived | null>(null);
  // 1.5: the times My Parish's website could not be shown, when the app has noted any. 1.5 review
  // (owner, PARISH-3): offered to a signed-in member only, and sent only when they tick the box.
  const parishTimesOffered = useHasSupportLines() && user !== null;
  const [parishTimes, setParishTimes] = useState(false);
  const [inputs] = useState(formInputs);
  /** The field to put the cursor in, once the page is drawn as it then is. */
  const [cursor, setCursor] = useState<{ in: SupportField } | null>(null);
  // One request at a time: a second press before the page is drawn again sends nothing more.
  const sending = useRef(false);

  const doneRef = useRef<ViewRef>(null);

  // While it is open, words that wait on the member's shelf do not come in under their hands.
  useEffect(() => formOpened(() => undefined), []);

  // The form goes, and the button that was pressed with it: the screen reader is put on what
  // stands in its place, and reads it.
  useEffect(() => (done ? focusScreenReaderOn(doneRef, 350) : undefined), [done]);
  useEffect(() => {
    if (cursor) focusField(inputs[cursor.in]);
  }, [cursor, inputs]);

  const write = (field: SupportField) => (text: string) => {
    if (refused === field) setRefused(null);
    keepSupportWords(me, { [field]: text });
  };

  const problems = checked ? supportProblems(words, asked) : {};
  const errorOf = (field: SupportField): string | null => {
    if (problems[field] === "tooLong") {
      return t("error.tooLong", {
        count: storableSupportText(words[field]).length,
        max: SUPPORT_LIMITS[field],
      });
    }
    return problems[field] || refused === field ? t(`site:support.error.${field}`) : null;
  };

  const send = async () => {
    if (sending.current) return;
    setFailure(null);
    setRefused(null);
    setChecked(true);
    const found = supportProblems(words, asked);
    const wrong = asked.find((field) => found[field]);
    if (wrong) {
      haptics.error();
      return setCursor({ in: wrong });
    }
    Keyboard.dismiss();
    sending.current = true;
    setBusy(true);
    announce(t("site:support.sending"));
    // A member writes as their account, by the login that goes with it. The name and the address
    // go too: should the server have ended that login meanwhile, the request still arrives and
    // the answer still finds them, instead of asking for a name that has no field here.
    const outcome = await sendSupport(
      me,
      user
        ? { ...words, name: nameOf(user).slice(0, SUPPORT_LIMITS.name), email: user.email }
        : words,
      { parishTimes: parishTimesOffered && parishTimes },
    );
    sending.current = false;
    setBusy(false);
    const inFront = pageNow() === "open" && stillHere(me);
    // Over another page: that one is named first.
    const tell = inFront ? announce : announceAfterClosing;
    if (outcome.kind === "error") {
      haptics.error();
      const field = asked.find((f) => f === outcome.field);
      if (field) {
        setRefused(field);
        if (inFront) setCursor({ in: field });
        else tell(t(outcome.key));
        return;
      }
      // A name or an address of the account's that the website refuses has no field here.
      const text = t(outcome.field ? "site:support.error.server" : outcome.key);
      setFailure(text);
      tell(text);
      return;
    }
    haptics.success();
    setChecked(false);
    setRestored(false);
    setDone(outcome);
    if (!inFront) tell(thankYou(t, outcome));
  };

  const discard = () => {
    keepSupportWords(me, NO_WORDS);
    setRestored(false);
    setChecked(false);
    setRefused(null);
    setFailure(null);
  };

  const field = (which: SupportField) => ({
    ref: inputs[which],
    testID: `support-${which}`,
    label: t(`site:support.${which}`),
    value: words[which],
    onChangeText: write(which),
    editable: !busy,
    error: errorOf(which),
    liveError: false,
  });

  return (
    <Screen
      header="stack"
      title={t("site:support.title")}
      lede={t("site:support.lede")}
      testID="screen-support"
      handle={page}
    >
      <View style={{ paddingHorizontal: space.gutter, gap: space.close }}>
        {done ? (
          <View style={{ gap: space.close }}>
            <View
              ref={doneRef}
              accessible
              accessibilityLabel={thankYou(t, done)}
              testID="support-done"
              style={{ gap: space.close }}
            >
              <Text variant="subsection">{t("site:support.sent.title")}</Text>
              {arrivedWords(t, done).map((text) => (
                <Text key={text} variant="body">
                  {text}
                </Text>
              ))}
            </View>
            <Button
              variant="secondary"
              label={t("site:support.another")}
              testID="support-another"
              onPress={() => {
                setDone(null);
                setCursor({ in: asked[0]! });
              }}
            />
          </View>
        ) : (
          <FormPanel inset={false}>
            {restored ? (
              <DraftNotice
                testID="support"
                text="support.draftBack"
                page={page}
                disabled={busy}
                onDiscard={discard}
              />
            ) : null}
            <NotKeptNotice store={useSupport} text="support.notKept" />
            {user ? (
              <Text variant="note" tone="soft">
                {t("site:support.fromAccount")}
              </Text>
            ) : (
              <>
                <TextField
                  {...field("name")}
                  {...GOES_ON}
                  onSubmitEditing={() => inputs.email.current?.focus()}
                  autoCapitalize="words"
                  autoComplete="name"
                />
                <TextField
                  {...field("email")}
                  {...GOES_ON}
                  onSubmitEditing={() => inputs.subject.current?.focus()}
                  autoCapitalize="none"
                  autoComplete="email"
                  autoCorrect={false}
                  keyboardType="email-address"
                />
              </>
            )}
            <TextField
              {...field("subject")}
              {...GOES_ON}
              onSubmitEditing={() => inputs.message.current?.focus()}
            />
            <TextField {...field("message")} multiline textAlignVertical="top" />
            {parishTimesOffered ? (
              <Checkbox
                testID="support-parish-times"
                label={t("support.parishTimes")}
                checked={parishTimes}
                disabled={busy}
                onChange={setParishTimes}
              />
            ) : null}
            <PrivacyNote
              testID="support-privacy"
              before={t("site:support.privacy.before")}
              link={t("site:support.privacy.link")}
              after={t("site:support.privacy.after")}
            />
            {failure ? <Notice tone="error" text={failure} testID="support-error" /> : null}
            <Button
              label={t("site:support.submit")}
              busy={busy}
              testID="support-submit"
              onPress={() => void send()}
            />
            <Focusable
              accessibilityRole="link"
              accessibilityLabel={`${t("site:support.emailInstead")} ${SUPPORT_ADDRESS}`}
              onPress={() =>
                void Linking.openURL(
                  `mailto:${SUPPORT_ADDRESS}?subject=${encodeURIComponent("Via Fidei: ")}`,
                ).catch(() => undefined)
              }
              style={{ minHeight: minTarget, justifyContent: "center" }}
            >
              <Text
                variant="meta"
                tone="link"
                style={{ textDecorationLine: "underline", textAlign: "center" }}
              >
                {`${t("site:support.emailInstead")} ${SUPPORT_ADDRESS}`}
              </Text>
            </Focusable>
          </FormPanel>
        )}
      </View>
    </Screen>
  );
}
