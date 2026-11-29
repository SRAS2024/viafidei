import { useState, type ReactNode } from "react";
import { View } from "react-native";

import { useTheme } from "@/theme";
import { size, space } from "@/theme/tokens";
import { Focusable } from "./Focusable";
import { Icon } from "./Icon";
import { Text } from "./Text";

/**
 * Disclosure (the website's <details>): a button that says "expanded" / "collapsed" and
 * shows its content in place. No animation (nothing to reduce under Reduce Motion).
 */
export function Accordion({
  title,
  children,
  initiallyOpen = false,
  testID,
}: {
  title: string;
  children: ReactNode;
  initiallyOpen?: boolean;
  testID?: string;
}) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(initiallyOpen);
  return (
    <View style={{ borderBottomWidth: 1, borderBottomColor: colors.rule }}>
      <Focusable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={title}
        aria-expanded={open}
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
        <Text
          variant="subsection"
          style={{ flex: 1, fontSize: 21, lineHeight: 27, paddingVertical: space.tight }}
        >
          {title}
        </Text>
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
