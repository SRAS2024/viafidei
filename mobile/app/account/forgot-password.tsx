import { useState } from "react";

import { announce } from "@/a11y";
import { getAccountApi } from "@/api";
import { ApiError } from "@/api/errors";
import { Button, FormPanel, Notice, Screen, Text, TextField } from "@/components";
import { useT } from "@/i18n";
import { useAccountHeader } from "@/onboarding/gate";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Forgot password: the server emails a link that opens the website's reset page
 * (POST /auth/forgot-password always answers "sent", so no address is revealed).
 */
export default function ForgotPasswordScreen() {
  const t = useT();
  // Signed out: a page of the landing (Back); inside the app: the 1.1 modal (Close).
  const header = useAccountHeader();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (busy) return;
    const value = email.trim();
    if (!EMAIL.test(value)) {
      const msg = t("site:auth.forgot.invalidAddress");
      setError(msg);
      announce(msg);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await getAccountApi().forgotPassword(value);
      const msg = t("site:auth.forgot.success", { email: value });
      setSent(msg);
      announce(`${msg} ${t("account.forgot.websiteNote")}`);
    } catch (e) {
      const msg =
        e instanceof ApiError && e.code === "offline"
          ? t("account.offline")
          : e instanceof ApiError && e.code === "rate_limited"
            ? t("site:auth.forgot.rateLimitedFallback")
            : t("site:auth.forgot.error");
      setError(msg);
      announce(msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      header={header}
      title={t("site:auth.forgot.title")}
      lede={t("site:auth.forgot.subtitle")}
      testID="screen-forgot"
    >
      <FormPanel>
        {sent ? (
          <>
            <Notice text={sent} testID="forgot-sent" />
            <Text variant="note">{t("account.forgot.websiteNote")}</Text>
          </>
        ) : (
          <>
            {error ? <Notice tone="error" text={error} /> : null}
            <TextField
              testID="forgot-email"
              label={t("site:auth.email")}
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              returnKeyType="send"
              onSubmitEditing={() => void submit()}
              maxLength={200}
            />
            <Button
              label={t("site:auth.forgot.submit")}
              busy={busy}
              onPress={() => void submit()}
              testID="forgot-submit"
            />
          </>
        )}
      </FormPanel>
    </Screen>
  );
}
