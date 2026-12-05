import { useState, type ReactNode } from "react";
import { Platform, View } from "react-native";

import { spoken } from "@/a11y";
import { useT, type Translate } from "@/i18n";
import { useTheme } from "@/theme";
import { size, space } from "@/theme/tokens";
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

/**
 * Disclosure (the website's <details>): a button that says "expanded" / "collapsed" and
 * shows its content in place. No animation (nothing to reduce under Reduce Motion).
 *
 * `role="header"` makes the row itself a heading as well (the rotor's Headings and
 * TalkBack's heading navigation find it, and a double tap still opens it), like a
 * <summary> holding a heading. `note` is a short line under the title, read with it.
 */
export function Accordion({
  title,
  note,
  children,
  initiallyOpen = false,
  role = "button",
  titleVariant = "subsection",
  lang,
  testID,
}: {
  title: string;
  note?: string | null;
  children: ReactNode;
  initiallyOpen?: boolean;
  role?: "button" | "header";
  titleVariant?: "subsection" | "section";
  lang?: string;
  testID?: string;
}) {
  const t = useT();
  const { colors } = useTheme();
  const [open, setOpen] = useState(initiallyOpen);
  const big = titleVariant === "section";
  return (
    <View style={{ borderBottomWidth: 1, borderBottomColor: colors.rule }}>
      <Focusable
        testID={testID}
        accessibilityRole={role}
        accessibilityLabel={note ? spoken(`${title}. ${note}`) : title}
        accessibilityLanguage={lang}
        {...disclosureA11y(open, t)}
        onPress={() => setOpen((o) => !o)}
        style={({ pressed }) => ({
          minHeight: size.disclosureRow,
          flexDirection: "row",
          alignItems: "center",
          paddingHorizontal: space.gutter,
          gap: space.tight,
          backgroundColor: pressed ? colors.surfacePressed : "transparent",
        })}
      >
        <View style={{ flex: 1, paddingVertical: space.tight }}>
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
        <View style={{ transform: [{ rotate: open ? "180deg" : "0deg" }] }}>
          <Icon name="chevronDown" size={20} color={colors.inkFaint} />
        </View>
      </Focusable>
      {open ? (
        <View style={{ paddingHorizontal: space.gutter, paddingBottom: space.gutter }}>
          {children}
        </View>
      ) : null}
    </View>
  );
}
