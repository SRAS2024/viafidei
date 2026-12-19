import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import { Keyboard, TextInput, View } from "react-native";

import { announceAfterClosing, focusScreenReaderOn, type ViewRef } from "@/a11y";
import { consentFor, locale, signIn, signUp } from "@/account";
import { emailAddress } from "@/account/email";
import { focusField, nameProblem, newPasswordProblem, PASSWORD_RULES } from "@/account/forms";
import { AGE_ADULT, AGE_MIN, accountErrorText } from "@/account/messages";
import { carryEmail, useCarriedEmail } from "@/account/typedEmail";
import { getAccountApi } from "@/api";
import type { AgreementDoc } from "@/api/account";
import { ApiError, refusedField } from "@/api/errors";
import {
  BirthDateField,
  Button,
  Checkbox,
  FormPanel,
  Notice,
  Screen,
  TextActions,
  TextField,
  type BirthDate,
} from "@/components";
import { TermsCheck } from "@/components/TermsCheck";
import { haptics } from "@/feedback/haptics";
import { useT, type MessageKey } from "@/i18n";
import { offlineNow } from "@/offline/network";
import { useAccountHeader } from "@/onboarding/gate";
import { holdCodePage } from "@/onboarding/heldLink";
import { todayHere } from "@/reminders/useToday";
import { useNav } from "@/routes/nav";
import { useOnceLinkIsLeft, usePageNow } from "@/routes/usePageNow";
import { monthOf } from "@/screens/time";
import { space } from "@/theme/tokens";

/**
 * Where an earlier build kept the time of an under-13 answer. Nothing about the age is
 * stored any more (owner, 2026-12-04): the old value is removed when the screen opens.
 */
export const LEGACY_AGE_REFUSED_KEY = "vf.ageRefusedAt";

/**
 * Pure and tested: the age of a person born in `month`/`year` today, as the shared contract
 * counts it (a birthday in the current month counts as not yet reached), or null when the
 * answer is not a month 1-12 and a four-digit year from 1900 to this year.
 */
export function ageFrom(
  month: string | number | null,
  year: string | number | null,
  now = new Date(),
): number | null {
  const m = Number(month);
  const y = Number(year);
  if (month === null || year === null || month === "" || year === "") return null;
  if (!Number.isInteger(m) || m < 1 || m > 12) return null;
  const today = monthOf(todayHere(now));
  if (!Number.isInteger(y) || y < 1900 || y > today.y) return null;
  const age = today.y - y - (m > today.m ? 1 : 0);
  return age < 0 ? null : age;
}

type Token = { token: string; notBefore: string };

/** The server refuses a registration token sooner than 3 seconds after it was issued. */
const TOKEN_SETTLES_MS = 3250;

/**
 * The refusals that the server gives before it spends the registration token (its register
 * route): the same token goes with the corrected answer, so nothing is waited for again.
 */
const TOKEN_STILL_GOOD = new Set([
  "birth_date_required",
  "age_too_young",
  "parent_consent_required",
  "agreement_required",
  "agreement_outdated",
  "placeholder_name",
  "weak_password",
]);
/** The refusals of the token itself: the form is right, so another token is sent with it once. */
const TOKEN_REFUSED = new Set([
  "too_fast",
  "registration_token_invalid",
  "registration_token_used",
]);

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * The age the form counts with. A wheel moved to a month alone stands on this year: that is no
 * answer yet (nobody born this year signs up). Every other answer is counted as the shared
 * contract counts it.
 */
function ageOf(birth: BirthDate | null): number | null {
  if (!birth || birth.year >= monthOf(todayHere()).y) return null;
  return ageFrom(birth.month, birth.year);
}
/** 13 to 17: a parent or guardian must agree too. */
const isYoung = (age: number | null) => age !== null && age >= AGE_MIN && age < AGE_ADULT;

/** What can be refused, in the order of the page. */
type Field =
  "first" | "last" | "email" | "password" | "password2" | "birth" | "guardian" | "agreement";

