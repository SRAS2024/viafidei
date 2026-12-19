import { useEffect, useRef, useState, type ComponentRef } from "react";
import { Keyboard, TextInput, View } from "react-native";

import { announceAfterClosing, focusScreenReaderOn, type ViewRef } from "@/a11y";
import { emailAddress } from "@/account/email";
import { focusField } from "@/account/forms";
import { useCarriedEmail } from "@/account/typedEmail";
import { getAccountApi } from "@/api";
import { ApiError, refusedField } from "@/api/errors";
import { Button, FormPanel, Notice, Screen, Text, TextField } from "@/components";
import { haptics } from "@/feedback/haptics";
import { useT } from "@/i18n";
import { offlineNow } from "@/offline/network";
import { noAnswerWords } from "@/offline/words";
import { useAccountHeader } from "@/onboarding/gate";
import { usePageNow } from "@/routes/usePageNow";
import { space } from "@/theme/tokens";

/**
 * Forgot password: the server emails a link that opens the website's reset page
 * (POST /auth/forgot-password always answers "sent", so no address is revealed). The address
 * typed at Log in stands in the field already. Sent, the form leaves, and what replaced it takes
 * the cursor and says the rest.
 */
export default function ForgotPasswordScreen() {
  const t = useT();
  // Signed out: a page of the landing (Back); inside the app: the 1.1 modal (Close).
  const header = useAccountHeader();
  const carried = useCarriedEmail();
  const [email, setEmail] = useState(carried);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  // What is wrong with the address, and what could not be done for another reason.
  const [bad, setBad] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const emailRef = useRef<ComponentRef<typeof TextInput>>(null);
  const sentRef = useRef<ViewRef>(null);
  // One email for a press, however quickly it is repeated.
  const working = useRef(false);
  const pageNow = usePageNow();

  // The form leaves; the screen reader is put on what replaced it.
  useEffect(() => {
    if (!sent || pageNow() !== "open") return undefined;
    return focusScreenReaderOn(sentRef, 350);
  }, [sent, pageNow]);

  /** The field says it, with the cursor on it; under another page it is said once that is named. */
  const refuse = () => {
    const text = t("site:auth.forgot.invalidAddress");
    haptics.error();
    setBad(text);
    if (pageNow() === "open") focusField(emailRef);
    else announceAfterClosing(text);
  };

  const note = t("account.forgot.websiteNote");
  const submit = async () => {
    if (working.current) return;
    setError(null);
    setBad(null);
    if (!emailAddress(email)) return refuse();
    const address = email.trim();
    working.current = true;
    setBusy(true);
    Keyboard.dismiss();
    try {
      await getAccountApi().forgotPassword(address);
      haptics.success();
      const text = t("site:auth.forgot.success", { email: address });
      setSent(text);
      if (pageNow() !== "open") announceAfterClosing(`${text} ${note}`);
    } catch (e) {
      const badAddress = refusedField(e, { email: "email" }) !== null;
      const text = badAddress
        ? t("site:auth.forgot.invalidAddress")
        : e instanceof ApiError && e.code === "offline"
          ? noAnswerWords(t, offlineNow())
          : e instanceof ApiError && e.code === "rate_limited"
            ? t("site:auth.forgot.rateLimitedFallback")
            : t("site:auth.forgot.error");
      if (pageNow() === "gone") return void announceAfterClosing(text);
      if (badAddress) return refuse();
      haptics.error();
      setError(text);
    } finally {
      working.current = false;
      setBusy(false);
    }
  };

  return (
    <Screen
      header={header}
      title={t("site:auth.forgot.title")}
      lede={t("site:auth.forgot.subtitle")}
      testID="screen-forgot"
      offline="connect"
    >
      <FormPanel>
        {sent ? (
          <View
            ref={sentRef}
            accessible
            accessibilityLabel={`${sent} ${note}`}
            testID="forgot-sent"
            style={{ gap: space.close }}
          >
            <Notice text={sent} />
            <Text variant="note">{note}</Text>
          </View>
        ) : (
          <>
            <TextField
              ref={emailRef}
              testID="forgot-email"
              label={t("site:auth.email")}
              value={email}
              onChangeText={(v) => {
                setEmail(v);
                setBad(null);
              }}
              error={bad}
              liveError={false}
              autoComplete="email"
              keyboardType="email-address"
              returnKeyType="send"
              onSubmitEditing={() => void submit()}
            />
            {error ? (
              <Notice live="anywhere" tone="error" text={error} testID="forgot-error" />
            ) : null}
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
