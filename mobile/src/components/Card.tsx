import { View } from "react-native";

import { spoken } from "@/a11y";
import { useTheme } from "@/theme";
import { radius, space } from "@/theme/tokens";
import { Focusable } from "./Focusable";
import { Text } from "./Text";

/** A card is one stop for the screen reader: "Title, subtitle, excerpt". */
export function Card({
  title,
  subtitle,
  excerpt,
  meta,
  onPress,
  hint,
  lang,
}: {
  title: string;
  subtitle?: string;
  excerpt?: string;
  meta?: string[];
  onPress?: () => void;
  hint?: string;
  lang?: string;
}) {
  const { colors } = useTheme();
  const label = spoken([title, subtitle, meta?.join(", "), excerpt].filter(Boolean).join(". "));
  const body = (
    <>
      <Text variant="cardTitle" lang={lang}>
        {title}
      </Text>
      {subtitle ? (
        <Text variant="meta" tone="faint" style={{ marginTop: space.hair }}>
          {subtitle}
        </Text>
      ) : null}
      {meta?.length ? (
        <Text
          variant="label"
          tone="faint"
          uppercase
          weight="medium"
          style={{ marginTop: space.tight }}
        >
          {meta.join(" · ")}
        </Text>
      ) : null}
      {excerpt ? (
        <Text variant="note" tone="soft" style={{ marginTop: space.tight }} lang={lang}>
          {excerpt}
        </Text>
      ) : null}
    </>
  );
  const frame = {
    padding: space.gutter,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.rule,
    backgroundColor: colors.surfaceCard,
  };
  if (!onPress) {
    return (
      <View accessible accessibilityLabel={label} style={frame}>
        {body}
      </View>
    );
  }
  return (
    <Focusable
      accessibilityRole="link"
      accessibilityLabel={label}
      accessibilityHint={hint}
      onPress={onPress}
      style={({ pressed }) => [frame, pressed && { backgroundColor: colors.surfacePressed }]}
    >
      {body}
    </Focusable>
  );
}
