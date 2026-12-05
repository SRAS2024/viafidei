import { useWindowDimensions, View } from "react-native";

import { spoken } from "@/a11y";
import { useTheme } from "@/theme";
import { radius, space } from "@/theme/tokens";
import { Eyebrow } from "./Eyebrow";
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
  const { fontScale } = useWindowDimensions();
  const label = spoken([title, subtitle, meta?.join(", "), excerpt].filter(Boolean).join(". "));
  const body = (
    <>
      <Text variant="cardTitle" lang={lang}>
        {title}
      </Text>
      {subtitle ? (
        <Text variant="meta" tone="faint" style={{ marginTop: space.hair + 2 }}>
          {subtitle}
        </Text>
      ) : null}
      {meta?.length ? (
        <Eyebrow style={{ marginTop: space.tight }}>{meta.join(" · ")}</Eyebrow>
      ) : null}
      {/* As the website's cards: the summary is cut to a few lines so a list stays easy to
          scan (the whole sentence is spoken, and the page shows it); with large text
          nothing is cut. */}
      {excerpt ? (
        <Text
          variant="note"
          tone="soft"
          style={{ marginTop: space.tight + 2 }}
          lang={lang}
          numberOfLines={fontScale > 1.3 ? undefined : 4}
        >
          {excerpt}
        </Text>
      ) : null}
    </>
  );
  const frame = {
    padding: space.card,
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
