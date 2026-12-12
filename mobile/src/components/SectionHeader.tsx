import { View } from "react-native";

import { useA11yFlag } from "@/a11y";
import { useLocale } from "@/i18n";
import { comma } from "@/i18n/typography";
import { useTheme } from "@/theme";
import { space } from "@/theme/tokens";
import { Eyebrow } from "./Eyebrow";
import { Text } from "./Text";

/**
 * The website's section label over a hairline: a small eyebrow (spaced capitals for a word
 * or two, sentence case for a phrase). A heading for the screen reader. `note` is a few words at
 * the right of it ("2 of 9 steps done"), said with the heading as one stop.
 */
export function SectionHeader({
  title,
  note,
  testID,
}: {
  title: string;
  note?: string | null;
  testID?: string;
}) {
  const { colors } = useTheme();
  const highContrast = useA11yFlag("highContrast");
  const locale = useLocale();
  return (
    <View
      testID={testID}
      style={{
        paddingHorizontal: space.gutter,
        paddingTop: space.related,
        paddingBottom: space.tight,
        borderBottomWidth: 1,
        borderBottomColor: highContrast ? colors.ruleControl : colors.ruleStrong,
        ...(note
          ? {
              flexDirection: "row",
              flexWrap: "wrap",
              alignItems: "baseline",
              justifyContent: "space-between",
              columnGap: space.close,
            }
          : null),
      }}
    >
      <Eyebrow
        accessibilityRole="header"
        accessibilityLabel={note ? `${title}${comma(locale)}${note}` : undefined}
      >
        {title}
      </Eyebrow>
      {note ? (
        <Text variant="meta" tone="faint" aria-hidden>
          {note}
        </Text>
      ) : null}
    </View>
  );
}
