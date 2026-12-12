import { useRef, useState, type ComponentRef } from "react";
import { TextInput } from "react-native";

import { announceAfterClosing } from "@/a11y";
import { saveName } from "@/account";
import { focusField, nameProblem } from "@/account/forms";
import { accountErrorText } from "@/account/messages";
import { ApiError, refusedField } from "@/api/errors";
import { Button, FormPanel, Notice, Screen, TextField } from "@/components";
import { haptics } from "@/feedback/haptics";
import { useT } from "@/i18n";
import { useNav } from "@/routes/nav";
import { usePageNow } from "@/routes/usePageNow";
import { useAccount } from "@/store/account";
import { saidElsewhere } from "@/sync/account";

/**
 * Profile settings → Name (PATCH /me): the first and last name the website's profile shows too.
 * Saved, the screen closes and "Saved" is said once the page under it is named. `place`: "stack"
 * slid in with Back (1.4, in Profile's own stack), "modal" over the tabs with Close.
 */
export function ChangeName({ place }: { place: "stack" | "modal" }) {
  const t = useT();
  const router = useNav();
  const user = useAccount((a) => a.user);
  const [first, setFirst] = useState(user?.firstName ?? "");
  const [last, setLast] = useState(user?.lastName ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [field, setField] = useState<{ which: "first" | "last"; text: string } | null>(null);
  const firstRef = useRef<ComponentRef<typeof TextInput>>(null);
  const lastRef = useRef<ComponentRef<typeof TextInput>>(null);
  // One save at a time: a second press before the page is drawn again sends nothing more.
  const saving = useRef(false);
  const pageNow = usePageNow();

  /** The field says it, with the cursor on it; under another page it is said once that is named. */
  const refuse = (which: "first" | "last", text: string) => {
    haptics.error();
    setField({ which, text });
    if (pageNow() === "open") focusField(which === "first" ? firstRef : lastRef);
    else announceAfterClosing(text);
  };
  const corrected = (which: "first" | "last") => setField((f) => (f?.which === which ? null : f));

  const save = async () => {
    if (saving.current) return;
    setError(null);
    setField(null);
    const firstWrong = nameProblem(t, first, "account.name.required");
    if (firstWrong) return refuse("first", firstWrong);
    const lastWrong = nameProblem(t, last, "account.name.required");
    if (lastWrong) return refuse("last", lastWrong);
    saving.current = true;
    setBusy(true);
    try {
      await saveName(first, last);
      haptics.success();
      if (pageNow() === "open") router.back();
      announceAfterClosing(t("account.saved"));
    } catch (e) {
      if (saidElsewhere(e)) return;
      const noName =
        e instanceof ApiError && e.reason === "placeholder_name"
          ? "first"
          : refusedField(e, { firstName: "first", lastName: "last" } as const);
      const text = noName ? t("account.error.placeholderName") : accountErrorText(t, e);
      if (pageNow() === "gone") return void announceAfterClosing(text);
      if (noName) return refuse(noName, text);
      haptics.error();
      setError(text);
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };

  const firstError = field?.which === "first" ? field.text : null;
  const lastError = field?.which === "last" ? field.text : null;
  return (
    <Screen header={place} title={t("account.name.title")} testID="screen-name">
      <FormPanel>
        <TextField
          ref={firstRef}
          testID="name-first"
          label={t("site:auth.firstName")}
          error={firstError}
          liveError={false}
          value={first}
          onChangeText={(v) => {
            setFirst(v);
            corrected("first");
          }}
          autoComplete="given-name"
          textContentType="givenName"
          autoCapitalize="words"
          returnKeyType="next"
          onSubmitEditing={() => lastRef.current?.focus()}
        />
        <TextField
          ref={lastRef}
          testID="name-last"
          label={t("site:auth.lastName")}
          error={lastError}
          liveError={false}
          value={last}
          onChangeText={(v) => {
            setLast(v);
            corrected("last");
          }}
          autoComplete="family-name"
          textContentType="familyName"
          autoCapitalize="words"
          returnKeyType="done"
          onSubmitEditing={() => void save()}
        />
        {/* What stops the save as a whole stands directly above the button. */}
        {error ? <Notice live="anywhere" tone="error" text={error} testID="name-error" /> : null}
        <Button
          label={t("site:common.save")}
          busy={busy}
          testID="name-save"
          onPress={() => void save()}
        />
      </FormPanel>
    </Screen>
  );
}
