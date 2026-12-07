import { useEffect, useState, type ReactNode } from "react";
import {
  InputAccessoryView,
  Keyboard,
  Platform,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useT, type AppKey } from "@/i18n";
import { Focusable } from "@/components/Focusable";
import { Text } from "@/components/Text";
import { useTheme } from "@/theme";
import { border, fonts, siteRadius, space } from "@/theme/tokens";
import { FORMATS, type Format } from "./model";

/** What each button shows (the website's toolbar labels) and says. */
const BUTTONS: Record<Format, { glyph: string; key: AppKey; italic?: boolean; bold?: boolean }> = {
  bold: { glyph: "B", key: "journals.format.bold", bold: true },
  italic: { glyph: "I", key: "journals.format.italic", italic: true },
  heading: { glyph: "H", key: "journals.format.heading" },
  quote: { glyph: "“ ”", key: "journals.format.quote" },
  bullet: { glyph: "•", key: "journals.format.bullet" },
  numbered: { glyph: "1.", key: "journals.format.numbered" },
};

/** The nativeID that ties the iOS accessory bar to the journal's text field. */
export const FORMAT_BAR_ID = "journal-format-bar";

/**
 * The website's six formatting buttons in a row (1.3, J1): Bold, Italic, Heading, Quote,
 * Bulleted list, Numbered list. Each is a named button (its words are spoken, never only the
 * glyph); pressing one adds its mark at the cursor and the page says what was added.
 */
export function FormatBar({ onFormat }: { onFormat: (format: Format) => void }) {
  const { colors, minTarget } = useTheme();
  const t = useT();
  const { fontScale } = useWindowDimensions();
  return (
    <View
      role="toolbar"
      accessibilityLabel={t("journals.format")}
      testID="journal-format-bar"
      style={{
        flexDirection: "row",
        gap: space.tight,
        paddingHorizontal: space.close,
        paddingVertical: space.tight,
        backgroundColor: colors.paperWarm,
        borderTopWidth: border.hairline,
        borderTopColor: colors.ruleControl,
      }}
    >
      {FORMATS.map((format) => {
        const b = BUTTONS[format];
        const name = t(b.key);
        return (
          <Focusable
            key={format}
            testID={`journal-format-${format}`}
            accessibilityRole="button"
            accessibilityLabel={name}
            accessibilityHint={t("journals.format.hint")}
            accessibilityShowsLargeContentViewer
            accessibilityLargeContentTitle={name}
            onPress={() => onFormat(format)}
            style={({ pressed }) => ({
              flex: 1,
              minHeight: minTarget,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: siteRadius.control,
              borderWidth: 1,
              borderColor: colors.ruleControl,
              backgroundColor: pressed ? colors.surfacePressed : colors.surfaceInput,
            })}
          >
            <Text
              variant="action"
              aria-hidden
              maxFontSizeMultiplier={Math.min(fontScale, 1.5)}
              style={{
                fontFamily: b.bold ? fonts.sansStrong : b.italic ? fonts.serifItalic : fonts.sans,
              }}
            >
              {b.glyph}
            </Text>
          </Focusable>
        );
      })}
    </View>
  );
}

/**
 * Pure and tested: where the Android bar sits. `shrank` is how much shorter the page is with
 * the keyboard up than without (the window resizes for it on some Androids and not on
 * others): when it shrank by about the keyboard's height the bar is already above the
 * keyboard; else it is lifted by the keyboard's height and `navigationBar`, the system bar
 * under the keyboard, which React Native's keyboard height leaves out (lifted by the keyboard
 * alone, the bar sat that much behind the keyboard, its buttons half hidden).
 */
export function barLift(keyboard: number, shrank: number, navigationBar = 0): number {
  if (keyboard <= 0) return 0;
  return shrank >= keyboard * 0.6 ? 0 : keyboard + navigationBar;
}

/**
 * Where the bar lives while the text field is being written in: on iOS, the keyboard's own
 * accessory (InputAccessoryView); on Android, a bar on the keyboard's top. On Android the page
 * (`children`) ends at the keyboard's top, and at the bar's while it is shown: the window is
 * not made shorter for the keyboard there, so the page went on under it, and on a tablet held
 * sideways the text being written was hidden behind the bar and the keyboard. In the shorter
 * page the field being written in is scrolled into sight and kept there as the lines come.
 */
export function FormatBarHost({
  active,
  onFormat,
  children,
}: {
  /** The text field has the keyboard. */
  active: boolean;
  onFormat: (format: Format) => void;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const [keyboard, setKeyboard] = useState(0);
  const [full, setFull] = useState(0);
  const [now, setNow] = useState(0);
  const [barHeight, setBarHeight] = useState(0);
  useEffect(() => {
    if (Platform.OS !== "android") return;
    const show = Keyboard.addListener("keyboardDidShow", (e) =>
      setKeyboard(e.endCoordinates.height),
    );
    const hide = Keyboard.addListener("keyboardDidHide", () => setKeyboard(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  if (Platform.OS !== "android") {
    return (
      <>
        {children}
        <InputAccessoryView nativeID={FORMAT_BAR_ID}>
          <FormatBar onFormat={onFormat} />
        </InputAccessoryView>
      </>
    );
  }

  const shown = active && keyboard > 0;
  const lift = barLift(keyboard, full > 0 ? full - now : 0, insets.bottom);
  const onLayout = (e: LayoutChangeEvent) => {
    const h = e.nativeEvent.layout.height;
    setNow(h);
    // The page's height with no keyboard is the tallest it has been.
    setFull((v) => (keyboard === 0 || h > v ? h : v));
  };
  return (
    <View style={{ flex: 1 }} onLayout={onLayout}>
      <View
        testID="journal-format-page"
        style={{ flex: 1, marginBottom: keyboard > 0 ? lift + (shown ? barHeight : 0) : 0 }}
      >
        {children}
      </View>
      {shown ? (
        <View
          onLayout={(e) => setBarHeight(e.nativeEvent.layout.height)}
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: lift,
            paddingLeft: insets.left,
            paddingRight: insets.right,
          }}
        >
          <FormatBar onFormat={onFormat} />
        </View>
      ) : null}
    </View>
  );
}
