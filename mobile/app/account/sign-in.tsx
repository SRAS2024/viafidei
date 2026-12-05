import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { announce } from "@/a11y";
import { signIn } from "@/account";
import { accountErrorText } from "@/account/messages";
import { ApiError } from "@/api/errors";
import { Button, Notice, Screen, TextField } from "@/components";
import { useT } from "@/i18n";
import { space } from "@/theme/tokens";

/**
 * Sign in with email and password (docs/api-v1.md §7.2 POST /auth/login). Held sign-ins say
 * why, kindly: an account held after many wrong passwords, or a network held after many
 * wrong passwords from it (how many minutes, that the account is not locked, and that a
 * password reset or another network such as mobile data lets the member in now). Either
 * way "Forgot password" becomes the next thing to press.
 */
export default function SignInScreen() {
  const t = useT();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Held (the account or the network): "Forgot password" is drawn as the way forward.
  const [held, setHeld] = useState(false);

  const submit = async () => {
    if (busy) return;
    if (!email.trim() || !password) {
      const msg = t("site:auth.invalid");
      setError(msg);
      announce(msg);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await signIn(email, password);
      setPassword("");
      if (res.agreement) {
        router.replace("/account/agreement");
      } else {
        announce(t("account.signedIn"));
        router.back();
      }
    } catch (e) {
      setHeld(
        e instanceof ApiError && (e.reason === "account_locked" || e.reason === "network_held"),
      );
      const msg = accountErrorText(t, e);
      setError(msg);
      announce(msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      header="stack"
      title={t("site:auth.signIn")}
      lede={t("site:auth.signInSubtitle")}
      testID="screen-sign-in"
    >
      <View style={{ paddingHorizontal: space.gutter, gap: space.close }}>
        {error ? <Notice tone="error" text={error} testID="sign-in-error" /> : null}
        <TextField
          testID="sign-in-email"
          label={t("site:auth.email")}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoComplete="email"
          textContentType="username"
          keyboardType="email-address"
          returnKeyType="next"
          maxLength={200}
        />
        <TextField
          testID="sign-in-password"
          label={t("site:auth.password")}
          value={password}
          onChangeText={setPassword}
          secureTextEntry={!show}
          autoCapitalize="none"
          autoComplete="current-password"
          textContentType="password"
          returnKeyType="go"
          onSubmitEditing={() => void submit()}
          maxLength={200}
        />
        <Button
          variant="quiet"
          label={show ? t("site:auth.hidePassword") : t("site:auth.showPassword")}
          onPress={() => setShow((v) => !v)}
          testID="sign-in-show"
        />
        <Button
          label={t("site:auth.submitLogin")}
          busy={busy}
          onPress={() => void submit()}
          testID="sign-in-submit"
        />
        <Button
          variant={held ? "secondary" : "quiet"}
          label={t("site:auth.forgot")}
          onPress={() => router.push("/account/forgot-password")}
          testID="sign-in-forgot"
        />
        <Button
          variant="quiet"
          label={t("site:auth.toRegister")}
          onPress={() => router.replace("/account/sign-up")}
          testID="sign-in-to-register"
        />
      </View>
    </Screen>
  );
}
