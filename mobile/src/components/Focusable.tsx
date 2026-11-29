import { useState, type ComponentRef, type Ref } from "react";
import {
  Pressable,
  type PressableProps,
  type PressableStateCallbackType,
  type StyleProp,
  type View,
  type ViewStyle,
} from "react-native";

import { useTheme } from "@/theme";
import { border } from "@/theme/tokens";

/**
 * Pressable with a visible 2 px focus ring for hardware keyboards (iPad, Android, Full
 * Keyboard Access), drawn in the website's focus colour.
 */
export type FocusableProps = Omit<PressableProps, "style"> & {
  ref?: Ref<ComponentRef<typeof View>>;
  style?: StyleProp<ViewStyle> | ((state: PressableStateCallbackType) => StyleProp<ViewStyle>);
};

export function Focusable({ style, onFocus, onBlur, ...rest }: FocusableProps) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <Pressable
      focusable
      onFocus={(e) => {
        setFocused(true);
        onFocus?.(e);
      }}
      onBlur={(e) => {
        setFocused(false);
        onBlur?.(e);
      }}
      style={(state) => [
        typeof style === "function" ? style(state) : style,
        focused && { borderColor: colors.focusRing, borderWidth: border.focusRing },
      ]}
      {...rest}
    />
  );
}
