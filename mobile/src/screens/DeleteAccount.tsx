import { useRef, useState, type ComponentRef, type RefObject } from "react";
import { TextInput, View } from "react-native";

import { announce, announceAfterClosing, type ViewRef } from "@/a11y";
import { deleteAccount } from "@/account";
import { focusField, passwordProblem } from "@/account/forms";
import { accountChangeErrorText } from "@/account/messages";
import { ApiError } from "@/api/errors";
import { Button, FormPanel, Notice, Screen, Text, TextField } from "@/components";
import { haptics } from "@/feedback/haptics";
import { useT } from "@/i18n";
import { useNav } from "@/routes/nav";
import { useOnceLinkIsLeft, usePageNow } from "@/routes/usePageNow";
import { useAccount } from "@/store/account";
import { space } from "@/theme/tokens";

/**
 * Where the page stands: "tab" in Profile's own stack (1.4: slid in, with Back, the tab bar
 * under it), "landing" a page of the landing (Back: from its Agreement, signed in but not yet
 * through the doors), "modal" over the tabs (Close).
 */
export type DeleteAccountPlace = "tab" | "landing" | "modal";

/**
 * Profile → Account management → Delete account, after "Delete your account?" (DESIGN-1.1
 * §5.4): what is erased, on the server and on this device, then the password. That is the
 * identity check and confirmation Apple allows, and nothing more (no email code, no
 * ticket). The screen opens with the screen reader and the keyboard in the password field.
 *
 * A wrong password announces nothing: the field is cleared and takes the focus, and speaks
 * the error with its name. After the deletion this device keeps nothing of the member's
 * (favorites, My parish, reminders and their notifications, the prayer and audio settings),
 * and the landing takes over and says so (src/account/index.ts, src/onboarding/farewell.ts);
 * until it has, this page stays as it is, busy.
 */
export function DeleteAccount({ place }: { place: DeleteAccountPlace }) {
  const t = useT();
  const router = useNav();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);
  // Asked once at a time: sent again after it worked, it would be refused.
  const sending = useRef(false);
  const pageNow = usePageNow();
  const onceLinkIsLeft = useOnceLinkIsLeft();

  /** The field says it, with the cursor on it; under another page it is said once that is named. */
  const refuse = (text: string) => {
    haptics.error();
    setFieldError(text);
    if (pageNow() === "open") focusField(passwordRef);
    else announceAfterClosing(text);
  };

  const run = async () => {
    if (sending.current) return;
    setError(null);
    setFieldError(null);
    const problem = passwordProblem(t, password);
    if (problem) return refuse(problem);
    sending.current = true;
    setBusy(true);
    announce(t("account.deleting"));
    try {
      const deleted = await deleteAccount(password);
      setPassword("");
      if (deleted) haptics.success();
      else haptics.error();
      // From inside (a page of the tab, or the modal) the sign-in wall takes the tabs and
      // whatever stood over them away by itself (useSignOutExit), once; a page of the landing
      // (from its Agreement) goes back to it here.
      if (place === "landing" && !useAccount.getState().user) {
        onceLinkIsLeft(() => router.dismissTo("/landing"));
      }
    } catch (e) {
      sending.current = false;
      setBusy(false);
      const text =
        e instanceof ApiError && e.status === 429
          ? t("site:account.rateLimited")
          : accountChangeErrorText(t, e);
      if (pageNow() === "gone") return void announceAfterClosing(text);
      if (e instanceof ApiError && e.reason === "wrong_password") {
        setPassword("");
        return refuse(text);
      }
      haptics.error();
      setError(text);
    }
  };

  return (
    <Screen
      header={place === "modal" ? "modal" : "stack"}
      title={t("site:account.delete.heading")}
      headingRef={passwordRef as unknown as RefObject<ViewRef | null>}
      testID="screen-delete-account"
    >
      <View style={{ paddingHorizontal: space.gutter, gap: space.close }}>
        <Text variant="body" testID="delete-body">
          {t("site:account.delete.body")}
        </Text>
        <Text variant="body" testID="delete-on-this-phone">
          {t("account.delete.onThisPhone")}
        </Text>
        <FormPanel inset={false}>
          <TextField
            ref={passwordRef}
            testID="delete-password"
            label={t("site:account.delete.password")}
            error={fieldError}
            liveError={false}
            value={password}
            onChangeText={(v) => {
              setPassword(v);
              setFieldError(null);
            }}
            secureTextEntry
            autoFocus
            autoComplete="current-password"
            textContentType="password"
            returnKeyType="go"
            onSubmitEditing={() => void run()}
          />
          {/* What stops it for another reason stands directly above the button. */}
          {error ? (
            <Notice live="anywhere" tone="error" text={error} testID="delete-error" />
          ) : null}
          {/* Red: the website's colour for what deletes. */}
          <Button
            variant="danger"
            label={t("site:account.delete.submit")}
            busy={busy}
            testID="delete-submit"
            onPress={() => void run()}
          />
          {/* Once asked, it can no longer be kept from here. */}
          <Button
            variant="secondary"
            label={t("account.keepAccount")}
            disabled={busy}
            disabledHint={t("account.deleting")}
            testID="delete-keep"
            onPress={() => router.back()}
          />
        </FormPanel>
      </View>
    </Screen>
  );
}
