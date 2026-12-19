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

type Place<C extends Control> = {
  getAllByRole: (role: string) => C[];
  getAllByLabelText: (label: RegExp) => C[];
};

/** The choices of a group (one of them selected): on iPhone and iPad, buttons that may be selected. */
export const choicesIn = <C extends Control>(place: Place<C>): C[] =>
  place.getAllByRole("button").filter((b) => stands(b).selected !== undefined);

/** The boxes to tick: on iPhone and iPad, what says that it is a checkbox. */
export const boxesIn = <C extends Control>(place: Place<C>): C[] =>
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

/** Where a screen reader stops: what is said there, and in which language (none: the app's). */
export type Stop = { name: string; language: string | undefined };

/**
 * The stops of a screen reader inside `root`, in order. TalkBack says the name of a group of
 * choices as it goes into it ("(Speed)"); iOS knows no such group, and VoiceOver says nothing
 * there.
 */
export function readIn(root: unknown): Stop[] {
  const android = Platform.OS === "android";
  const stops: Stop[] = [];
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
    const language = p.accessibilityLanguage as string | undefined;
    if (p.accessible ?? text) {
      if (!(android && p.importantForAccessibility === "no")) {
        stops.push({ name: named ?? wordsOf(node), language });
      }
      return;
    }
    if (android && p.accessibilityRole === "radiogroup" && named) {
      stops.push({ name: `(${named})`, language });
    }
    node.children.forEach(walk);
  };
  walk(root as Host);
  return stops;
}

/** The same, only by what each stop is called. */
export const stopsIn = (root: unknown): string[] => readIn(root).map((stop) => stop.name);

/**
 * Where TalkBack starts in a window it has just opened, by itself (heard on the Pixel, TalkBack 15;
 * r4 sac, round 3): it says the window's title, the window's first text (`title`), then starts on
 * the first stop that does not say that title.
 */
export const talkBackStartIn = (root: unknown, title: string): string | undefined =>
  stopsIn(root).find((name) => name !== title);