/** What the server could not take although this page let it through (its 400 names the field). */
const NOT_TAKEN: Record<string, { which: Field; says: MessageKey }> = {
  firstName: { which: "first", says: "account.error.placeholderName" },
  lastName: { which: "last", says: "account.error.placeholderName" },
  email: { which: "email", says: "site:auth.forgot.invalidAddress" },
  password: { which: "password", says: "site:auth.weakPassword" },
};

/**
 * Create an account (1.4, design D7): one page. The details, the month and year of birth (sent
 * with the request, never stored or logged), the one agreement control, Create account. Under
 * 13: no account. 13 to 17: a parent or guardian agrees (one more box, ticked by the member).
 *
 * What is refused, here or by the server, takes the screen reader and says why with its own
 * name; nothing that was typed is ever lost, and the way on is always the same button.
 */
export default function SignUpScreen() {
  const t = useT();
  // Signed out: a page of the landing (Back); inside the app: the 1.1 modal (Close).
  const header = useAccountHeader();
  const router = useNav();
  const carried = useCarriedEmail();
  const [f, setF] = useState({ first: "", last: "", email: carried, pw: "", pw2: "" });
  const [birth, setBirth] = useState<BirthDate | null>(null);
  const [show, setShow] = useState(false);
  const [guardian, setGuardian] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  // The one answer to correct, and what could not be done for another reason (offline, …).
  const [bad, setBad] = useState<{ which: Field; text: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Only for this visit of the screen: nothing about the age is kept.
  const [refused, setRefused] = useState(false);
  // The server counted 13 to 17 where this phone's date did not (a month's edge).
  const [guardianAsked, setGuardianAsked] = useState(false);

  const firstRef = useRef<ComponentRef<typeof TextInput>>(null);
  const lastRef = useRef<ComponentRef<typeof TextInput>>(null);
  const emailRef = useRef<ComponentRef<typeof TextInput>>(null);
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);
  const password2Ref = useRef<ComponentRef<typeof TextInput>>(null);
  const birthRef = useRef<ViewRef>(null);
  const guardianRef = useRef<ViewRef>(null);
  const agreementRef = useRef<ViewRef>(null);
  const refusedRef = useRef<ViewRef>(null);

  const token = useRef<Promise<Token> | null>(null);
  // A second press while the first is on its way does nothing (a press can come before the
  // button is drawn busy), and none does once the account is made and the page is going.
  const working = useRef(false);
  const leaving = useRef(false);
  // The text the server has just said is no longer the current one (its sha256).
  const outdated = useRef<string | null>(null);
  // A request went out and no answer came back: the account may have been made.
  const maybeMade = useRef(false);
  const pageNow = usePageNow();
  const onceLinkIsLeft = useOnceLinkIsLeft();

  const askToken = (): Promise<Token> => {
    const asked = getAccountApi()
      .registrationToken()
      .then((tok) => {
        if (!tok?.token) throw new ApiError("server_error", 500);
        return tok;
      });
    token.current = asked;
    // Looked at when the form is sent.
    asked.catch(() => undefined);
    return asked;
  };
  useEffect(() => {
    void askToken();
    // The text the box names, as it is now, is on this device by the time it is read or agreed
    // to (the app may have been open since before its last change).
    void getAccountApi().agreementCheck(locale(), true);
    void AsyncStorage.removeItem(LEGACY_AGE_REFUSED_KEY).catch(() => undefined);
  }, []);

  /** A token the server takes: the one asked for when the page opened, or another. */
  const readyToken = async (): Promise<Token> => {
    const tok = await (token.current ?? askToken()).catch(() => askToken());
    const early = Date.parse(tok.notBefore) - Date.now();
    if (early > 0) await wait(Math.min(early + 250, 5000));
    return tok;
  };

  const age = ageOf(birth);
  const young = isYoung(age);
  const minor = young || guardianAsked;

  // The parent's note and box appear under the field just answered: said once the cursor is
  // back on it, so a screen reader knows there is one more thing to do.
  useEffect(() => {
    if (!young) return undefined;
    return announceAfterClosing(t("site:auth.age.parentNeeded", { adult: AGE_ADULT }), 1200);
  }, [young, t]);

  // Under 13: the form leaves; the screen reader is put on what replaced it.
  useEffect(() => {
    if (!refused || pageNow() !== "open") return undefined;
    Keyboard.dismiss();
    return focusScreenReaderOn(refusedRef, 350);
  }, [refused, pageNow]);
  const tooYoung = () => {
    setRefused(true);
    if (pageNow() !== "open") announceAfterClosing(t("account.age.tooYoung", { min: AGE_MIN }));
  };

  /**
   * What is refused takes the cursor and says why with its own name (each field, the birth
   * field and the boxes speak their `error`), so nothing is announced besides; only when the
   * person has gone on to another page meanwhile, once that is named, and the cursor stays there.
   */
  const refuse = (which: Field, text: string) => {
    haptics.error();
    setBad({ which, text });
    if (pageNow() !== "open") return void announceAfterClosing(text);
    switch (which) {
      case "first":
        return focusField(firstRef);
      case "last":
        return focusField(lastRef);
      case "email":
        return focusField(emailRef);
      case "password":
        return focusField(passwordRef);
      case "password2":
        return focusField(password2Ref);
      default:
        Keyboard.dismiss();
        focusScreenReaderOn(
          which === "birth" ? birthRef : which === "guardian" ? guardianRef : agreementRef,
        );
    }
  };
  /** What stops the form as a whole is said where it is drawn, above the button. */
  const fail = (text: string) => {
    haptics.error();
    if (pageNow() === "gone") announceAfterClosing(text);
    else setError(text);
  };
  const badOf = (which: Field) => (bad?.which === which ? bad.text : null);
  const corrected = (which: Field) => setBad((b) => (b?.which === which ? null : b));
  const type = (k: keyof typeof f, which: Field) => (v: string) => {
    setF((x) => ({ ...x, [k]: v }));
    corrected(which);
  };

  /** The first thing on the page that is missing or wrong, if any. */
  const missing = (): [Field, string] | null => {
    const first = nameProblem(t, f.first, "account.error.placeholderName");
    if (first) return ["first", first];
    const last = nameProblem(t, f.last, "account.error.placeholderName");
    if (last) return ["last", last];
    if (!emailAddress(f.email)) return ["email", t("site:auth.forgot.invalidAddress")];
    const password = newPasswordProblem(t, f.pw);
    if (password) return ["password", password];
    if (f.pw !== f.pw2) return ["password2", t("site:auth.mismatch")];
    if (age === null) return ["birth", t("account.age.invalid")];
    // Nothing more is asked of someone who cannot have an account.
    if (age < AGE_MIN) return null;
    if (minor && !guardian) return ["guardian", t("site:auth.age.parentMissing")];
    if (!agreed) return ["agreement", t("account.checkThisBox")];
    return null;
  };

  const submit = async () => {
    if (working.current) return;
    setError(null);
    setBad(null);
    const first = missing();
    if (first) return refuse(...first);
    if (age !== null && age < AGE_MIN) return tooYoung();
    working.current = true;
    setBusy(true);
    Keyboard.dismiss();
    try {
      await create();
    } finally {
      if (!leaving.current) {
        working.current = false;
        setBusy(false);
      }
    }
  };

  /**
   * Makes the account with the text this phone has now. Never without one: the server would
   * refuse it, and rightly. After the server has refused a text, the new one is loaded first
   * and the box emptied: the member agrees to it, never we for them.
   */
  const create = async (): Promise<void> => {
    const { doc } = await getAccountApi().agreementCheck(locale(), outdated.current !== null);
    // Round 4, round 2: "Check your connection" only while the phone is offline; online, the
    // Terms could not be had from Via Fidei (no answer, or a fault of the website).
    const unreachable = offlineNow()
      ? "account.agreementUnreachable"
      : "noAnswer.agreementUnreachable";
    if (!doc || doc.sha256 === outdated.current) return fail(t(unreachable));
    if (outdated.current !== null) {
      outdated.current = null;
      setAgreed(false);
      return refuse("agreement", t("account.agreementChanged"));
    }
    try {
      await send(doc);
    } catch (e) {
      await answer(e, doc);
    }
  };

  const send = async (doc: AgreementDoc, again = false): Promise<void> => {
    if (!birth) return;
    const tok = await readyToken();
    let made: Awaited<ReturnType<typeof signUp>>;
    try {
      made = await signUp({
        email: f.email,
        password: f.pw,
        firstName: f.first.trim(),
        lastName: f.last.trim(),
        registrationToken: tok.token,
        agreement: consentFor(doc),
        birth: { month: birth.month, year: birth.year, parentConsent: minor && guardian },
      });
    } catch (e) {
      const reason = e instanceof ApiError ? e.reason : undefined;
      if (!(e instanceof ApiError) || e.code === "offline" || e.status >= 500) {
        maybeMade.current = true;
      }
      // It reads the whole form before it spends the token: one it could not take goes again
      // with the same token.
      const unread = e instanceof ApiError && e.status === 400 && !reason;
      if (!unread && !TOKEN_STILL_GOOD.has(reason ?? "")) void askToken();
      if (again || !TOKEN_REFUSED.has(reason ?? "")) throw e;
      // The new token is settled by this phone's own count, whatever its clock says.
      await token.current;
      await wait(TOKEN_SETTLES_MS);
      return send(doc, true);
    }
    entered(made.verificationEmailSent);
  };

  /**
   * Back to the landing, which opens its doors and says the welcome, as after a login (1.2), also
   * from a page opened over this one meanwhile. Then the verification email's code opens over the
   * tabs: never required ("Not now" goes on; Profile settings keeps the page).
   */
  const entered = (emailSent: boolean | null) => {
    leaving.current = true;
    holdCodePage(emailSent);
    onceLinkIsLeft(() => router.dismissTo("/landing"));
  };

  /** What the server (or the connection) answered instead of an account. */
  const answer = async (e: unknown, doc: AgreementDoc): Promise<void> => {
    const reason = e instanceof ApiError ? e.reason : undefined;
    switch (reason) {
      case "agreement_required":
      case "agreement_outdated":
        outdated.current = doc.sha256;
        return create();
      // The server's age answers (the shared contract), in the member's words.
      case "age_too_young":
        return tooYoung();
      case "birth_date_required":
        return refuse("birth", t("account.age.invalid"));
      case "parent_consent_required":
        setGuardianAsked(true);
        setGuardian(false);
        return refuse("guardian", t("site:auth.age.parentMissing"));
      case "placeholder_name":
        return refuse("first", accountErrorText(t, e));
      case "weak_password":
        return refuse("password", accountErrorText(t, e));
      case "email_taken":
        if (maybeMade.current && (await openMade())) return;
        return refuse("email", accountErrorText(t, e));
      default: {
        const field = refusedField(e, NOT_TAKEN);
        return field ? refuse(field.which, t(field.says)) : fail(accountErrorText(t, e));
      }
    }
  };

  /**
   * An earlier try had no answer, and now the address has an account: if this password opens
   * it, it is the account that try made, and the member goes in.
   */
  const openMade = async (): Promise<boolean> => {
    try {
      const { agreement } = await signIn(f.email, f.pw);
      if (!agreement) entered(null);
      else {
        leaving.current = true;
        if (pageNow() === "open") router.replace("/account/agreement");
        else onceLinkIsLeft(() => router.dismissTo("/landing"));
      }
      return true;
    } catch {
      // Someone else's account, or an older one with another password: the address is taken.
      return false;
    }
  };

  if (refused) {
    const text = t("account.age.tooYoung", { min: AGE_MIN });
    return (
      <Screen
        header={header}
        title={t("site:auth.register")}
        testID="screen-sign-up"
        offline="connect"
      >
        <View style={{ paddingHorizontal: space.gutter }}>
          <View ref={refusedRef} accessible accessibilityLabel={text} testID="sign-up-under13">
            <Notice text={text} />
          </View>
        </View>
      </Screen>
    );
  }

  return (
    <Screen
      header={header}
      title={t("site:auth.register")}
      testID="screen-sign-up"
      offline="connect"
    >
      {/* The website's register form on its card; Show password on the password's line. */}
      <FormPanel>
        <TextField
          ref={firstRef}
          testID="sign-up-first"
          label={t("site:auth.firstName")}
          value={f.first}
          onChangeText={type("first", "first")}
          error={badOf("first")}
          liveError={false}
          autoComplete="given-name"
          textContentType="givenName"
          autoCapitalize="words"
          returnKeyType="next"
          onSubmitEditing={() => lastRef.current?.focus()}
        />
        <TextField
          ref={lastRef}
          testID="sign-up-last"
          label={t("site:auth.lastName")}
          value={f.last}
          onChangeText={type("last", "last")}
          error={badOf("last")}
          liveError={false}
          autoComplete="family-name"
          textContentType="familyName"
          autoCapitalize="words"
          returnKeyType="next"
          onSubmitEditing={() => emailRef.current?.focus()}
        />
        <TextField
          ref={emailRef}
          testID="sign-up-email"
          label={t("site:auth.email")}
          value={f.email}
          onChangeText={type("email", "email")}
          error={badOf("email")}
          liveError={false}
          autoComplete="email"
          keyboardType="email-address"
          textContentType="username"
          returnKeyType="next"
          onSubmitEditing={() => passwordRef.current?.focus()}
        />
        <TextField
          ref={passwordRef}
          testID="sign-up-password"
          label={t("site:auth.password")}
          hint={t("site:auth.passwordRequirements")}
          value={f.pw}
          onChangeText={type("pw", "password")}
          error={badOf("password")}
          liveError={false}
          secureTextEntry={!show}
          autoComplete="new-password"
          textContentType="newPassword"
          passwordRules={PASSWORD_RULES}
          returnKeyType="next"
          onSubmitEditing={() => password2Ref.current?.focus()}
          labelAction={
            <Button
              variant="quiet"
              label={show ? t("site:auth.hidePassword") : t("site:auth.showPassword")}
              onPress={() => setShow((v) => !v)}
              testID="sign-up-show"
            />
          }
        />
        <TextField
          ref={password2Ref}
          testID="sign-up-password2"
          label={t("site:auth.passwordConfirm")}
          value={f.pw2}
          onChangeText={type("pw2", "password2")}
          error={badOf("password2")}
          liveError={false}
          secureTextEntry={!show}
          autoComplete="new-password"
          textContentType="newPassword"
          passwordRules={PASSWORD_RULES}
          returnKeyType="done"
        />
        <BirthDateField
          ref={birthRef}
          testID="sign-up-birth"
          value={birth}
          error={badOf("birth")}
          onChange={(v) => {
            setBirth(v);
            // Another answer is counted afresh, here and by the server: the parent's box goes,
            // unticked, when it is not asked for any more.
            setGuardianAsked(false);
            if (!isYoung(ageOf(v))) setGuardian(false);
            corrected("birth");
            corrected("guardian");
          }}
        />
        {minor ? (
          <>
            <Notice
              text={t("site:auth.age.parentNeeded", { adult: AGE_ADULT })}
              testID="guardian-note"
            />
            <Checkbox
              ref={guardianRef}
              testID="check-guardian"
              label={t("site:auth.age.parentConsent")}
              checked={guardian}
              error={badOf("guardian")}
              onChange={(v) => {
                setGuardian(v);
                corrected("guardian");
              }}
            />
          </>
        ) : null}
        <TermsCheck
          ref={agreementRef}
          checked={agreed}
          busy={busy}
          error={badOf("agreement")}
          onChange={(v) => {
            setAgreed(v);
            corrected("agreement");
          }}
        />
        {error ? <Notice live="anywhere" tone="error" text={error} testID="sign-up-error" /> : null}
        <Button
          label={t("site:auth.submitRegister")}
          busy={busy}
          testID="sign-up-submit"
          onPress={() => void submit()}
        />
        <TextActions>
          <Button
            variant="quiet"
            label={t("site:auth.toLogin")}
            testID="sign-up-to-login"
            onPress={() => {
              carryEmail(f.email);
              router.replace("/account/sign-in");
            }}
          />
        </TextActions>
      </FormPanel>
    </Screen>
  );
}
