/**
 * What the account forms share (Name, Change password, Delete account; DESIGN-1.1 §9.1-4):
 *
 * - A field refused after a submit is not announced. Focus moves to the field, and the field
 *   speaks its error with its own name ("Type your password to confirm, That password is not
 *   right…"), so the error is heard even with hints turned off. The words under the field are
 *   then plain text (no live region): nothing is read twice.
 * - "Are you sure?" before Delete account, the same from Profile and from the Agreement.
 *
 * Until the shared TextField speaks errors with the name itself (S3, M1), the forms pass
 * these props to it and draw the error line here.
 */
import type { ComponentRef, RefObject } from "react";
import { AccessibilityInfo, Alert, TextInput } from "react-native";

import { Text } from "@/components";
import { haptics } from "@/feedback/haptics";
import type { Translate } from "@/i18n";

/** The label a field speaks: its name, and its error when it has one. */
export function fieldA11y(label: string, error: string | null | undefined) {
  return {
    accessibilityLabel: error ? `${label}, ${error}` : label,
    accessibilityHint: undefined,
  } as const;
}

/** The refused field takes the keyboard and the screen reader at once. */
export function focusField(ref: RefObject<ComponentRef<typeof TextInput> | null>): void {
  const field = ref.current;
  if (!field) return;
  field.focus();
  setTimeout(() => {
    const node = ref.current;
    if (node) AccessibilityInfo.sendAccessibilityEvent(node, "focus");
  }, 60);
}

/** The words under a refused field (plain text: the field itself says them). */
export function FieldError({ text, testID }: { text: string | null; testID?: string }) {
  if (!text) return null;
  return (
    <Text
      variant="meta"
      tone="error"
      testID={testID}
      importantForAccessibility="no"
      accessibilityElementsHidden
    >
      {text}
    </Text>
  );
}

/**
 * "Delete your account?" (DESIGN-1.1 §5.4): a native alert the screen reader reads as one,
 * Cancel first, then Delete; a warning haptic as it opens. `onDelete` opens the password
 * screen.
 */
export function confirmDeleteAccount(t: Translate, onDelete: () => void): void {
  haptics.warning();
  Alert.alert(
    t("site:account.delete.confirmTitle"),
    `${t("site:account.delete.confirmBody")}\n\n${t("account.delete.onThisPhone")}`,
    [
      { text: t("site:common.cancel"), style: "cancel" },
      { text: t("site:common.delete"), style: "destructive", onPress: onDelete },
    ],
    { cancelable: true },
  );
}

/** Pure and tested: the website's password rule (12+, upper, lower, number, symbol). */
export function strongPassword(p: string): boolean {
  return (
    p.length >= 12 && /[A-Z]/.test(p) && /[a-z]/.test(p) && /\d/.test(p) && /[^A-Za-z0-9]/.test(p)
  );
}
