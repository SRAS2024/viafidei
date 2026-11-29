import { View } from "react-native";

import { useTheme } from "@/theme";
import { space } from "@/theme/tokens";
import { Text } from "./Text";

/** A small uppercase eyebrow over a hairline (the website's section label). A heading for VoiceOver. */
export function SectionHeader({ title }: { title: string }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        paddingHorizontal: space.gutter,
        paddingTop: space.related,
        paddingBottom: space.tight,
        borderBottomWidth: 1,
        borderBottomColor: colors.ruleStrong,
      }}
    >
      <Text
        accessibilityRole="header"
        variant="label"
        weight="strong"
        uppercase
        tone="faint"
        style={{ letterSpacing: 12 * 0.08 }}
      >
        {title}
      </Text>
    </View>
  );
}
