import { useState, type ComponentRef, type ReactNode, type Ref } from "react";
import { TextInput, useWindowDimensions, View, type TextInputProps } from "react-native";

import { useTheme } from "@/theme";
import { border, fonts, radius, space, type } from "@/theme/tokens";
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
};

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
  onFocus,
  onBlur,
  ...rest
}: TextFieldProps) {
  const { colors, minTarget } = useTheme();
  const { fontScale } = useWindowDimensions();
  const [focused, setFocused] = useState(false);
  const input = (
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
        // A message field opens as a box for a few lines, as the website's textarea.
        minHeight: rest.multiline ? 132 : minTarget,
        paddingHorizontal: space.close + 2,
        paddingVertical: rest.multiline ? space.close - 2 : space.tight,
        fontFamily: fonts.sans,
        fontSize: type.input.size,
        color: colors.ink,
        backgroundColor: colors.surfaceInput,
        borderRadius: radius.control,
        // A 2 pt edge while typing (the website's ring) or in error; an edge is drawn inside
        // the box, so the field keeps its size.
        borderWidth: focused || error ? border.focusRing : border.hairline,
        // The error colour for text: the edge keeps 3:1 against dark paper too.
        borderColor: error ? colors.errorText : focused ? colors.focusRing : colors.ruleControl,
      }}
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
        <Text variant="meta" tone="error" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}
