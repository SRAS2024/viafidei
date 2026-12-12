/** What a screen reader is told about a control, for tests that only care how it stands. */
import { Platform } from "react-native";

import { deviceLocaleTags, resolveLocale, translatorFor } from "@/i18n";
import { comma } from "@/i18n/typography";
import { useSettings } from "@/store/settings";

type Control = { props: Record<string, unknown> };
type State = {
  checked?: boolean;
  expanded?: boolean;
  busy?: boolean;
  selected?: boolean;
  disabled?: boolean;
};

/**
 * How a control stands. Android is given the states themselves; on iPhone and iPad a tick, a
 * fold-out and "busy" are words of the control's value in the app's language (src/a11y/state.ts;
 * the words themselves are held by voice-states.test.tsx), and only `selected` and `disabled` are
 * states.
 */
export function stands({ props }: Control): State {
  const state = { ...(props.accessibilityState as State | undefined) };
  const t = translatorFor(resolveLocale(useSettings.getState().locale, deviceLocaleTags()));
  const mark = comma(t.locale);
  const value = (props.accessibilityValue as { text?: string } | undefined)?.text ?? "";
  const says = (words: string) => `${mark}${value}${mark}`.includes(`${mark}${words}${mark}`);
  if (says(t("a11y.box.checked")) || says(t("a11y.on"))) state.checked = true;
  if (says(t("a11y.box.unchecked")) || says(t("a11y.off"))) state.checked = false;
  if (says(t("a11y.expanded"))) state.expanded = true;
  if (says(t("a11y.collapsed"))) state.expanded = false;
  if (says(t("a11y.busy"))) state.busy = true;
  return state;
}

type Place = {
  getAllByRole: (role: string) => Control[];
  getAllByLabelText: (label: RegExp) => Control[];
};

/** The choices of a group (one of them selected): on iPhone and iPad, buttons that may be selected. */
export const choicesIn = (place: Place): Control[] =>
  place.getAllByRole("button").filter((b) => stands(b).selected !== undefined);

/** The boxes to tick: on iPhone and iPad, what says that it is a checkbox. */
export const boxesIn = (place: Place): Control[] =>
  place
    .getAllByLabelText(/./)
    .filter((b) => b.props.accessibilityRole === "none" && stands(b).checked !== undefined);

/** An element as the testing library gives it. */
export type Host = {
  type: string;
  props: Record<string, unknown>;
  children: (Host | string)[];
};

/** (A space that only keeps two words on one line is a space to the ear.) */
const wordsOf = (node: Host | string): string =>
  typeof node === "string" ? node.replace(/\u00a0/g, " ") : node.children.map(wordsOf).join("");

/**
 * The stops of a screen reader inside `root`, in order, by what each is called. TalkBack says the
 * name of a group of choices as it goes into it ("(Speed)"); iOS knows no such group, and
 * VoiceOver says nothing there.
 */
export function stopsIn(root: unknown): string[] {
  const android = Platform.OS === "android";
  const stops: string[] = [];
  const walk = (node: Host | string): void => {
    if (typeof node === "string") return;
    const p = node.props;
    if (p["aria-hidden"] === true) return;
    if (
      android
        ? p.importantForAccessibility === "no-hide-descendants"
        : p.accessibilityElementsHidden
    )
      return;
    const text = node.type === "Text";
    const named = (p.accessibilityLabel ?? p["aria-label"]) as string | undefined;
    if (p.accessible ?? text) {
      if (!(android && p.importantForAccessibility === "no")) stops.push(named ?? wordsOf(node));
      return;
    }
    if (android && p.accessibilityRole === "radiogroup" && named) stops.push(`(${named})`);
    node.children.forEach(walk);
  };
  walk(root as Host);
  return stops;
}
