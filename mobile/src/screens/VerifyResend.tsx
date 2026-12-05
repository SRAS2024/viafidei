import { useState } from "react";
import { View } from "react-native";

import { announce } from "@/a11y";
import { resendVerificationEmail } from "@/account";
import { resendRefusalOf, resendRefusalText, type ResendRefusal } from "@/account/verify";
import { Button, Text } from "@/components";
import { useT } from "@/i18n";
import { space } from "@/theme/tokens";

type ResendState =
  | { kind: "idle" }
  | { kind: "sending" }
  | { kind: "sent"; email: string }
  | { kind: Exclude<ResendRefusal, "already_verified"> };

/**
 * "Resend verification email" (POST /auth/resend-verification, docs/api-v1.md §7.6): a new
 * email with a new link and code, in the account's language. What happened is written under
 * the button and said politely; an address verified meanwhile ends the screen's question.
 */
export function VerifyResend({
  onSent,
  onVerified,
  testID = "verify-resend",
}: {
  /** A new email is on its way (to this address). */
  onSent?: (email: string) => void;
  /** The server says the address is verified already. */
  onVerified: () => void;
  testID?: string;
}) {
  const t = useT();
  const [state, setState] = useState<ResendState>({ kind: "idle" });

  const send = async () => {
    if (state.kind === "sending") return;
    setState({ kind: "sending" });
    try {
      const email = (await resendVerificationEmail()) ?? "";
      setState({ kind: "sent", email });
      announce(t("site:auth.verify.code.resent", { email }));
      onSent?.(email);
    } catch (e) {
      const kind = resendRefusalOf(e);
      if (kind === "already_verified") {
        setState({ kind: "idle" });
        onVerified();
        return;
      }
      setState({ kind });
      announce(resendRefusalText(t, kind));
    }
  };

  const refusal =
    state.kind !== "idle" && state.kind !== "sending" && state.kind !== "sent"
      ? resendRefusalText(t, state.kind)
      : null;
  return (
    <View style={{ gap: space.tight }}>
      <Button
        variant="secondary"
        block
        label={t("site:auth.verify.resend")}
        busy={state.kind === "sending"}
        onPress={() => void send()}
        testID={testID}
      />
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
