import { View } from "react-native";

import { useTheme } from "@/theme";
import { space } from "@/theme/tokens";
import { Eyebrow } from "./Eyebrow";

/**
 * The website's section label over a hairline: a small eyebrow (spaced capitals for a word
 * or two, sentence case for a phrase). A heading for the screen reader.
 */
export function SectionHeader({ title, testID }: { title: string; testID?: string }) {
  const { colors } = useTheme();
  return (
    <View
      testID={testID}
      style={{
        paddingHorizontal: space.gutter,
        paddingTop: space.related,
        paddingBottom: space.tight,
        borderBottomWidth: 1,
        borderBottomColor: colors.ruleStrong,
      }}
    >
      <Eyebrow accessibilityRole="header">{title}</Eyebrow>
    </View>
  );
}
