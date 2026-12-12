import { use, useCallback, useRef, useState, type ComponentRef, type Ref } from "react";
import {
  Pressable,
  type GestureResponderEvent,
  type PressableProps,
  type PressableStateCallbackType,
  type StyleProp,
  type View,
  type ViewStyle,
} from "react-native";

import { ScreenFocusContext, stateInWords, type ViewRef } from "@/a11y";
import { useT } from "@/i18n";
import { useTheme } from "@/theme";
import { border } from "@/theme/tokens";

/**
 * Pressable with a visible 2 px focus ring for hardware keyboards (iPad, Android, Full
 * Keyboard Access), drawn in the website's focus colour.
 *
 * 1.1: a press is noted with the screen that holds it (DESIGN-1.1 §9.1-4), so when the press
 * opens another page, Back brings the screen reader back to this element, not to the top.
 *
 * 1.4: every control is one of these, so here its role and its state become what VoiceOver says in
 * the app's language (stateInWords). Give them as on Android: role "checkbox" and `checked`,
 * `expanded`, `busy`. (`role`, the web's name for accessibilityRole, is not taken: one way only.)
 */
export type FocusableProps = Omit<PressableProps, "style" | "role"> & {
  ref?: Ref<ComponentRef<typeof View>>;
  style?: StyleProp<ViewStyle> | ((state: PressableStateCallbackType) => StyleProp<ViewStyle>);
};

function assign<T>(ref: Ref<T> | undefined, node: T | null) {
  if (!ref) return;
  if (typeof ref === "function") ref(node);
  else (ref as { current: T | null }).current = node;
}

export function Focusable({ style, onFocus, onBlur, onPress, ref, ...rest }: FocusableProps) {
  const { colors } = useTheme();
  const t = useT();
  const [focused, setFocused] = useState(false);
  const screen = use(ScreenFocusContext);
  const own = useRef<ViewRef>(null);
  const setRef = useCallback(
    (node: ViewRef | null) => {
      own.current = node;
      assign(ref, node);
    },
    [ref],
  );
  const press = onPress
    ? (e: GestureResponderEvent) => {
        screen?.notePress(own);
        onPress(e);
      }
    : undefined;
  return (
    <Pressable
      ref={setRef}
      focusable
      onFocus={(e) => {
        setFocused(true);
        onFocus?.(e);
      }}
      onBlur={(e) => {
        setFocused(false);
        onBlur?.(e);
      }}
      onPress={press}
      style={(state) => [
        typeof style === "function" ? style(state) : style,
        focused && { borderColor: colors.focusRing, borderWidth: border.focusRing },
      ]}
      {...rest}
      {...stateInWords(rest, t)}
    />
  );
}

/**
 * The press feedback of a card or a row (DESIGN-1.1 §9.5): a touch dims it a little and
 * presses it in (scale 0.98); with Reduce Motion it only dims.
 */
export function pressedLook(pressed: boolean, reduceMotion: boolean): ViewStyle | null {
  if (!pressed) return null;
  return reduceMotion ? { opacity: 0.9 } : { opacity: 0.9, transform: [{ scale: 0.98 }] };
}
