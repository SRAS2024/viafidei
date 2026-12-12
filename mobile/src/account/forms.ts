/**
 * What the forms share (Name, Change password, Delete account, Create account, a goal, a
 * milestone, a journal; DESIGN-1.1 §9.1-4).
 *
 * A field refused after a submit is not announced. Focus moves to the field, and the field
 * speaks its error with its own name ("Type your password to confirm, That password is not
 * right…": TextField's `liveError={false}`), so the error is heard even with hints turned off
 * and nothing is read twice.
 */
import type { ComponentRef, RefObject } from "react";
import { AccessibilityInfo, type TextInput } from "react-native";

import { askFirst } from "@/components";
import type { Translate } from "@/i18n";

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

/** "Delete your account?" (DESIGN-1.1 §5.4); `onDelete` opens the password screen. */
export function confirmDeleteAccount(t: Translate, onDelete: () => void): void {
  askFirst(t, {
    title: t("site:account.delete.confirmTitle"),
    body: `${t("site:account.delete.confirmBody")}\n\n${t("account.delete.onThisPhone")}`,
    yes: t("site:common.delete"),
    onYes: onDelete,
  });
}

/** Pure and tested: the website's password rule (8+, upper, lower, number, symbol). */
export function strongPassword(p: string): boolean {
  return (
    p.length >= 8 && /[A-Z]/.test(p) && /[a-z]/.test(p) && /\d/.test(p) && /[^A-Za-z0-9\s]/.test(p)
  );
}
