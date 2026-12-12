import { useState, type ComponentRef, type ReactNode, type Ref } from "react";
import { TextInput, useWindowDimensions, View, type TextInputProps } from "react-native";

import { useTheme } from "@/theme";
import { border, fonts, siteRadius, space, type } from "@/theme/tokens";
import { FieldLabel } from "./Eyebrow";
import { Text } from "./Text";

export type TextFieldProps = Omit<TextInputProps, "style" | "ref"> & {
  ref?: Ref<ComponentRef<typeof TextInput>>;
  label: string;
  hint?: string;
  error?: string | null;
  /**
   * A text action drawn at the right of the label's line ("Show password", as the website's
   * form). It comes after the field for the screen reader, as on the website.
   */
  labelAction?: ReactNode;
  /**
   * 1.1 (DESIGN-1.1 §9.1-4). true (default): an error shown while typing is said by the line
   * under the field (a polite live region) and the field's hint carries it, as in 1.0.
   * false: after a submit the screen moves focus to the field, so nothing is announced: the
   * field speaks the error with its name ("Password, That password is not right"), heard even
   * with hints turned off, the hint keeps only the help text, and the line under the field is
   * drawn only (never read twice).
   */
  liveError?: boolean;
  /** A multiline field's least height, in points (a journal opens as a page to write on). */
  minHeight?: number;
};

/** The fields whose text is taken letter for letter: an address, a password, a code. */
const EXACT = new Set([
  "username",
  "email",
  "emailAddress",
  "password",
  "current-password",
  "new-password",
  "newPassword",
  "one-time-code",
  "oneTimeCode",
  "sms-otp",
]);

/**
 * Pure and tested: what the keyboard does with a field, unless the field says otherwise.
 * - In an address, a password or a code it corrects, capitalizes and marks nothing, also while
 *   the password is shown: "jose" stays "jose". Nor does the iPhone put a space beside what is
 *   pasted.
 * - Next moves on to the following field with the keyboard up (the field's `onSubmitEditing`
 *   says which), where React Native would close it first.
 */
export function typingDefaults(
  props: Pick<TextInputProps, "autoComplete" | "textContentType" | "returnKeyType">,
): Pick<
  TextInputProps,
  "autoCapitalize" | "autoCorrect" | "spellCheck" | "smartInsertDelete" | "submitBehavior"
> {
  const exact = EXACT.has(props.autoComplete ?? "") || EXACT.has(props.textContentType ?? "");
  return {
    ...(exact
      ? { autoCapitalize: "none", autoCorrect: false, spellCheck: false, smartInsertDelete: false }
      : null),
    ...(props.returnKeyType === "next" ? { submitBehavior: "submit" } : null),
  };
}

/** Pure and tested: what the field says for its name, error and help text. */
export function fieldA11y(
  label: string,
  error: string | null | undefined,
  hint: string | undefined,
  liveError: boolean,
): { label: string; hint: string | undefined; errorLive: boolean; errorHidden: boolean } {
  if (error && !liveError) {
    return { label: `${label}, ${error}`, hint, errorLive: false, errorHidden: true };
  }
  return {
    label,
    hint: [error, hint].filter(Boolean).join(". ") || undefined,
    errorLive: Boolean(error),
    errorHidden: false,
  };
}

/**
 * A labelled field (the website's .vf-label over .vf-input): the name is drawn above in Inter
 * 500 and spoken with the field; a hint under it; an error replaces the hint and is spoken
 * once.
 */
export function TextField({
  ref,
  label,
  hint,
  error,
  labelAction,
  liveError = true,
  minHeight,
  onFocus,
  onBlur,
  ...rest
}: TextFieldProps) {
  const { colors, minTarget } = useTheme();
  const { fontScale } = useWindowDimensions();
  const [focused, setFocused] = useState(false);
  const a11y = fieldA11y(label, error, hint, liveError);
  const input = (
    <TextInput
      ref={ref}
      accessibilityLabel={a11y.label}
      accessibilityHint={a11y.hint}
      aria-invalid={Boolean(error)}
      placeholderTextColor={colors.inkFaint}
      selectionColor={colors.accent}
      onFocus={(e) => {
        setFocused(true);
        onFocus?.(e);
      }}
      onBlur={(e) => {
        setFocused(false);
        onBlur?.(e);
      }}
      style={{
        // A message field opens as a box for a few lines, as the website's textarea.
        minHeight: rest.multiline ? (minHeight ?? 132) : minTarget,
        paddingHorizontal: space.close + 2,
        paddingVertical: rest.multiline ? space.close - 2 : space.tight,
        fontFamily: fonts.sans,
        fontSize: type.input.size,
        color: colors.ink,
        backgroundColor: colors.surfaceInput,
        borderRadius: siteRadius.control,
        // A 2 pt edge while typing (the website's ring) or in error; an edge is drawn inside
        // the box, so the field keeps its size.
        borderWidth: focused || error ? border.focusRing : border.hairline,
        // The error colour for text: the edge keeps 3:1 against dark paper too.
        borderColor: error ? colors.errorText : focused ? colors.focusRing : colors.ruleControl,
      }}
      {...typingDefaults(rest)}
      {...rest}
    />
  );
  return (
    <View style={{ gap: space.hair + 2 }}>
      {labelAction ? (
        // Drawn label first; in the tree the field comes first, so the screen reader meets
        // the field and then the action.
        <View style={{ flexDirection: "column-reverse", gap: space.hair }}>
          {input}
          <View
            style={
              // With large text the action goes under the name, so neither is squeezed.
              fontScale > 1.3
                ? { alignItems: "flex-start", gap: space.hair }
                : {
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: space.tight,
                  }
            }
          >
            <View style={{ flexShrink: 1 }}>
              <FieldLabel>{label}</FieldLabel>
            </View>
            {/* A full 44 pt target (Android delivers no touch outside a parent's bounds, so
                it is not pulled into the label's line height). */}
            {labelAction}
          </View>
        </View>
      ) : (
        <>
          <FieldLabel>{label}</FieldLabel>
          {input}
        </>
      )}
      {hint && !error ? (
        <Text
          variant="meta"
          tone="faint"
          importantForAccessibility="no"
          accessibilityElementsHidden
        >
          {hint}
        </Text>
      ) : null}
      {error ? (
        <Text
          variant="meta"
          tone="error"
          testID={rest.testID ? `${rest.testID}-error` : undefined}
          accessibilityLiveRegion={a11y.errorLive ? "polite" : "none"}
          {...(a11y.errorHidden
            ? { importantForAccessibility: "no" as const, accessibilityElementsHidden: true }
            : null)}
        >
          {error}
        </Text>
      ) : null}
    </View>
  );
}
