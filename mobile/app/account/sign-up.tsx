import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";

import { announce, focusScreenReaderOn, type ViewRef } from "@/a11y";
import { consentFor, signUp } from "@/account";
import { AGE_ADULT, AGE_MIN, accountErrorText } from "@/account/messages";
import { getAccountApi } from "@/api";
import type { AgreementDoc } from "@/api/account";
import { ApiError } from "@/api/errors";
import {
  BirthMonthYear,
  Button,
  Checkbox,
  FormPanel,
  Notice,
  PrivacyNote,
  Screen,
  TextActions,
  TextField,
} from "@/components";
import { strongPassword } from "@/account/forms";
import { useT } from "@/i18n";
import { useAccountHeader } from "@/onboarding/gate";
import { holdLink } from "@/onboarding/heldLink";
import { useNav } from "@/routes/nav";
import { AgreementBlock, useAgreementDoc, type AgreementChecks } from "@/screens/AgreementBlock";
import { space } from "@/theme/tokens";

/**
 * Where an earlier build kept the time of an under-13 answer. Nothing about the age is
 * stored any more (owner, 2026-12-04): the old value is removed when the screen opens.
 */
export const LEGACY_AGE_REFUSED_KEY = "vf.ageRefusedAt";
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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
  if (!Number.isInteger(y) || y < 1900 || y > now.getFullYear()) return null;
  const age = now.getFullYear() - y - (m >= now.getMonth() + 1 ? 1 : 0);
  return age < 0 ? null : age;
}

/** The website's password rule (src/account/forms.ts), kept here for the sign-up's tests. */
export { strongPassword };

type Token = { token: string; notBefore: string };

/** The server refuses a registration token sooner than 3 seconds after it was issued. */
function waitUntil(notBefore: string): Promise<void> {
  const wait = Date.parse(notBefore) - Date.now();
  return wait > 0
    ? new Promise((r) => setTimeout(r, Math.min(wait + 250, 5000)))
    : Promise.resolve();
}

const NO_CHECKS: AgreementChecks = { agreement: false, faith: false, guardian: false };

/**
 * Create an account: details, the month and year of birth (sent with the request, never
 * stored or logged), then, once the live API serves it, the Via Fidei Agreement (clickwrap)
 * before the account is made. Under 13: no account. 13 to 17: a parent or guardian agrees
 * (one more box, ticked by the member). The server's own age answers are shown and spoken.
 */
/** The code page that follows a new account, once the tabs show (sent=0: the email failed). */
export function verifyAfterEntry(sent: boolean | null): string {
  return `/account/verify-email?created=1${sent === false ? "&sent=0" : ""}`;
}

