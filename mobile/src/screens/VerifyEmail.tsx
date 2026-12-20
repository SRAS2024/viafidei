import { useEffect, useRef, useState, type ComponentRef } from "react";
import { Platform, TextInput, View } from "react-native";

import { announceAfterClosing, focusScreenReaderOn, type ViewRef } from "@/a11y";
import { verifyEmailCode } from "@/account";
import { focusField } from "@/account/forms";
import { useMember } from "@/account/useMember";
import {
  codeRefusalOf,
  codeRefusalText,
  normalizeEmailCode,
  type CodeRefusal,
} from "@/account/verify";
import { Button, FormPanel, Notice, Screen, TextActions, TextField } from "@/components";
import { haptics } from "@/feedback/haptics";
import { useT } from "@/i18n";
import { useOfflineNow } from "@/offline/network";
import { useNav } from "@/routes/nav";
import { usePageNow } from "@/routes/usePageNow";
import { VerifyResend } from "@/screens/VerifyResend";
import { useAccount } from "@/store/account";
import { saidElsewhere } from "@/sync/account";
import { space } from "@/theme/tokens";

/** What the screen leads with (docs/api-v1.md §7.6). */
type Lead = "sent" | "notSent" | "expired";

/** The code itself is wrong, and typing it again is the way on; any other refusal is not. */
const aboutTheCode = (kind: CodeRefusal): boolean => kind === "format" || kind === "invalid_code";

/**
 * Verify email (docs/api-v1.md §7.6): right after an account is made, and later from Profile
 * settings (Email) while the address is not verified. "We have sent a verification email to
 * <address>. Open it and select Verify email, or enter the 6-digit code below.", one code field
 * (numbers, the system's one-time-code AutoFill), Verify, Resend and Not now. Verifying is never
 * required: Not now goes on into the app. Every word is the website's (`site:auth.verify.*`).
 *
 * For the screen reader: a wrong code takes the cursor back to the field, which says why with
 * its own name; what typing again does not help (an expired code, no internet) is said and
 * stands directly above Verify; success is said where the form was, with Continue.
 *
 * `place`: "tab" in Profile's own stack (1.4: slid in, with Back), "landing" a page of the
 * landing (Back), "modal" over the tabs (Close).
 */
export function VerifyEmail({
  place,
  emailSent = true,
}: {
  place: "tab" | "landing" | "modal";
  /** False when the server could not send the sign-up's email: the page leads with Resend. */
  emailSent?: boolean;
}) {
  const t = useT();
  const phoneOffline = useOfflineNow();
  const header = place === "modal" ? "modal" : "stack";
  // Outside the tabs the page shows no saved copy: the offline line says what holds here (round 4).
  const offline = place === "tab" ? "saved" : "connect";
  const router = useNav();
  const signedIn = useAccount((s) => s.user);
  const member = useMember();
  // A page of the landing stays when the login ends, and says so; inside the app the landing
  // takes over, and the page goes as it was.
  const user = place === "landing" ? signedIn : member;
  // Opened later by a member whose email never went out: the words say both that it may have
  // expired and that it may not have been sent, as on the website.
  const unsent = useAccount((s) => s.user !== null && s.emailUnsentFor === s.user.id);
  const [lead, setLead] = useState<Lead>(!emailSent ? "notSent" : unsent ? "expired" : "sent");
  const [shownEmail, setShownEmail] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [refusal, setRefusal] = useState<{ kind: CodeRefusal; triesLeft: number | null } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<"now" | "already" | null>(null);
  const fieldRef = useRef<ComponentRef<typeof TextInput>>(null);
  const doneRef = useRef<ViewRef>(null);
  // Sent once at a time: a wrong code sent twice would take two of its tries.
  const sending = useRef(false);
  const pageNow = usePageNow();

  const verified = done ?? (user?.emailVerified ? "already" : null);
  // The form leaves, also when the phone learns it from elsewhere (the email's link, left while it
  // was being checked): the screen reader is put on what replaced it. A page that opens with
  // nothing to ask is named as any other.
  const asked = useRef(false);
  useEffect(() => {
    if (!verified) {
      asked.current = true;
      return undefined;
    }
    if (!asked.current || pageNow() !== "open") return undefined;
    return focusScreenReaderOn(doneRef, 350);
  }, [verified, pageNow]);
  const doneText = (how: "now" | "already") =>
    t(how === "now" ? "site:auth.verify.success" : "site:auth.verify.alreadyVerified");
  const finish = (how: "now" | "already") => {
    setDone(how);
    // Under another page, or gone, it can only be said, once the page in front has been named.
    if (pageNow() !== "open") announceAfterClosing(doneText(how));
  };

  const leave = () => {
    if (router.canGoBack()) router.back();
    else router.replace(place === "tab" ? "/profile" : "/");
  };

  const refuse = (kind: CodeRefusal, triesLeft: number | null = null) => {
    const now = pageNow();
    const text = codeRefusalText(t, kind, triesLeft);
    if (now === "gone") return void announceAfterClosing(text);
    haptics.error();
    setRefusal({ kind, triesLeft });
    // Any other refusal says itself where it is drawn.
    if (!aboutTheCode(kind)) return;
    if (now === "open") focusField(fieldRef);
    else announceAfterClosing(text);
  };

  const submit = async () => {
    if (sending.current) return;
    const digits = normalizeEmailCode(code);
    // Checked here first, as the website does: a malformed code takes no try.
    if (!digits) return refuse("format");
    sending.current = true;
    setBusy(true);
    setRefusal(null);
    try {
      await verifyEmailCode(digits);
      finish("now");
    } catch (e) {
      // The login ended: the landing is taking over, and says so.
      if (place !== "landing" && saidElsewhere(e)) return;
      const kind = codeRefusalOf(e);
      if (kind === "expired") setLead("expired");
      refuse(
        kind,
        kind === "invalid_code" ? ((e as { triesLeft?: number }).triesLeft ?? null) : null,
      );
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  const title = t("site:auth.verify.title");

  if (!user) {
    return (
      <Screen header={header} title={title} testID="screen-verify-email" offline={offline}>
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

  if (verified) {
    const text = doneText(verified);
    return (
      <Screen header={header} title={title} testID="screen-verify-email" offline={offline}>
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
  // No answer came: offline or not as the phone is now (round 4); said as before, once.
  const error = refusal ? codeRefusalText(t, refusal.kind, refusal.triesLeft, phoneOffline) : null;
  const errorKey = refusal ? codeRefusalText(t, refusal.kind, refusal.triesLeft, true) : undefined;
  const ofTheCode = refusal !== null && aboutTheCode(refusal.kind);
  return (
    <Screen
      header={header}
      title={title}
      lede={lead === "sent" ? t("site:auth.verify.code.sent", { email }) : undefined}
      ledeTestID="verify-lead"
      testID="screen-verify-email"
      offline={offline}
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
            if (ofTheCode) setRefusal(null);
          }}
          error={ofTheCode ? error : null}
          liveError={false}
          keyboardType="number-pad"
          inputMode="numeric"
          textContentType="oneTimeCode"
          autoComplete={Platform.OS === "android" ? "sms-otp" : "one-time-code"}
          returnKeyType="go"
          onSubmitEditing={() => void submit()}
        />
        {error && !ofTheCode ? (
          <Notice
            live="anywhere"
            tone="error"
            text={error}
            sayKey={errorKey}
            testID="verify-error"
          />
        ) : null}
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
          onVerified={() => finish("already")}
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
