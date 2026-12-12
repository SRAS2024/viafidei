import { useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import { Platform, TextInput, View } from "react-native";

import { announce, focusScreenReaderOn, type ViewRef } from "@/a11y";
import { verifyEmailCode } from "@/account";
import {
  codeRefusalOf,
  codeRefusalText,
  normalizeEmailCode,
  type CodeRefusal,
} from "@/account/verify";
import { Button, FormPanel, Notice, Screen, TextActions, TextField } from "@/components";
import { useT } from "@/i18n";
import { useAccountHeader } from "@/onboarding/gate";
import { useNav } from "@/routes/nav";
import { VerifyResend } from "@/screens/VerifyResend";
import { useAccount } from "@/store/account";
import { space } from "@/theme/tokens";

/** What the screen leads with (docs/api-v1.md §7.6). */
type Lead = "sent" | "notSent" | "expired";

/**
 * Verify email (docs/api-v1.md §7.6): right after an account is made, and later from Account
 * while the address is not verified. "We have sent a verification email to <address>. Open it
 * and select Verify email, or enter the 6-digit code below.", one code field (numbers, the
 * system's one-time-code AutoFill), Verify, Resend and Not now. Verifying is never required:
 * Not now goes on into the app. Every word is the website's (`site:auth.verify.*`).
 *
 * For the screen reader: the field is named, a refusal is written under it, tied to it (its
 * hint) and said; success is said where the form was, with Continue.
 */
export default function VerifyEmailScreen() {
  const t = useT();
  // Signed out: a page of the landing (Back); inside the app: the 1.1 modal (Close).
  const header = useAccountHeader();
  const router = useNav();
  const user = useAccount((s) => s.user);
  const { sent, created } = useLocalSearchParams<{ sent?: string; created?: string }>();
  // Opened later by a member whose email never went out: the words say both that it may have
  // expired and that it may not have been sent, as on the website.
  const unsent = useAccount((s) => s.user !== null && s.emailUnsentFor === s.user.id);
  const [lead, setLead] = useState<Lead>(sent === "0" ? "notSent" : unsent ? "expired" : "sent");
  const [shownEmail, setShownEmail] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [refusal, setRefusal] = useState<{ kind: CodeRefusal; triesLeft: number | null } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<"now" | "already" | null>(null);
  const fieldRef = useRef<ComponentRef<typeof TextInput>>(null);
  const doneRef = useRef<ViewRef>(null);

  // Just made: the account's creation is said once the screen has been named.
  useEffect(() => {
    if (created !== "1") return;
    const id = setTimeout(() => announce(t("site:auth.success.created")), 900);
    return () => clearTimeout(id);
    // Once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The form leaves; the screen reader is put on what replaced it.
  useEffect(() => {
    if (!done) return;
    return focusScreenReaderOn(doneRef, 350);
  }, [done]);

  const leave = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/");
  };

  const refuse = (kind: CodeRefusal, triesLeft: number | null = null) => {
    setRefusal({ kind, triesLeft });
    announce(codeRefusalText(t, kind, triesLeft));
  };

  const submit = async () => {
    if (busy) return;
    const digits = normalizeEmailCode(code);
    // Checked here first, as the website does: a malformed code takes no try.
    if (!digits) return refuse("format");
    setBusy(true);
    setRefusal(null);
    try {
      await verifyEmailCode(digits);
      setDone("now");
    } catch (e) {
      const kind = codeRefusalOf(e);
      if (kind === "expired") setLead("expired");
      refuse(
        kind,
        kind === "invalid_code" ? ((e as { triesLeft?: number }).triesLeft ?? null) : null,
      );
    } finally {
      setBusy(false);
    }
  };

  const title = t("site:auth.verify.title");

  if (!user) {
    return (
      <Screen header={header} title={title} testID="screen-verify-email">
        <FormPanel>
          <Notice text={t("site:auth.verify.code.signIn")} testID="verify-sign-in-note" />
          <Button
            label={t("site:auth.signIn")}
            block
            testID="verify-sign-in"
            onPress={() => router.replace("/account/sign-in")}
          />
        </FormPanel>
      </Screen>
    );
  }

  const verified = done ?? (user.emailVerified ? "already" : null);
  if (verified) {
    const text =
      verified === "now" ? t("site:auth.verify.success") : t("site:auth.verify.alreadyVerified");
    return (
      <Screen header={header} title={title} testID="screen-verify-email">
        <View style={{ paddingHorizontal: space.gutter, gap: space.gutter }}>
          <View ref={doneRef} accessible accessibilityLabel={text} testID="verify-done">
            <Notice text={text} />
          </View>
          <Button
            label={t("site:auth.verify.code.continue")}
            block
            testID="verify-continue"
            onPress={leave}
          />
        </View>
      </Screen>
    );
  }

  const email = shownEmail ?? user.email;
  const error = refusal ? codeRefusalText(t, refusal.kind, refusal.triesLeft) : null;
  return (
    <Screen
      header={header}
      title={title}
      lede={lead === "sent" ? t("site:auth.verify.code.sent", { email }) : undefined}
      ledeTestID="verify-lead"
      testID="screen-verify-email"
    >
      {lead !== "sent" ? (
        <View style={{ paddingHorizontal: space.gutter, paddingBottom: space.close }}>
          <Notice
            tone={lead === "notSent" ? "error" : "info"}
            text={
              lead === "notSent"
                ? t("site:auth.verify.code.notSent")
                : t("site:auth.verify.code.leadExpired")
            }
            testID="verify-lead-notice"
          />
        </View>
      ) : null}
      <FormPanel>
        <TextField
          ref={fieldRef}
          testID="verify-code"
          label={t("site:auth.verify.code.label")}
          value={code}
          onChangeText={(v) => {
            setCode(v);
            // Typing again answers a refusal about what was typed.
            if (refusal && (refusal.kind === "format" || refusal.kind === "invalid_code"))
              setRefusal(null);
          }}
          error={error}
          keyboardType="number-pad"
          inputMode="numeric"
          textContentType="oneTimeCode"
          autoComplete={Platform.OS === "android" ? "sms-otp" : "one-time-code"}
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          maxLength={20}
          returnKeyType="go"
          onSubmitEditing={() => void submit()}
        />
        <Button
          label={t("site:auth.verify.code.submit")}
          block
          busy={busy}
          testID="verify-submit"
          onPress={() => void submit()}
        />
      </FormPanel>
      <View style={{ paddingHorizontal: space.gutter, paddingTop: space.gutter, gap: space.close }}>
        <VerifyResend
          onSent={(to) => {
            // A new email brings a new link and code: the lead says so, and a refusal about
            // the old code no longer applies.
            if (to) setShownEmail(to);
            setLead("sent");
            setRefusal(null);
          }}
          onVerified={() => setDone("already")}
        />
        <TextActions>
          <Button
            variant="quiet"
            label={t("site:auth.verify.code.later")}
            testID="verify-later"
            onPress={leave}
          />
        </TextActions>
      </View>
    </Screen>
  );
}
