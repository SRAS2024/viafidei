import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import {
  Animated,
  Easing,
  Keyboard,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { focusAfterSheet, stopReadingOnBack, useReduceMotion, type ViewRef } from "@/a11y";
import { useT } from "@/i18n";
import { useTheme } from "@/theme";
import { layout, motion, radius, space } from "@/theme/tokens";
import { Button } from "./Button";
import { bandPadding, usePageBand } from "./pageBand";
import { Text } from "./Text";
import { useWholeWords, WholeWords } from "./wholeWords";

/**
 * Android: the sheet window's first text, so the title TalkBack gives the window, a word joiner,
 * which is not heard (r4 sac, round 3). TalkBack says a window's title as it opens, then starts on
 * the first thing in the window that does not say that title. The title was the sheet's own title
 * (the window's first text), so TalkBack passed over the heading and started on Close; with this
 * one it starts on the heading, which says the title once. Heard on the Pixel (TalkBack 15) at
 * normal and three times the speed: nothing, then "Holy Orders. Heading".
 */
export const SILENT_WINDOW_TITLE = "\u2060";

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
 * Both screen readers start on the title, a heading, by themselves, and nothing moves them there.
 * VoiceOver orders the header's row by place. TalkBack starts on the first thing in a new window
 * that does not say the window's title (its first text), and the window's title is one it does
 * not hear (SILENT_WINDOW_TITLE), drawn first and unseen. So the title is said once, as the
 * heading, then Close, then the choices (r4 sac, round 3; in round 2 TalkBack said the title as
 * the window's, then started on Close; a move to the heading after that cut "Close" off at faster
 * speech).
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
  // In the commit that closes the window (1.5 round 5): on Android the app is out of TalkBack's
  // reach before the window goes, and TalkBack is put back on the opener once it has gone
  // (focusAfterSheet).
  useLayoutEffect(() => {
    if (wasOpen.current && !visible && opener) focusAfterSheet(opener);
    wasOpen.current = visible;
  }, [visible, opener]);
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
  const closeRef = useRef<ViewRef>(null);
  // Centred on the page's column beside the iPad's sidebar or the Android rail (1.5 round 5);
  // the dimming covers the whole window.
  const band = usePageBand(visible);
  const windowWidth = useWindowDimensions().width;
  return (
    <Modal
      visible={visible}
      transparent
      animationType={reduceMotion ? "none" : "fade"}
      // Android's Back or Escape key, or TalkBack's Back gesture (1.5 round 5, Pixel sac nit 1): a
      // key does not stop TalkBack's speech as a touch does, and it read the closing sheet's rows
      // on ("Diakon", the lede) before the page behind. Told Close has the focus, it says "Close",
      // which stops it, as the sacrament card does (stopReadingOnBack).
      onRequestClose={() => {
        stopReadingOnBack(closeRef);
        onClose();
      }}
      statusBarTranslucent
    >
      <View
        style={{ flex: 1, justifyContent: "flex-end", ...bandPadding(band, windowWidth) }}
        testID={testID ? `${testID}-room` : undefined}
      >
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
            // On a wide screen the sheet keeps the page's column, centred on the page.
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
              {Platform.OS === "android" ? (
                // The window's title for TalkBack, never seen and no stop of its own: first by
                // place (the row's top left corner) and in the tree, before the title's words.
                <Text
                  variant="meta"
                  numberOfLines={1}
                  accessible={false}
                  importantForAccessibility="no"
                  accessibilityElementsHidden
                  style={{ position: "absolute", left: 0, top: 0, opacity: 0 }}
                  testID={testID ? `${testID}-window-title` : undefined}
                >
                  {SILENT_WINDOW_TITLE}
                </Text>
              ) : null}
              {words.whole ? (
                <View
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
                  variant="subsection"
                  accessibilityRole="header"
                  onTextLayout={words.onTextLayout}
                  style={{ flex: 1 }}
                  testID={testID ? `${testID}-heading` : undefined}
                >
                  {title}
                </Text>
              )}
              <Button
                ref={closeRef}
                label={closeLabel ?? t("nav.close")}
                variant="quiet"
                onPress={onClose}
                testID={testID ? `${testID}-close` : undefined}
              />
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
