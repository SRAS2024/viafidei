import AsyncStorage from "@react-native-async-storage/async-storage";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";

import { announce } from "@/a11y";
import { consentFor, signUp } from "@/account";
import { accountErrorKey, getAccountApi } from "@/api";
import type { AgreementDoc } from "@/api/account";
import { ApiError } from "@/api/errors";
import { Button, Checkbox, Notice, Screen, Text, TextField } from "@/components";
import { useT, type MessageKey } from "@/i18n";
import { AgreementBlock, useAgreementDoc, type AgreementChecks } from "@/screens/AgreementBlock";
import { space } from "@/theme/tokens";

export const AGE_REFUSED_KEY = "vf.ageRefusedAt";
const DAY = 24 * 60 * 60 * 1000;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Pure and tested: the youngest age a person born in `month`/`year` can be today (their
 * birthday is taken as the last day of that month), or null when the answer is not a date.
 */
export function ageFrom(month: string, year: string, now = new Date()): number | null {
  const m = Number(month);
  const y = Number(year);
  if (!Number.isInteger(m) || m < 1 || m > 12) return null;
  if (!Number.isInteger(y) || y < 1900 || y > now.getFullYear()) return null;
  const age = now.getFullYear() - y - (now.getMonth() + 1 <= m ? 1 : 0);
  return age < 0 ? null : age;
}

/** Pure and tested: the website's password rule (12+, upper, lower, number, symbol). */
export function strongPassword(p: string): boolean {
  return (
    p.length >= 12 && /[A-Z]/.test(p) && /[a-z]/.test(p) && /\d/.test(p) && /[^A-Za-z0-9]/.test(p)
  );
}

type Token = { token: string; notBefore: string };

/** The server refuses a registration token sooner than 3 seconds after it was issued. */
function waitUntil(notBefore: string): Promise<void> {
  const wait = Date.parse(notBefore) - Date.now();
  return wait > 0
    ? new Promise((r) => setTimeout(r, Math.min(wait + 250, 5000)))
    : Promise.resolve();
}

/**
 * Create an account: details, the month and year of birth (not stored), then, once the
 * live API serves it, the Via Fidei Agreement (clickwrap) before the account is made.
 */
export default function SignUpScreen() {
  const t = useT();
  const router = useRouter();
  const { doc, state: agreementState, reload } = useAgreementDoc();
  const [step, setStep] = useState<"details" | "agreement">("details");
  const [f, setF] = useState({
    first: "",
    last: "",
    email: "",
    pw: "",
    pw2: "",
    month: "",
    year: "",
  });
  const [show, setShow] = useState(false);
  const [checks, setChecks] = useState<AgreementChecks>({
    agreement: false,
    faith: false,
    guardian: false,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refused, setRefused] = useState(false);
  const token = useRef<Promise<Token | null> | null>(null);

  const askToken = () => {
    token.current = getAccountApi()
      .registrationToken()
      .catch(() => null);
  };
  useEffect(() => {
    askToken();
    void AsyncStorage.getItem(AGE_REFUSED_KEY)
      .then((v) => setRefused(Boolean(v && Date.now() - Number(v) < DAY)))
      .catch(() => undefined);
  }, []);

  const age = ageFrom(f.month, f.year);
  const minor = age !== null && age >= 13 && age < 18;

  const fail = (msg: string) => {
    setError(msg);
    announce(msg);
  };

  const checkDetails = (): boolean => {
    if (!f.first.trim() || !f.last.trim()) return (fail(t("account.error.placeholderName")), false);
    if (!EMAIL.test(f.email.trim())) return (fail(t("site:auth.forgot.invalidAddress")), false);
    if (!strongPassword(f.pw)) return (fail(t("site:auth.weakPassword")), false);
    if (f.pw !== f.pw2) return (fail(t("site:auth.mismatch")), false);
    if (age === null) return (fail(t("account.age.invalid")), false);
    if (age < 13) {
      void AsyncStorage.setItem(AGE_REFUSED_KEY, String(Date.now())).catch(() => undefined);
      setRefused(true);
      announce(t("account.age.under13"));
      return false;
    }
    if (minor && !doc && !checks.guardian) return (fail(t("account.checkBoxes")), false);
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
      await signUp({
        email: f.email,
        password: f.pw,
        firstName: f.first.trim(),
        lastName: f.last.trim(),
        registrationToken: tok.token,
        agreement: agreementDoc ? consentFor(agreementDoc) : null,
      });
      announce(t("site:auth.success.created"));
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
        setChecks({ agreement: false, faith: false, guardian: false });
        fail(t("account.agreementChanged"));
        return;
      }
      // Made without the Agreement and refused: the server has it now. Show it, never resend.
      if (!agreementDoc && e instanceof ApiError && e.status === 400) {
        const c = await reload();
        if (c.doc) {
          askToken();
          setChecks({ agreement: false, faith: false, guardian: false });
          setStep("agreement");
          fail(t("account.agreementNow"));
          return;
        }
      }
      if (reason === "email_taken" || reason === "weak_password" || reason === "placeholder_name") {
        setStep("details");
      }
      askToken();
      fail(t(accountErrorKey(e) as MessageKey));
    } finally {
      setBusy(false);
    }
  };

  if (refused) {
    return (
      <Screen header="stack" title={t("site:auth.register")} testID="screen-sign-up">
        <View style={{ paddingHorizontal: space.gutter }}>
          <Notice text={t("account.age.under13")} live testID="sign-up-under13" />
        </View>
      </Screen>
    );
  }

  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  return (
    <Screen
      header="stack"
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
        <View style={{ paddingHorizontal: space.gutter, gap: space.close }}>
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
          <Button
            variant="quiet"
            label={show ? t("site:auth.hidePassword") : t("site:auth.showPassword")}
            onPress={() => setShow((v) => !v)}
          />
          <Text variant="note" weight="medium" accessibilityRole="header">
            {t("account.age.legend")}
          </Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.close }}>
            <View style={{ flexGrow: 1, flexBasis: 120 }}>
              <TextField
                testID="sign-up-month"
                label={t("account.age.month")}
                value={f.month}
                onChangeText={set("month")}
                keyboardType="number-pad"
                maxLength={2}
              />
            </View>
            <View style={{ flexGrow: 1, flexBasis: 140 }}>
              <TextField
                testID="sign-up-year"
                label={t("account.age.year")}
                value={f.year}
                onChangeText={set("year")}
                keyboardType="number-pad"
                maxLength={4}
              />
            </View>
          </View>
          {minor && !doc ? (
            <AgreementGuardianOnly
              checked={checks.guardian}
              onChange={(v) => setChecks({ ...checks, guardian: v })}
            />
          ) : null}
          <Button
            label={doc ? t("account.continue") : t("site:auth.submitRegister")}
            busy={busy}
            testID="sign-up-submit"
            onPress={() => void next()}
          />
          <Button
            variant="quiet"
            label={t("site:auth.toLogin")}
            onPress={() => router.replace("/account/sign-in")}
          />
        </View>
      ) : doc ? (
        <AgreementBlock
          doc={doc}
          checks={checks}
          onChecks={setChecks}
          askGuardian={minor}
          busy={busy}
          onSubmit={() => void create(doc)}
        />
      ) : null}
    </Screen>
  );
}

function AgreementGuardianOnly({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  const t = useT();
  return (
    <Checkbox
      testID="check-guardian"
      label={t("account.age.guardian")}
      checked={checked}
      onChange={onChange}
    />
  );
}
