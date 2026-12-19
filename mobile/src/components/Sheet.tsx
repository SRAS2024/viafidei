import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import {
  Animated,
  Easing,
  Keyboard,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { focusAfterSheet, focusModalHeading, useReduceMotion, type ViewRef } from "@/a11y";
import { useT } from "@/i18n";
import { useTheme } from "@/theme";
import { layout, motion, radius, space } from "@/theme/tokens";
import { Button } from "./Button";
import { Text } from "./Text";
import { useWholeWords, WholeWords } from "./wholeWords";

/** How far the sheet rises as it appears. */
const RISE = 28;
/** A pull down this far (or a quick flick) closes the sheet. */
const CLOSE_PULL = 80;
const CLOSE_VELOCITY = 1;

/**
 * Pure and tested: whether a pull on the grabber closes the sheet (far enough, or quick
 * enough, downwards).
 */
export function pullCloses(dy: number, vy: number): boolean {
  return dy > CLOSE_PULL || (dy > 12 && vy > CLOSE_VELOCITY);
}

/**
 * A bottom sheet for short choices. Modal for the screen reader (nothing behind it is
 * reachable), closes with the two-finger scrub / Back. Without Reduce Motion the page dims
 * gently and the sheet rises a little as it appears (the dimming no longer slides up with
 * it); with Reduce Motion it simply appears.
 * Never push a screen from inside a sheet (it would open behind it): close first.
 *
 * 1.1 (DESIGN-1.1 §2.6, C11): 20 pt top corners, a grabber, and a pull down on the grabber
 * or the title closes it (the escape gesture, Back and Close still do).
 *
 * Put the keyboard away (Keyboard.dismiss) in the press that opens a sheet: iOS hands it back
 * to the last text field when the sheet closes. The sheet also puts it away as it opens.
 *
 * r4 sac (Pixel F5): the screen reader starts on the sheet's title, its heading, then Close:
 * TalkBack is put there once the window is shown (it put its own cursor on Close, the window's
 * first control); VoiceOver starts there by itself, as it orders the header's row by place.
 */
export function Sheet({
  visible,
  title,
  onClose,
  closeLabel,
  still = false,
  opener,
  children,
  testID,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  /** The header button's word where closing is the choice ("Done"); else "Close". */
  closeLabel?: string;
  /**
   * The content turns or scrolls by itself (a wheel): the sheet's page stays where it is, and
   * scrolls only when the window is too small to show it all.
   */
  still?: boolean;
  /**
   * What opened it, where closing is all that happens: the screen reader goes back to it, however
   * the sheet closes. A field that says its choice itself (a date) moves the cursor on its own.
   */
  opener?: RefObject<ViewRef | null>;
  children: ReactNode;
  testID?: string;
}) {
  const { colors } = useTheme();
  const t = useT();
  const reduceMotion = useReduceMotion();
  const insets = useSafeAreaInsets();
  const [rise] = useState(() => new Animated.Value(reduceMotion ? 0 : 1));
  const [lift] = useState(() => rise.interpolate({ inputRange: [0, 1], outputRange: [0, RISE] }));
  const [pull] = useState(() => new Animated.Value(0));
  const [shift] = useState(() => Animated.add(lift, pull));
  useEffect(() => {
    if (visible) Keyboard.dismiss();
    if (!visible) return;
    pull.setValue(0);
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
  }, [visible, reduceMotion, rise, pull]);
  const wasOpen = useRef(visible);
  useEffect(() => {
    if (wasOpen.current && !visible && opener) focusAfterSheet(opener);
    wasOpen.current = visible;
  }, [visible, opener]);
  // r4 sac (Pixel F5), Android: TalkBack is put on the title, the sheet's heading, once the
  // window is shown (onShow); it put its own cursor on Close, the window's first control. iOS
  // starts on the title by itself (VoiceOver orders the header's row by place), as it always did.
  const heading = useRef<ViewRef>(null);
  const toHeading = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (visible) return;
    toHeading.current?.();
    toHeading.current = null;
  }, [visible]);
  useEffect(() => () => toHeading.current?.(), []);
  const grab = useMemo(
    () =>
      PanResponder.create({
        // Taken as the finger lands (1.4): React Native's Modal keeps every touch that nobody
        // inside it took at the start, and a view that asks later is not heard, so the sheet
        // did not move. Only a pull that begins on the button is asked for once it is one.
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_e, g) => g.dy > 6 && Math.abs(g.dy) > Math.abs(g.dx),
        onPanResponderMove: (_e, g) => pull.setValue(Math.max(0, g.dy)),
        onPanResponderRelease: (_e, g) => {
          if (pullCloses(g.dy, g.vy)) {
            onClose();
            return;
          }
          if (reduceMotion) pull.setValue(0);
          else Animated.spring(pull, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start();
        },
        onPanResponderTerminate: () => pull.setValue(0),
      }),
    [onClose, pull, reduceMotion],
  );
  const words = useWholeWords(title);
  return (
    <Modal
      visible={visible}
      transparent
      animationType={reduceMotion ? "none" : "fade"}
      onRequestClose={onClose}
      onShow={() => {
        toHeading.current?.();
        toHeading.current = focusModalHeading(heading, "shown");
      }}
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
          // For a finger only (1.4): a physical keyboard stopped here first, at nothing it could see.
          focusable={false}
        />
        <Animated.View
          testID={testID}
          accessibilityViewIsModal
          onAccessibilityEscape={onClose}
          style={{
            transform: [{ translateY: shift }],
            maxHeight: "85%",
            // On a wide screen the sheet keeps the page's column, centred.
            width: "100%",
            maxWidth: layout.column,
            alignSelf: "center",
            // The website's menus and dialogs: a brighter sheet over the dimmed page.
            backgroundColor: colors.paperBright,
            borderTopLeftRadius: radius.sheet,
            borderTopRightRadius: radius.sheet,
            paddingBottom: insets.bottom + space.close,
          }}
        >
          <View {...grab.panHandlers}>
            {/* The grabber: drawn only (Close, the escape gesture and Back are the ways out). */}
            <View
              aria-hidden
              importantForAccessibility="no-hide-descendants"
              accessibilityElementsHidden
              style={{ alignItems: "center", paddingTop: space.tight }}
            >
              <View
                style={{
                  width: 36,
                  height: 5,
                  borderRadius: 2.5,
                  backgroundColor: colors.ruleControl,
                  opacity: 0.6,
                }}
              />
            </View>
            <View
              style={{
                // Where the largest text would break a word of the title beside the button
                // (1.4), the title takes the whole width and the button stands under it.
                flexDirection: words.whole ? "column" : "row",
                alignItems: words.whole ? "flex-end" : "center",
                paddingLeft: space.gutter + 4,
                paddingRight: space.tight,
                paddingTop: space.hair,
                paddingBottom: space.hair,
                gap: space.tight,
              }}
            >
              {words.whole ? (
                <View
                  ref={heading}
                  accessible
                  accessibilityRole="header"
                  accessibilityLabel={title}
                  style={{ alignSelf: "stretch" }}
                  testID={testID ? `${testID}-heading` : undefined}
                >
                  <WholeWords text={title} variant="subsection" align="start" />
                </View>
              ) : (
                <Text
                  ref={heading}
                  variant="subsection"
                  accessibilityRole="header"
                  onTextLayout={words.onTextLayout}
                  style={{ flex: 1 }}
                  testID={testID ? `${testID}-heading` : undefined}
                >
                  {title}
                </Text>
              )}
              <Button label={closeLabel ?? t("nav.close")} variant="quiet" onPress={onClose} />
            </View>
          </View>
          <ScrollView
            contentContainerStyle={{ paddingVertical: space.close }}
            alwaysBounceVertical={!still}
          >
            {children}
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}
