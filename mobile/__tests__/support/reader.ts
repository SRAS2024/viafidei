/** What a screen reader is told about a control, for tests that only care how it stands. */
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
