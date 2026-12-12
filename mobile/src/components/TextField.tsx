import { useEffect, useRef, useState, type ComponentRef, type ReactNode, type Ref } from "react";
import { Platform, TextInput, useWindowDimensions, View, type TextInputProps } from "react-native";

import { spokenTogether } from "@/a11y";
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

type Kind = Pick<TextInputProps, "autoComplete" | "textContentType">;
const isExact = ({ autoComplete, textContentType }: Kind): boolean =>
  EXACT.has(autoComplete ?? "") || EXACT.has(textContentType ?? "");

/** What the iPhone's Smart Punctuation writes (in the keyboard's language), and what was typed. */
const QUOTES = new Map([
  ...[..."\u2018\u2019\u201A\u2039\u203A"].map((quote) => [quote, "'"] as const),
  ...[..."\u201C\u201D\u201E\u00AB\u00BB"].map((quote) => [quote, '"'] as const),
]);
const JOINED = new Map([
  ["\u2013", "--"],
  ["\u2014", "--"],
  ["\u2026", "..."],
]);

/**
 * Pure and tested: a field's text after one more key on the iPhone, letter for letter. Its
 * Smart Punctuation makes a curly quote of a straight one and a dash of two hyphens, and React
 * Native has no way to turn it off for a field; in a password, or an address such as
 * o'brien@example.org, they are other characters. `before` is the text as the page has it, and
 * the field may not have been given that yet when the next key comes. What is pasted or filled
 * in comes as more than one character, and stays as it is.
 */
export function asTyped(before: string, after: string): string {
  let start = 0;
  while (start < before.length && before[start] === after[start]) start += 1;
  let end = 0;
  while (
    end < Math.min(before.length, after.length) - start &&
    before[before.length - 1 - end] === after[after.length - 1 - end]
  ) {
    end += 1;
  }
  const gone = before.slice(start, before.length - end);
  const come = after.slice(start, after.length - end);
  const plain = [...come].map((c) => QUOTES.get(c) ?? JOINED.get(c) ?? c).join("");
  const oneKey = plain.startsWith(gone) && plain.length <= gone.length + 1;
  return oneKey || QUOTES.has(come)
    ? after.slice(0, start) + plain + after.slice(after.length - end)
    : after;
}

/**
 * Pure and tested: what the keyboard does with a field, unless the field says otherwise.
 * - In an address, a password or a code it corrects, capitalizes and marks nothing, also while
 *   the password is shown: "jose" stays "jose". Nor does the iPhone put a space beside what is
 *   pasted.
 * - Next moves on to the following field with the keyboard up (the field's `onSubmitEditing`
 *   says which), where React Native would close it first.
 */
export function typingDefaults(
  props: Kind & Pick<TextInputProps, "returnKeyType">,
): Pick<
  TextInputProps,
  "autoCapitalize" | "autoCorrect" | "spellCheck" | "smartInsertDelete" | "submitBehavior"
> {
  return {
    ...(isExact(props)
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
    hint: error ? spokenTogether(error, hint) : hint || undefined,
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
  onChangeText,
  ...rest
}: TextFieldProps) {
  const { colors, minTarget } = useTheme();
  const { fontScale } = useWindowDimensions();
  const [focused, setFocused] = useState(false);
  const a11y = fieldA11y(label, error, hint, liveError);
  // The text as the page has it, also between a key and the drawing that follows it.
  const known = useRef("");
  useEffect(() => {
    known.current = rest.value ?? "";
  }, [rest.value]);
  // (While a password is hidden the iPhone writes what is typed.)
  const letterForLetter = Platform.OS === "ios" && isExact(rest) && !rest.secureTextEntry;
  const changed = (text: string) => {
    known.current = letterForLetter ? asTyped(known.current, text) : text;
    onChangeText?.(known.current);
  };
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
      onChangeText={changed}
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
