import { useEffect, useRef, useState, type ReactNode, type Ref } from "react";
import { Animated, Easing, LayoutAnimation, Platform, View } from "react-native";

import { spoken, useReduceMotion, type ViewRef } from "@/a11y";
import { useT, type Translate } from "@/i18n";
import { useTheme } from "@/theme";
import { motion, siteRadius, size, space } from "@/theme/tokens";
import { Eyebrow } from "./Eyebrow";
import { Focusable } from "./Focusable";
import { Icon } from "./Icon";
import { Text } from "./Text";

/**
 * Pure and tested: what a fold-out tells the screen reader. Both platforms get the expanded
 * state: TalkBack says "collapsed" / "expanded" from it (and offers Expand / Collapse), and
 * VoiceOver hears "expanded" from React Native, which says nothing while it is closed, so
 * on iOS a closed one carries "collapsed" as its value, in the app's language. The hint says
 * what a double tap does, so a fold-out that is a heading (no button trait) still says it
 * opens.
 */
export function disclosureA11y(open: boolean, t: Translate, os: string = Platform.OS) {
  return {
    accessibilityState: { expanded: open },
    accessibilityHint: open ? t("a11y.closeHint") : t("a11y.openHint"),
    ...(os === "ios" && !open ? { accessibilityValue: { text: t("a11y.collapsed") } } : {}),
  };
}

/** Opening and closing glide (a short ease), unless Reduce Motion is on. */
function glide(reduceMotion: boolean) {
  if (reduceMotion) return;
  try {
    LayoutAnimation.configureNext(
      LayoutAnimation.create(motion.normal, LayoutAnimation.Types.easeInEaseOut, "opacity"),
    );
  } catch {
    // Not available here: it simply opens at once.
  }
}

/**
 * Disclosure (the website's <details>): a button that says "expanded" / "collapsed" and
 * shows its content in place. As the website draws it, a card (its fill, hairline edge; the
 * app's 12 pt corners) with the title, an optional eyebrow over it ("Day 1") and a chevron that
 * turns; `look="row"` draws a plain row between hairlines for long lists (History).
 * Opening glides; with Reduce Motion it opens at once.
 *
 * `role="header"` makes the row itself a heading as well (the rotor's Headings and
 * TalkBack's heading navigation find it, and a double tap still opens it), like a
 * <summary> holding a heading. `note` is a short line under the title, read with it.
 * `footer` stays under the title in the card, open or closed (a novena day's link).
 */
export function Accordion({
  ref,
  title,
  eyebrow,
  note,
  children,
  footer,
  initiallyOpen = false,
  role = "button",
  titleVariant = "subsection",
  look = "card",
  lang,
  testID,
}: {
  /** The row that opens it, for the screen reader to be put on. */
  ref?: Ref<ViewRef>;
  title: string;
  /** Drawn over the title and said before it ("Day 1: All mankind…"). */
  eyebrow?: string | null;
  note?: string | null;
  children: ReactNode;
  footer?: ReactNode;
  initiallyOpen?: boolean;
  role?: "button" | "header";
  titleVariant?: "subsection" | "section";
  look?: "card" | "row";
  lang?: string;
  testID?: string;
}) {
  const t = useT();
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();
  const [open, setOpen] = useState(initiallyOpen);
  // The chevron's turn (0 closed, 1 open), animated on the native side.
  const [turn] = useState(() => new Animated.Value(initiallyOpen ? 1 : 0));
  const [rotate] = useState(() =>
    turn.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "180deg"] }),
  );
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (reduceMotion) {
      turn.setValue(open ? 1 : 0);
      return;
    }
    Animated.timing(turn, {
      toValue: open ? 1 : 0,
      duration: motion.normal,
      easing: Easing.inOut(Easing.ease),
      useNativeDriver: true,
    }).start();
  }, [open, reduceMotion, turn]);
  const big = titleVariant === "section";
  const card = look === "card";
  const name = eyebrow ? t("explore.fact", { label: eyebrow, value: title }) : title;
  const pad = space.gutter;
  return (
    <View
      testID={testID ? `${testID}-card` : undefined}
      style={
        card
          ? {
              borderWidth: 1,
              borderColor: colors.rule,
              borderRadius: siteRadius.control,
              backgroundColor: colors.surfaceCard,
              overflow: "hidden",
            }
          : { borderBottomWidth: 1, borderBottomColor: colors.rule }
      }
    >
      <Focusable
        ref={ref}
        testID={testID}
        accessibilityRole={role}
        accessibilityLabel={note ? spoken(`${name}. ${note}`) : name}
        accessibilityLanguage={lang}
        {...disclosureA11y(open, t)}
        onPress={() => {
          glide(reduceMotion);
          setOpen((o) => !o);
        }}
        style={({ pressed }) => ({
          minHeight: size.disclosureRow,
          flexDirection: "row",
          alignItems: "center",
          paddingHorizontal: pad,
          paddingVertical: card ? space.tight : 0,
          gap: space.close,
          backgroundColor: pressed ? colors.surfacePressed : "transparent",
        })}
      >
        <View style={{ flex: 1, paddingVertical: space.tight, gap: 2 }}>
          {eyebrow ? <Eyebrow hidden>{eyebrow}</Eyebrow> : null}
          <Text
            variant={titleVariant}
            lang={lang}
            style={big ? undefined : { fontSize: 21, lineHeight: 27 }}
          >
            {title}
          </Text>
          {note ? (
            <Text variant="meta" tone="soft" lang={lang}>
              {note}
            </Text>
          ) : null}
        </View>
        <Animated.View
          style={{
            transform: [{ rotate }],
          }}
        >
          <Icon name="chevronDown" size={20} color={colors.inkFaint} />
        </Animated.View>
      </Focusable>
      {open ? (
        <View
          style={{ paddingHorizontal: pad, paddingBottom: space.gutter, paddingTop: space.hair }}
        >
          {children}
        </View>
      ) : null}
      {footer ? (
        <View style={{ paddingHorizontal: pad, paddingBottom: space.tight }}>{footer}</View>
      ) : null}
    </View>
  );
}
