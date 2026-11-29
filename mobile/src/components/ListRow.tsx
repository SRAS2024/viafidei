import { useWindowDimensions, View } from "react-native";

import { spoken } from "@/a11y";
import { useTheme } from "@/theme";
import { size, space } from "@/theme/tokens";
import { Focusable } from "./Focusable";
import { Icon } from "./Icon";
import { Text } from "./Text";

/** A row between hairlines: serif title, sans detail, chevron when it opens a page. One stop. */
export function ListRow({
  title,
  detail,
  value,
  onPress,
  role = "link",
  hint,
  selected,
  lang,
  testID,
}: {
  title: string;
  detail?: string;
  value?: string;
  onPress?: () => void;
  role?: "link" | "button" | "radio";
  hint?: string;
  selected?: boolean;
  lang?: string;
  testID?: string;
}) {
  const { colors } = useTheme();
  // With large text a value moves under the title instead of squeezing it off the row.
  const stacked = useWindowDimensions().fontScale > 1.3;
  const label = spoken([title, detail, value].filter(Boolean).join(", "));
  const content = (
    <>
      <View style={{ flex: 1, paddingVertical: space.close }}>
        <Text variant="note" lang={lang} weight="regular">
          {title}
        </Text>
        {detail ? (
          <Text variant="meta" tone="faint">
            {detail}
          </Text>
        ) : null}
        {value && stacked ? (
          <Text variant="meta" tone="faint">
            {value}
          </Text>
        ) : null}
      </View>
      {value && !stacked ? (
        <Text
          variant="meta"
          tone="faint"
          style={{ marginLeft: space.close, flexShrink: 1, textAlign: "right" }}
        >
          {value}
        </Text>
      ) : null}

      {role === "radio" && selected ? (
        <Text
          variant="meta"
          tone="accent"
          weight="strong"
          style={{ marginLeft: space.close }}
          aria-hidden
        >
          ✓
        </Text>
      ) : null}
      {onPress && role === "link" ? (
        <Icon name="chevronRight" size={20} color={colors.inkFaint} />
      ) : null}
    </>
  );
  const rowStyle = {
    minHeight: size.linkRow,
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: space.tight,
    paddingHorizontal: space.gutter,
    borderBottomWidth: 1,
    borderBottomColor: colors.rule,
  };
  if (!onPress) {
    return (
      <View accessible accessibilityLabel={label} style={rowStyle} testID={testID}>
        {content}
      </View>
    );
  }
  return (
    <Focusable
      testID={testID}
      accessibilityRole={role}
      accessibilityLabel={label}
      accessibilityHint={hint}
      aria-checked={role === "radio" ? Boolean(selected) : undefined}
      aria-selected={role === "radio" ? Boolean(selected) : undefined}
      onPress={onPress}
      style={({ pressed }) => [rowStyle, pressed && { backgroundColor: colors.surfacePressed }]}
    >
      {content}
    </Focusable>
  );
}
