import { Platform, type AccessibilityProps } from "react-native";

import type { Translate } from "@/i18n";
import { comma } from "@/i18n/typography";

/** The parts of a control's props that say what it is and how it stands. */
type Said = Pick<
  AccessibilityProps,
  | "accessibilityRole"
  | "accessibilityState"
  | "accessibilityValue"
  | "aria-busy"
  | "aria-checked"
  | "aria-disabled"
  | "aria-expanded"
  | "aria-selected"
>;

/**
 * Roles iOS has no trait for, which React Native says in words there, and what they are on iOS
 * instead: one of several choices is a button, as the system's own segments and rows are; a box is
 * nothing that iOS knows, so that the app's own word for it is the only one.
 */
const WORDS_ONLY = { radio: "button", checkbox: "none" } as const;
const isWordsOnly = (role: string | undefined): role is keyof typeof WORDS_ONLY =>
  role === "radio" || role === "checkbox";

/**
 * Pure and tested: what a control tells VoiceOver about itself, in the app's language. Every
 * control does this through Focusable, so a component gives its role and state as on Android.
 *
 * React Native puts the words "checkbox", "radio button", "checked", "unchecked", "expanded" and
 * "busy" into an element's value by itself, and the framework it ships has them in English only,
 * whatever the phone's language. So on iPhone and iPad it is given none of them:
 * - what iOS has a trait for stays one (selected, dimmed), and VoiceOver names it itself, in its
 *   own language, as it does "button"; the chosen one of several is only that: selected;
 * - the rest is the element's value, in the app's words: "checkbox, checked", "on", "expanded",
 *   "busy", and after them what the control says besides (a row's value, why a box was refused).
 * A switch is left alone: iOS says on and off for it.
 *
 * Null where nothing has to change, and on Android, where TalkBack has all these words.
 */
export function stateInWords(props: Said, t: Translate, os: string = Platform.OS): Said | null {
  const role = props.accessibilityRole;
  if (os !== "ios" || role === "switch") return null;
  const given = props.accessibilityState;
  const checked = props["aria-checked"] ?? given?.checked;
  const expanded = props["aria-expanded"] ?? given?.expanded;
  const busy = props["aria-busy"] ?? given?.busy;
  const worded = isWordsOnly(role);
  if (!worded && checked === undefined && expanded === undefined && busy === undefined) return null;

  const ticked = checked === true;
  const choice = role === "radio";
  const words = [
    role === "checkbox" ? t(ticked ? "a11y.box.checked" : "a11y.box.unchecked") : null,
    checked !== undefined && !worded ? t(ticked ? "a11y.on" : "a11y.off") : null,
    expanded === undefined ? null : t(expanded ? "a11y.expanded" : "a11y.collapsed"),
    busy ? t("a11y.busy") : null,
    props.accessibilityValue?.text,
  ].filter(Boolean);
  const selected = props["aria-selected"] ?? given?.selected ?? (choice ? ticked : undefined);
  const disabled = props["aria-disabled"] ?? given?.disabled;
  return {
    accessibilityRole: worded ? WORDS_ONLY[role] : role,
    accessibilityState: {
      ...(selected === undefined ? null : { selected }),
      ...(disabled === undefined ? null : { disabled }),
    },
    accessibilityValue:
      words.length > 0 ? { text: words.join(comma(t.locale)) } : props.accessibilityValue,
    "aria-busy": undefined,
    "aria-checked": undefined,
    "aria-disabled": undefined,
    "aria-expanded": undefined,
    "aria-selected": undefined,
  };
}

/**
 * Pure and tested: the one stop that stands for what is still coming (a page's outlines). Its name
 * says that it is loading, so on iOS the state is not said besides (stateInWords: it would be
 * English); TalkBack has the state from Android.
 */
export function loadingA11y(label: string, os: string = Platform.OS) {
  return {
    accessible: true,
    accessibilityRole: "progressbar",
    accessibilityLabel: label,
    accessibilityState: os === "ios" ? undefined : { busy: true },
  } as const;
}
