import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { announce, announceAfterClosing } from "@/a11y";
import { deleteAccount } from "@/account";
import { accountErrorText } from "@/account/messages";
import { Button, FormPanel, Notice, Screen, Text, TextField } from "@/components";
import { useT } from "@/i18n";
import { space } from "@/theme/tokens";

/**
 * Profile › Account › Delete account (the path the website's account-deletion page gives).
 * Says exactly what is erased, on the server and on this phone, asks for the password, then
 * asks once more. After the deletion this phone keeps nothing of the member's (favorites,
 * My parish, reminders and their notifications, the prayer and audio settings).
 */
export default function DeleteAccountScreen() {
  const t = useT();
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      await deleteAccount(password);
      setPassword("");
      router.dismissTo("/profile");
      announceAfterClosing(t("account.deleted"));
    } catch (e) {
      const msg = accountErrorText(t, e);
      setConfirming(false);
      setError(msg);
      announce(msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen header="stack" title={t("site:account.delete.heading")} testID="screen-delete-account">
      <View style={{ paddingHorizontal: space.gutter, gap: space.close }}>
        <Text variant="body" testID="delete-body">
          {t("site:account.delete.body")}
        </Text>
        <Text variant="body" testID="delete-on-this-phone">
          {t("account.delete.onThisPhone")}
        </Text>
        {error ? <Notice tone="error" text={error} testID="delete-error" /> : null}
        {!confirming ? (
          <FormPanel inset={false}>
            <TextField
              testID="delete-password"
              label={t("site:account.delete.password")}
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoCapitalize="none"
              autoComplete="current-password"
              textContentType="password"
              maxLength={200}
            />
            {/* Red: the website's colour for what deletes. */}
            <Button
              variant="danger"
              label={t("site:account.delete.submit")}
              testID="delete-submit"
              onPress={() => {
                if (!password) {
                  const msg = t("site:account.delete.password");
                  setError(msg);
                  announce(msg);
                  return;
                }
                setConfirming(true);
                announce(
                  `${t("site:account.delete.confirmTitle")} ${t("site:account.delete.confirmBody")}`,
                );
              }}
            />
          </FormPanel>
        ) : (
          <View style={{ gap: space.close }} testID="delete-confirm">
            <Text variant="subsection" accessibilityRole="header">
              {t("site:account.delete.confirmTitle")}
            </Text>
            <Text variant="body">{t("site:account.delete.confirmBody")}</Text>
            <Button
              variant="danger"
              label={t("site:account.delete.confirm")}
              busy={busy}
              testID="delete-confirm-button"
              onPress={() => void run()}
            />
            <Button
              variant="secondary"
              label={t("account.keepAccount")}
              onPress={() => setConfirming(false)}
            />
          </View>
        )}
      </View>
    </Screen>
  );
}