export default function SignUpScreen() {
  const t = useT();
  // Signed out: a page of the landing (Back); inside the app: the 1.1 modal (Close).
  const header = useAccountHeader();
  const router = useNav();
  const { doc, state: agreementState, reload } = useAgreementDoc();
  const [step, setStep] = useState<"details" | "agreement">("details");
  const [f, setF] = useState({ first: "", last: "", email: "", pw: "", pw2: "" });
  const [birth, setBirth] = useState<{ month: number | null; year: number | null }>({
    month: null,
    year: null,
  });
  const [show, setShow] = useState(false);
  const [checks, setChecks] = useState<AgreementChecks>(NO_CHECKS);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Only for this visit of the screen: nothing about the age is kept.
  const [refused, setRefused] = useState(false);
  // The server counted 13 to 17 where this phone's date did not (a month's edge).
  const [guardianAsked, setGuardianAsked] = useState(false);
  const [nudge, setNudge] = useState(0);
  const token = useRef<Promise<Token | null> | null>(null);
  const monthRef = useRef<ViewRef>(null);
  const yearRef = useRef<ViewRef>(null);
  const guardianRef = useRef<ViewRef>(null);

  const askToken = () => {
    token.current = getAccountApi()
      .registrationToken()
      .catch(() => null);
  };
  useEffect(() => {
    askToken();
    void AsyncStorage.removeItem(LEGACY_AGE_REFUSED_KEY).catch(() => undefined);
  }, []);

  const age = ageFrom(birth.month, birth.year);
  const minor = (age !== null && age >= AGE_MIN && age < AGE_ADULT) || guardianAsked;
  // The guardian's box on the form was missing when the member pressed Create account (or
  // the server asked for it): it shows why, right under the box, until it is ticked.
  const [guardianMissing, setGuardianMissing] = useState(false);

  const fail = (msg: string) => {
    setError(msg);
    announce(msg);
  };

  // The notice that replaces the form says it once (a live notice); nothing is remembered.
  const refuse = () => setRefused(true);

  const checkDetails = (): boolean => {
    if (!f.first.trim() || !f.last.trim()) return (fail(t("account.error.placeholderName")), false);
    if (!EMAIL.test(f.email.trim())) return (fail(t("site:auth.forgot.invalidAddress")), false);
    if (!strongPassword(f.pw)) return (fail(t("site:auth.weakPassword")), false);
    if (f.pw !== f.pw2) return (fail(t("site:auth.mismatch")), false);
    if (age === null) {
      fail(t("account.age.invalid"));
      focusScreenReaderOn(birth.month ? yearRef : monthRef, 600);
      return false;
    }
    if (age < AGE_MIN) return (refuse(), false);
    if (minor && !doc && !checks.guardian) {
      setGuardianMissing(true);
      fail(t("site:auth.age.parentMissing"));
      focusScreenReaderOn(guardianRef, 600);
      return false;
    }
    return true;
  };

  /**
   * The Agreement to show before the account is made, null when the server has none yet,
   * or "unknown" when it could not be asked (then nothing is sent: the live server would
   * refuse an account made without it). Asks again when the last answer was unknown.
   */
  const agreementFor = async (): Promise<AgreementDoc | null | "unknown"> => {
    if (doc) return doc;
    if (agreementState === "absent") return null;
    const c = await reload();
    return c.doc ?? (c.state === "absent" ? null : "unknown");
  };

  const next = async () => {
    if (!checkDetails()) return;
    setBusy(true);
    setError(null);
    const a = await agreementFor().finally(() => setBusy(false));
    if (a === "unknown") return fail(t("account.agreementUnreachable"));
    if (a) setStep("agreement");
    else void create(null);
  };

  const create = async (agreementDoc: AgreementDoc | null, attempt = 0): Promise<void> => {
    if (birth.month === null || birth.year === null) return;
    setBusy(true);
    setError(null);
    try {
      let tok = await token.current;
      if (!tok) {
        askToken();
        tok = await token.current;
      }
      if (!tok) throw new ApiError("offline", 0);
      await waitUntil(tok.notBefore);
      const made = await signUp({
        email: f.email,
        password: f.pw,
        firstName: f.first.trim(),
        lastName: f.last.trim(),
        registrationToken: tok.token,
        agreement: agreementDoc ? consentFor(agreementDoc) : null,
        birth: {
          month: birth.month,
          year: birth.year,
          parentConsent: minor && checks.guardian,
        },
      });
      // Back to the landing, which opens its doors and says the welcome, as after a sign-in
      // (1.2). Then the verification email's code opens over the tabs, as Profile's modal:
      // never required ("Not now" goes on; Profile keeps Verify email), and it says the
      // account was made once it has been named.
      holdLink(verifyAfterEntry(made.verificationEmailSent));
      router.back();
    } catch (e) {
      const reason = e instanceof ApiError ? e.reason : undefined;
      if (
        attempt === 0 &&
        (reason === "too_fast" ||
          reason === "registration_token_invalid" ||
          reason === "registration_token_used")
      ) {
        askToken();
        return create(agreementDoc, 1);
      }
      if (reason === "agreement_outdated") {
        await reload();
        setChecks(NO_CHECKS);
        fail(t("account.agreementChanged"));
        return;
      }
      // The server's age answers (the shared contract), in the member's words.
      if (reason === "age_too_young") {
        askToken();
        refuse();
        return;
      }
      if (reason === "birth_date_required") {
        askToken();
        setStep("details");
        fail(t("account.age.invalid"));
        focusScreenReaderOn(monthRef, 600);
        return;
      }
      if (reason === "parent_consent_required") {
        askToken();
        setGuardianAsked(true);
        setGuardianMissing(true);
        setChecks((c) => ({ ...c, guardian: false }));
        fail(t("site:auth.age.parentMissing"));
        if (agreementDoc) setNudge((n) => n + 1);
        else focusScreenReaderOn(guardianRef, 600);
        return;
      }
      // Made without the Agreement and refused: the server has it now. Show it, never resend.
      if (!agreementDoc && e instanceof ApiError && e.status === 400) {
        const c = await reload();
        if (c.doc) {
          askToken();
          setChecks(NO_CHECKS);
          setStep("agreement");
          fail(t("account.agreementNow"));
          return;
        }
      }
      if (reason === "email_taken" || reason === "weak_password" || reason === "placeholder_name") {
        setStep("details");
      }
      askToken();
      fail(accountErrorText(t, e));
    } finally {
      setBusy(false);
    }
  };

  if (refused) {
    return (
      <Screen header={header} title={t("site:auth.register")} testID="screen-sign-up">
        <View style={{ paddingHorizontal: space.gutter }}>
          <Notice
            text={t("site:auth.age.tooYoung", { min: AGE_MIN })}
            live
            testID="sign-up-under13"
          />
        </View>
      </Screen>
    );
  }

  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  return (
    <Screen
      header={header}
      title={step === "agreement" && doc ? doc.screen.title : t("site:auth.register")}
      lede={step === "details" ? t("site:auth.registerSubtitle") : undefined}
      testID="screen-sign-up"
    >
      {error ? (
        <View style={{ paddingHorizontal: space.gutter, paddingBottom: space.close }}>
          <Notice tone="error" text={error} testID="sign-up-error" />
        </View>
      ) : null}
      {step === "details" ? (
        // The website's register form on its card; Show password on the password's line.
        <FormPanel>
          <TextField
            testID="sign-up-first"
            label={t("site:auth.firstName")}
            value={f.first}
            onChangeText={set("first")}
            autoComplete="given-name"
            textContentType="givenName"
            maxLength={80}
          />
          <TextField
            testID="sign-up-last"
            label={t("site:auth.lastName")}
            value={f.last}
            onChangeText={set("last")}
            autoComplete="family-name"
            textContentType="familyName"
            maxLength={80}
          />
          <TextField
            testID="sign-up-email"
            label={t("site:auth.email")}
            value={f.email}
            onChangeText={set("email")}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            textContentType="username"
            maxLength={200}
          />
          <TextField
            testID="sign-up-password"
            label={t("site:auth.password")}
            hint={t("site:auth.passwordRequirements")}
            value={f.pw}
            onChangeText={set("pw")}
            secureTextEntry={!show}
            autoCapitalize="none"
            autoComplete="new-password"
            textContentType="newPassword"
            maxLength={200}
            labelAction={
              <Button
                variant="quiet"
                label={show ? t("site:auth.hidePassword") : t("site:auth.showPassword")}
                onPress={() => setShow((v) => !v)}
              />
            }
          />
          <TextField
            testID="sign-up-password2"
            label={t("site:auth.passwordConfirm")}
            value={f.pw2}
            onChangeText={set("pw2")}
            secureTextEntry={!show}
            autoCapitalize="none"
            autoComplete="new-password"
            textContentType="newPassword"
            maxLength={200}
          />
          <BirthMonthYear
            month={birth.month}
            year={birth.year}
            onMonth={(month) => setBirth((b) => ({ ...b, month }))}
            onYear={(year) => setBirth((b) => ({ ...b, year }))}
            monthRef={monthRef}
            yearRef={yearRef}
          />
          {minor && !doc ? (
            <>
              {/* Said as it appears, as the website's status line does. */}
              <Notice
                text={t("site:auth.age.parentNeeded", { adult: AGE_ADULT })}
                live
                testID="guardian-note"
              />
              <Checkbox
                ref={guardianRef}
                testID="check-guardian"
                label={t("site:auth.age.parentConsent")}
                checked={checks.guardian}
                error={
                  guardianMissing && !checks.guardian ? t("site:auth.age.parentMissing") : null
                }
                onChange={(v) => setChecks({ ...checks, guardian: v })}
              />
            </>
          ) : null}
          {/* The website's privacy line before its submit (RegisterForm): reachable before
              any account exists, as the privacy policy must be. */}
          <PrivacyNote
            testID="sign-up-privacy"
            before={t("site:auth.privacyNotice.before")}
            link={t("site:auth.privacyNotice.linkText")}
            after={t("site:auth.privacyNotice.after")}
          />
          <Button
            label={doc ? t("account.continue") : t("site:auth.submitRegister")}
            busy={busy}
            testID="sign-up-submit"
            onPress={() => void next()}
          />
          <TextActions>
            <Button
              variant="quiet"
              label={t("site:auth.toLogin")}
              onPress={() => router.replace("/account/sign-in")}
            />
          </TextActions>
        </FormPanel>
      ) : doc ? (
        <AgreementBlock
          doc={doc}
          checks={checks}
          onChecks={setChecks}
          askGuardian={minor}
          busy={busy}
          nudge={nudge}
          onSubmit={() => void create(doc)}
        />
      ) : null}
    </Screen>
  );
}
