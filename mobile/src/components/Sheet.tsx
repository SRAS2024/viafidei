import { useEffect, useState, type ReactNode } from "react";
import { Animated, Easing, Keyboard, Modal, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useReduceMotion } from "@/a11y";
import { useT } from "@/i18n";
import { useTheme } from "@/theme";
import { layout, motion, radius, space } from "@/theme/tokens";
import { Button } from "./Button";
import { Text } from "./Text";

/**
 * A bottom sheet for short choices. Modal for the screen reader (nothing behind it is
 * reachable), closes with the two-finger scrub / Back. Without Reduce Motion the page dims
 * gently and the sheet rises a little as it appears (the dimming no longer slides up with
 * it); with Reduce Motion it simply appears.
 * Never push a screen from inside a sheet (it would open behind it): close first.
 *
 * Put the keyboard away (Keyboard.dismiss) in the press that opens a sheet: iOS hands it back
 * to the last text field when the sheet closes. The sheet also puts it away as it opens.
 */
/** How far the sheet rises as it appears. */
const RISE = 28;

export function Sheet({
  visible,
  title,
  onClose,
  children,
  testID,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  testID?: string;
}) {
  const { colors } = useTheme();
  const t = useT();
  const reduceMotion = useReduceMotion();
  const insets = useSafeAreaInsets();
  const [rise] = useState(() => new Animated.Value(reduceMotion ? 0 : 1));
  const [lift] = useState(() => rise.interpolate({ inputRange: [0, 1], outputRange: [0, RISE] }));
  useEffect(() => {
    if (visible) Keyboard.dismiss();
    if (!visible) return;
    if (reduceMotion) {
      rise.setValue(0);
      return;
    }
    rise.setValue(1);
    Animated.timing(rise, {
      toValue: 0,
      duration: motion.normal + 60,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [visible, reduceMotion, rise]);
  return (
    <Modal
      visible={visible}
      transparent
      animationType={reduceMotion ? "none" : "fade"}
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={{ flex: 1, justifyContent: "flex-end" }}>
        <Pressable
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: colors.scrim,
          }}
          onPress={onClose}
          accessible={false}
          importantForAccessibility="no"
        />
        <Animated.View
          testID={testID}
          accessibilityViewIsModal
          onAccessibilityEscape={onClose}
          style={{
            transform: [{ translateY: lift }],
            maxHeight: "85%",
            // On a wide screen the sheet keeps the page's column, centred (Screen's COLUMN).
            width: "100%",
            maxWidth: layout.column,
            alignSelf: "center",
            // The website's menus and dialogs: a brighter sheet over the dimmed page.
            backgroundColor: colors.paperBright,
            borderTopLeftRadius: radius.control,
            borderTopRightRadius: radius.control,
            paddingBottom: insets.bottom + space.close,
          }}
        >
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              paddingLeft: space.gutter,
              paddingRight: space.tight,
              paddingTop: space.tight,
              paddingBottom: space.hair,
              gap: space.tight,
            }}
          >
            <Text variant="subsection" accessibilityRole="header" style={{ flex: 1 }}>
              {title}
            </Text>
            <Button label={t("nav.close")} variant="quiet" onPress={onClose} />
          </View>
          <ScrollView contentContainerStyle={{ paddingVertical: space.close }}>
            {children}
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}
