import { useRef, useState, type ReactNode } from "react";
import { View } from "react-native";

import { announce, announceAfterClosing } from "@/a11y";
import { resendVerificationEmail } from "@/account";
import { resendRefusalOf, resendRefusalText, type ResendRefusal } from "@/account/verify";
import { Button, Text } from "@/components";
import { useT } from "@/i18n";
import { tabsShowing } from "@/onboarding/gate";
import { usePageNow } from "@/routes/usePageNow";
import { saidElsewhere } from "@/sync/account";
import { space } from "@/theme/tokens";

type ResendState =
  | { kind: "idle" }
  | { kind: "sending" }
  | { kind: "sent"; email: string }
  | { kind: Exclude<ResendRefusal, "already_verified"> };

/**
 * "Resend verification email" (POST /auth/resend-verification, docs/api-v1.md §7.6): a new
 * email with a new link and code, in the account's language. What happened is written under
 * the button and said politely; an address verified meanwhile ends the screen's question. A
 * login found ended is said by the landing, when that takes over from the tabs.
 */
export function VerifyResend({
  onSent,
  onVerified,
  inline = false,
  before,
  testID = "verify-resend",
}: {
  /** A new email is on its way (to this address). */
  onSent?: (email: string) => void;
  /** The server says the address is verified already. */
  onVerified: () => void;
  /**
   * A small button in a row (the website's profile notice: Enter the 6-digit code, then
   * Resend), what happened under the row; else the whole width, as on the code page.
   */
  inline?: boolean;
  /** Drawn before the button in the row (inline only). */
  before?: ReactNode;
  testID?: string;
}) {
  const t = useT();
  const [state, setState] = useState<ResendState>({ kind: "idle" });
  // One email for a press, however quickly it is repeated: the server allows five an hour.
  const sending = useRef(false);
  const pageNow = usePageNow();
  /** Once the person has gone on to another page, it is said when that one has been named. */
  const say = (text: string) => {
    if (pageNow() === "open") announce(text);
    else announceAfterClosing(text);
  };

  const send = async () => {
    if (sending.current) return;
    sending.current = true;
    const inside = tabsShowing();
    setState({ kind: "sending" });
    try {
      const email = (await resendVerificationEmail()) ?? "";
      setState({ kind: "sent", email });
      say(t("site:auth.verify.code.resent", { email }));
      onSent?.(email);
    } catch (e) {
      const kind = resendRefusalOf(e);
      if (kind === "already_verified") {
        setState({ kind: "idle" });
        onVerified();
        return;
      }
      if (inside && saidElsewhere(e)) {
        setState({ kind: "idle" });
        return;
      }
      setState({ kind });
      say(resendRefusalText(t, kind));
    } finally {
      sending.current = false;
    }
  };

  const refusal =
    state.kind !== "idle" && state.kind !== "sending" && state.kind !== "sent"
      ? resendRefusalText(t, state.kind)
      : null;
  const button = (
    <Button
      variant="secondary"
      block={!inline}
      label={t("site:auth.verify.resend")}
      busy={state.kind === "sending"}
      onPress={() => void send()}
      testID={testID}
    />
  );
  return (
    <View style={{ gap: space.tight }}>
      {inline ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.tight }}>
          {before}
          {button}
        </View>
      ) : (
        button
      )}
      {state.kind === "sent" ? (
        <Text variant="note" tone="soft" testID={`${testID}-sent`}>
          {t("site:auth.verify.code.resent", { email: state.email })}
        </Text>
      ) : null}
      {refusal ? (
        <Text variant="note" tone="error" testID={`${testID}-error`}>
          {refusal}
        </Text>
      ) : null}
    </View>
  );
}
