import { useWindowDimensions, View } from "react-native";

import { useTheme } from "@/theme";
import { space } from "@/theme/tokens";
import { Icon } from "./Icon";
import { Text } from "./Text";

/**
 * Under something that is not, or not all, in the account yet: a clock and the words that say so
 * (src/waiting/words.ts), so nothing depends on a sign alone. The control that holds it says the
 * words together with its name.
 */
export function WaitsLine({ text, testID }: { text: string; testID?: string }) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  return (
    <View
      testID={testID}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: space.hair + 2,
        marginTop: space.tight,
      }}
    >
      <Icon name="clock" size={Math.round(18 * Math.min(fontScale, 2))} color={colors.inkSoft} />
      <Text variant="meta" weight="medium" tone="soft" style={{ flexShrink: 1 }}>
        {text}
      </Text>
    </View>
  );
}
