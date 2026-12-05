import { useEffect, type ReactNode } from "react";
import { Keyboard, Modal, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useReduceMotion } from "@/a11y";
import { useT } from "@/i18n";
import { useTheme } from "@/theme";
import { radius, space } from "@/theme/tokens";
import { Button } from "./Button";
import { Text } from "./Text";

/**
 * A bottom sheet for short choices. Modal for the screen reader (nothing behind it is
 * reachable), closes with the two-finger scrub / Back, and slides only without Reduce Motion.
 * Never push a screen from inside a sheet (it would open behind it): close first.
 *
 * Put the keyboard away (Keyboard.dismiss) in the press that opens a sheet: iOS hands it back
 * to the last text field when the sheet closes. The sheet also puts it away as it opens.
 */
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
  useEffect(() => {
    if (visible) Keyboard.dismiss();
  }, [visible]);
  return (
    <Modal
      visible={visible}
      transparent
      animationType={reduceMotion ? "none" : "slide"}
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
        <View
          testID={testID}
          accessibilityViewIsModal
          onAccessibilityEscape={onClose}
          style={{
            maxHeight: "85%",
            backgroundColor: colors.paper,
            borderTopLeftRadius: radius.control,
            borderTopRightRadius: radius.control,
            paddingBottom: insets.bottom + space.close,
          }}
        >
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              paddingHorizontal: space.gutter,
              paddingTop: space.close,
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
        </View>
      </View>
    </Modal>
  );
}
