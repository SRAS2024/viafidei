import { useRef, useState, type ComponentRef } from "react";
import { Keyboard, TextInput } from "react-native";

import { announceAfterClosing } from "@/a11y";
import { signIn } from "@/account";
import { emailAddress } from "@/account/email";
import { focusField, passwordProblem } from "@/account/forms";
import { accountErrorText } from "@/account/messages";
import { carryEmail, useCarriedEmail } from "@/account/typedEmail";
import { ApiError, refusedField } from "@/api/errors";
import { Button, FormPanel, Notice, Screen, TextActions, TextField } from "@/components";
import { haptics } from "@/feedback/haptics";
import { useT } from "@/i18n";
import { useAccountHeader } from "@/onboarding/gate";
import { useNav } from "@/routes/nav";
import { useOnceLinkIsLeft, usePageNow } from "@/routes/usePageNow";

type Field = "email" | "password";

/**
 * Log in with email and password (docs/api-v1.md §7.2 POST /auth/login). An address the server
 * would not take, or no password, is refused before anything is sent: the field takes the cursor
 * and says why with its own name. What the server answers is said once and stands directly above
 * the button. Held logins say why, kindly: an account held after many wrong passwords, or a
 * network held after many wrong passwords from it (how many minutes, that the account is not
 * locked, and that a password reset or another network such as mobile data lets the member in
 * now). Either way "Forgot password" becomes the next thing to press.
 */
export default function SignInScreen() {
  const t = useT();
  // Signed out: a page of the landing (Back); inside the app: the 1.1 modal (Close).
  const header = useAccountHeader();
  const router = useNav();
  const carried = useCarriedEmail();
  const [email, setEmail] = useState(carried);
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  // The one answer to correct, and what stops the login for another reason.
  const [bad, setBad] = useState<{ which: Field; text: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Held (the account or the network): "Forgot password" is drawn as the way forward.
  const [held, setHeld] = useState(false);
  const emailRef = useRef<ComponentRef<typeof TextInput>>(null);
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);
  // One login for a press, however quickly it is repeated (a press can come before the button is
  // drawn busy), and none once the member is in: each would be another login of the account, or
  // count a wrong password once more.
  const working = useRef(false);
  const pageNow = usePageNow();
  const onceLinkIsLeft = useOnceLinkIsLeft();

  /** The field says it, with the cursor on it; under another page it is said once that is named. */
  const refuse = (which: Field, text: string) => {
    haptics.error();
    setBad({ which, text });
    if (pageNow() === "open") focusField(which === "email" ? emailRef : passwordRef);
    else announceAfterClosing(text);
  };
  const badOf = (which: Field) => (bad?.which === which ? bad.text : null);
  const corrected = (which: Field) => setBad((b) => (b?.which === which ? null : b));

  const submit = async () => {
    if (working.current) return;
    setError(null);
    setBad(null);
    if (!emailAddress(email)) return refuse("email", t("site:auth.forgot.invalidAddress"));
    const problem = passwordProblem(t, password);
    if (problem) return refuse("password", problem);
    working.current = true;
    setBusy(true);
    Keyboard.dismiss();
    try {
      const { agreement } = await signIn(email, password);
      setPassword("");
      // Back to the landing, which opens its doors and says the welcome (1.2), also from a page
      // opened over this one meanwhile: there the tabs ask for the Agreement.
      if (agreement && pageNow() === "open") router.replace("/account/agreement");
      else onceLinkIsLeft(() => router.dismissTo("/landing"));
    } catch (e) {
      working.current = false;
      setBusy(false);
      setHeld(
        e instanceof ApiError && (e.reason === "account_locked" || e.reason === "network_held"),
      );
      const address = refusedField(e, { email: "email" }) !== null;
      const text = address ? t("site:auth.forgot.invalidAddress") : accountErrorText(t, e);
      if (pageNow() === "gone") return void announceAfterClosing(text);
      if (address) return refuse("email", text);
      haptics.error();
      setError(text);
    }
  };

  /** Another page for getting in: the address goes along. */
  const toForgot = () => {
    carryEmail(email);
    router.push("/account/forgot-password");
  };
  const toRegister = () => {
    carryEmail(email);
    router.replace("/account/sign-up");
  };

  return (
    <Screen
      header={header}
      title={t("site:auth.signIn")}
      lede={t("site:auth.signInSubtitle")}
      testID="screen-sign-in"
      offline="connect"
    >
      {/* The website's log-in: the form on its card, Show password on the label's line,
          Forgot password and Create account at the two ends of the line under it. */}
      <FormPanel>
        <TextField
          ref={emailRef}
          testID="sign-in-email"
          label={t("site:auth.email")}
          value={email}
          onChangeText={(v) => {
            setEmail(v);
            corrected("email");
          }}
          error={badOf("email")}
          liveError={false}
          autoComplete="email"
          textContentType="username"
          keyboardType="email-address"
          returnKeyType="next"
          onSubmitEditing={() => passwordRef.current?.focus()}
        />
        <TextField
          ref={passwordRef}
          testID="sign-in-password"
          label={t("site:auth.password")}
          value={password}
          onChangeText={(v) => {
            setPassword(v);
            corrected("password");
          }}
          error={badOf("password")}
          liveError={false}
          secureTextEntry={!show}
          autoComplete="current-password"
          textContentType="password"
          returnKeyType="go"
          onSubmitEditing={() => void submit()}
          labelAction={
            <Button
              variant="quiet"
              label={show ? t("site:auth.hidePassword") : t("site:auth.showPassword")}
              onPress={() => setShow((v) => !v)}
              testID="sign-in-show"
            />
          }
        />
        {error ? <Notice live="anywhere" tone="error" text={error} testID="sign-in-error" /> : null}
        <Button
          label={t("site:auth.submitLogin")}
          busy={busy}
          onPress={() => void submit()}
          testID="sign-in-submit"
        />
        {held ? (
          // Logging in is paused for this network: resetting the password is the way in now.
          <Button
            variant="secondary"
            label={t("site:auth.forgot")}
            onPress={toForgot}
            testID="sign-in-forgot"
          />
        ) : null}
        <TextActions>
          {held ? null : (
            <Button
              variant="quiet"
              label={t("site:auth.forgot")}
              onPress={toForgot}
              testID="sign-in-forgot"
            />
          )}
          <Button
            variant="quiet"
            label={t("site:auth.toRegister")}
            onPress={toRegister}
            testID="sign-in-to-register"
          />
        </TextActions>
      </FormPanel>
    </Screen>
  );
}
