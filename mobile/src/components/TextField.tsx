import { useState, type ComponentRef, type Ref } from "react";
import { TextInput, View, type TextInputProps } from "react-native";

import { useTheme } from "@/theme";
import { border, fonts, radius, space, type } from "@/theme/tokens";
import { Text } from "./Text";

export type TextFieldProps = Omit<TextInputProps, "style" | "ref"> & {
  ref?: Ref<ComponentRef<typeof TextInput>>;
  label: string;
  hint?: string;
  error?: string | null;
};

/** A labelled field: the label is drawn above and spoken with the field; an error is spoken once. */
export function TextField({ ref, label, hint, error, onFocus, onBlur, ...rest }: TextFieldProps) {
  const { colors, minTarget } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: space.hair + 2 }}>
      <Text
        variant="label"
        weight="medium"
        uppercase
        tone="soft"
        importantForAccessibility="no"
        accessibilityElementsHidden
      >
        {label}
      </Text>
      <TextInput
        ref={ref}
        accessibilityLabel={label}
        accessibilityHint={[error, hint].filter(Boolean).join(". ") || undefined}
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
          minHeight: minTarget,
          paddingHorizontal: space.close,
          paddingVertical: space.tight,
          fontFamily: fonts.sans,
          fontSize: type.input.size,
          color: colors.ink,
          backgroundColor: colors.surfaceInput,
          borderRadius: radius.control,
          borderWidth: focused ? border.focusRing : border.hairline,
          // The error colour for text: the edge keeps 3:1 against dark paper too.
          borderColor: error ? colors.errorText : focused ? colors.focusRing : colors.ruleControl,
        }}
        {...rest}
      />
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
        <Text variant="meta" tone="error" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}
