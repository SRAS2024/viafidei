import type { ComponentRef, Ref } from "react";
import { Platform, View, type StyleProp, type ViewStyle } from "react-native";

import { spokenTogether } from "@/a11y";
import { useTheme } from "@/theme";
import { border, siteRadius, space } from "@/theme/tokens";
import { Focusable } from "./Focusable";
import { Icon } from "./Icon";
import { Text } from "./Text";
import { WaitsLine } from "./WaitsLine";

/**
 * Pure and tested: how a checkbox with an error is spoken. VoiceOver hears the error after
 * the state ("…, checkbox, not checked, Check this box to continue."), as its value (Focusable
 * puts the state before it); TalkBack with the label, as its next sentence, because on Android a
 * value that later goes away would also take the label's spoken text with it.
 */
export function checkboxA11y(label: string, error: string | null | undefined, os = Platform.OS) {
  if (os === "ios") {
    return { accessibilityLabel: label, accessibilityValue: error ? { text: error } : undefined };
  }
  return { accessibilityLabel: spokenTogether(label, error) };
}

/** The drawn box's side, in points. */
export const CHECK_MARK = 26;

/**
 * The drawn box alone: a tick as well as a fill, so the state never depends on colour alone.
 * The control that holds it says its state (Checkbox, and the agreement control's TermsCheck).
 */
export function CheckMark({
  checked,
  error = false,
  style,
}: {
  checked: boolean;
  error?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  return (
    <View
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      style={[
        {
          width: CHECK_MARK,
          height: CHECK_MARK,
          borderRadius: siteRadius.control,
          borderWidth: border.focusRing,
          // Unticked, the control edge colour (3:1 on the page); in error, the error colour
          // for text, so the edge keeps 3:1 against dark paper too; ticked, the blue fill
          // (with the light edge in dark).
          borderColor: checked
            ? (colors.accentEdge ?? colors.accent)
            : error
              ? colors.errorText
              : colors.ruleControl,
          backgroundColor: checked ? colors.accent : colors.surfaceInput,
          alignItems: "center",
          justifyContent: "center",
        },
        style,
      ]}
    >
      {checked ? <Icon name="check" size={18} color={colors.onAccent} /> : null}
    </View>
  );
}

/**
 * A native checkbox (role checkbox, state checked): the whole row is one stop that reads
 * the full sentence, then "checkbox, checked" / "not checked", in the app's language on iPhone
 * and iPad too (Focusable). The mark is drawn with a
 * tick as well as a fill, so the state never depends on colour alone. `error` is drawn
 * right under the sentence (and the box's edge turns red) and is spoken with the box.
 * `note` is a short line under it ("Not in your account yet"), spoken with it.
 * `disabled` is a box that can only be read (the steps of a finished goal): its words and its
 * mark keep their full ink, and the screen reader says that it cannot be changed.
 */
export function Checkbox({
  ref,
  label,
  note,
  checked,
  onChange,
  error,
  disabled = false,
  testID,
}: {
  ref?: Ref<ComponentRef<typeof View>>;
  label: string;
  note?: string | null;
  checked: boolean;
  onChange: (v: boolean) => void;
  error?: string | null;
  disabled?: boolean;
  testID?: string;
}) {
  const { minTarget } = useTheme();
  return (
    <Focusable
      ref={ref}
      testID={testID}
      accessibilityRole="checkbox"
      {...checkboxA11y(note ? `${label}. ${note}` : label, error)}
      accessibilityState={disabled ? { checked, disabled } : { checked }}
      disabled={disabled || undefined}
      onPress={() => onChange(!checked)}
      style={{
        minHeight: minTarget,
        flexDirection: "row",
        alignItems: "flex-start",
        gap: space.close,
        paddingVertical: space.tight,
      }}
    >
      <CheckMark checked={checked} error={Boolean(error)} style={{ marginTop: 2 }} />
      <View style={{ flex: 1, gap: space.hair }}>
        {/* A control's words: large, but capped where a long word would break in two. */}
        <Text variant="note" maxFontSizeMultiplier={2.4}>
          {label}
        </Text>
        {note ? <WaitsLine text={note} /> : null}
        {error ? (
          <Text variant="meta" tone="error" testID={testID ? `${testID}-error` : undefined}>
            {error}
          </Text>
        ) : null}
      </View>
    </Focusable>
  );
}
