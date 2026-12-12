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
import type { MessageKey, Translate } from "@/i18n";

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

/**
 * The most the server takes (the website's src/lib/auth/schemas.ts). A field never cuts what is
 * typed or pasted: a longer text is refused in words, with both numbers.
 */
export const NAME_MAX_LENGTH = 80;
export const PASSWORD_MAX_LENGTH = 256;

/** The website's password rule, for the password manager that makes one up. */
export const PASSWORD_RULES =
  "minlength: 8; required: lower; required: upper; required: digit; required: special;";

/** Pure and tested: the website's password rule (8 to 256, upper, lower, number, symbol). */
export function strongPassword(p: string): boolean {
  return (
    p.length >= 8 &&
    p.length <= PASSWORD_MAX_LENGTH &&
    /[A-Z]/.test(p) &&
    /[a-z]/.test(p) &&
    /\d/.test(p) &&
    /[^A-Za-z0-9\s]/.test(p)
  );
}

/** Pure and tested: more than the server takes, in words, or null. */
function tooLong(t: Translate, text: string, max: number): string | null {
  return text.length > max ? t("error.tooLong", { count: text.length, max }) : null;
}

/** Pure and tested: what is wrong with a first or last name (`missing` says it is empty), or null. */
export function nameProblem(t: Translate, name: string, missing: MessageKey): string | null {
  const kept = name.trim();
  return kept ? tooLong(t, kept, NAME_MAX_LENGTH) : t(missing);
}

/** Pure and tested: why a password somebody has already cannot be right, or null. */
export function passwordProblem(t: Translate, password: string): string | null {
  return password ? tooLong(t, password, PASSWORD_MAX_LENGTH) : t("account.passwordMissing");
}

/** Pure and tested: why a password cannot be a new one, or null. */
export function newPasswordProblem(t: Translate, password: string): string | null {
  return (
    tooLong(t, password, PASSWORD_MAX_LENGTH) ??
    (strongPassword(password) ? null : t("site:auth.weakPassword"))
  );
}
