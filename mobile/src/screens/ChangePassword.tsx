import { useRef, useState, type ComponentRef } from "react";
import { TextInput } from "react-native";

import { announce, announceAfterClosing } from "@/a11y";
import { changePassword, passwordMayHaveChanged } from "@/account";
import { FieldError, fieldA11y, focusField, strongPassword } from "@/account/forms";
import { accountErrorText } from "@/account/messages";
import { ApiError } from "@/api/errors";
import { Button, FormPanel, Notice, Screen, Text, TextField } from "@/components";
import { haptics } from "@/feedback/haptics";
import { useT } from "@/i18n";
import { useNav } from "@/routes/nav";
import { usePageNow } from "@/routes/usePageNow";
import { saidElsewhere } from "@/sync/account";

type Field = "current" | "next" | "again";

/**
 * Profile settings → Change password (POST /me/password), in the website's words. Every other
 * device and browser is signed out; this one stays. A refused field takes the focus and speaks
 * its error with its name; nothing else is announced. `place`: "stack" slid in with Back (1.4,
 * in Profile's own stack), "modal" over the tabs with Close.
 */
export function ChangePassword({ place }: { place: "stack" | "modal" }) {
  const t = useT();
  const router = useNav();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [field, setField] = useState<{ which: Field; text: string } | null>(null);
  const currentRef = useRef<ComponentRef<typeof TextInput>>(null);
  const nextRef = useRef<ComponentRef<typeof TextInput>>(null);
  const againRef = useRef<ComponentRef<typeof TextInput>>(null);
  // One change at a time: sent twice, the second would be refused for the old password.
  const sending = useRef(false);
  const pageNow = usePageNow();

  const refuse = (which: Field, text: string) => {
    haptics.error();
    setField({ which, text });
    focusField(which === "current" ? currentRef : which === "next" ? nextRef : againRef);
  };

  const submit = async () => {
    if (sending.current) return;
    setError(null);
    setField(null);
    if (!current) return refuse("current", t("account.passwordMissing"));
    if (!strongPassword(next)) return refuse("next", t("site:auth.weakPassword"));
    if (again !== next) return refuse("again", t("site:auth.mismatch"));
    sending.current = true;
    setBusy(true);
    try {
      await changePassword(current, next);
      setCurrent("");
      setNext("");
      setAgain("");
      haptics.success();
      if (pageNow() === "open") router.back();
      announceAfterClosing(t("site:account.password.changed"));
    } catch (e) {
      if (saidElsewhere(e)) return;
      const reason = e instanceof ApiError ? e.reason : undefined;
      const text =
        reason === "wrong_password"
          ? // Refused for the old password after an answer was lost: the new one may be in force.
            t(
              passwordMayHaveChanged()
                ? "account.passwordMaybeChanged"
                : "site:account.password.wrongCurrent",
            )
          : reason === "weak_password"
            ? t("site:auth.weakPassword")
            : e instanceof ApiError && e.status === 429
              ? t("site:account.rateLimited")
              : accountErrorText(t, e);
      const now = pageNow();
      if (now === "gone") return announce(text);
      if (reason === "wrong_password") setCurrent("");
      if (reason === "wrong_password" && now === "open") return refuse("current", text);
      if (reason === "weak_password" && now === "open") return refuse("next", text);
      haptics.error();
      setError(text);
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  const errorOf = (which: Field) => (field?.which === which ? field.text : null);
  const toggle = (
    <Button
      variant="quiet"
      label={show ? t("site:auth.hidePassword") : t("site:auth.showPassword")}
      onPress={() => setShow((v) => !v)}
      testID="password-show"
    />
  );
  return (
    <Screen header={place} title={t("site:account.password.heading")} testID="screen-password">
      <FormPanel>
        {error ? <Notice live tone="error" text={error} testID="password-error" /> : null}
        <TextField
          ref={currentRef}
          testID="password-current"
          label={t("site:account.password.current")}
          {...fieldA11y(t("site:account.password.current"), errorOf("current"))}
          value={current}
          onChangeText={setCurrent}
          secureTextEntry={!show}
          autoCapitalize="none"
          autoComplete="current-password"
          textContentType="password"
          returnKeyType="next"
          onSubmitEditing={() => nextRef.current?.focus()}
          maxLength={200}
          labelAction={toggle}
        />
        <FieldError text={errorOf("current")} testID="password-current-error" />
        <TextField
          ref={nextRef}
          testID="password-new"
          label={t("site:auth.reset.newPassword")}
          {...fieldA11y(t("site:auth.reset.newPassword"), errorOf("next"))}
          value={next}
          onChangeText={setNext}
          secureTextEntry={!show}
          autoCapitalize="none"
          autoComplete="new-password"
          textContentType="newPassword"
          passwordRules="minlength: 8; required: lower; required: upper; required: digit; required: special;"
          returnKeyType="next"
          onSubmitEditing={() => againRef.current?.focus()}
          maxLength={200}
        />
        {errorOf("next") ? (
          <FieldError text={errorOf("next")} testID="password-new-error" />
        ) : (
          <Text variant="meta" tone="faint">
            {t("site:auth.passwordRequirements")}
          </Text>
        )}
        <TextField
          ref={againRef}
          testID="password-again"
          label={t("site:auth.reset.confirmPassword")}
          {...fieldA11y(t("site:auth.reset.confirmPassword"), errorOf("again"))}
          value={again}
          onChangeText={setAgain}
          secureTextEntry={!show}
          autoCapitalize="none"
          autoComplete="new-password"
          textContentType="newPassword"
          returnKeyType="go"
          onSubmitEditing={() => void submit()}
          maxLength={200}
        />
        <FieldError text={errorOf("again")} testID="password-again-error" />
        <Button
          label={t("site:account.password.submit")}
          busy={busy}
          testID="password-submit"
          onPress={() => void submit()}
        />
      </FormPanel>
    </Screen>
  );
}
