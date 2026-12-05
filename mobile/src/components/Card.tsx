import { useWindowDimensions, View } from "react-native";

import type { ReactNode } from "react";

import { spoken, useA11yFlag, useReduceMotion } from "@/a11y";
import { useTheme } from "@/theme";
import { radius, shadowCard, space } from "@/theme/tokens";
import { Eyebrow } from "./Eyebrow";
import { Focusable, pressedLook } from "./Focusable";
import { Text } from "./Text";

/** The card's ground (DESIGN-1.1 §8): surfaceCard, 12 pt corners, a hairline, the light shadow. */
export function useCardFrame() {
  const { colors, scheme } = useTheme();
  const highContrast = useA11yFlag("highContrast");
  const shadow = scheme === "light" ? shadowCard.light : null;
  return {
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: highContrast ? colors.ruleStrong : colors.rule,
    backgroundColor: colors.surfaceCard,
    ...(shadow
      ? {
          shadowColor: shadow.color,
          shadowOpacity: shadow.opacity,
          shadowRadius: shadow.radius,
          shadowOffset: { width: 0, height: shadow.y },
          elevation: 1,
        }
      : null),
  };
}

/** A card is one stop for the screen reader: "Title, subtitle, excerpt". */
export function Card({
  title,
  subtitle,
  excerpt,
  meta,
  onPress,
  hint,
  lang,
  trailing,
  fill,
  testID,
}: {
  title: string;
  subtitle?: string;
  excerpt?: string;
  meta?: string[];
  onPress?: () => void;
  hint?: string;
  lang?: string;
  /** Drawn under the words inside the card, its own stop (Today's Pray along). */
  trailing?: ReactNode;
  /** Grows to the height of its row (cards side by side in a grid keep one height). */
  fill?: boolean;
  testID?: string;
}) {
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();
  const frameLook = useCardFrame();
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
  const frame = { padding: space.card, ...frameLook, ...(fill ? { flexGrow: 1 } : null) };
  if (trailing) {
    // The words are one stop (a link when the card opens a page), the trailing control another.
    return (
      <View style={[frame, { gap: space.close }]} testID={testID}>
        {onPress ? (
          <Focusable
            accessibilityRole="link"
            accessibilityLabel={label}
            accessibilityHint={hint}
            onPress={onPress}
            style={({ pressed }) => [pressedLook(pressed, true)]}
          >
            {body}
          </Focusable>
        ) : (
          <View accessible accessibilityLabel={label}>
            {body}
          </View>
        )}
        {trailing}
      </View>
    );
  }
  if (!onPress) {
    return (
      <View accessible accessibilityLabel={label} style={frame} testID={testID}>
        {body}
      </View>
    );
  }
  return (
    <Focusable
      testID={testID}
      accessibilityRole="link"
      accessibilityLabel={label}
      accessibilityHint={hint}
      onPress={onPress}
      style={({ pressed }) => [
        frame,
        pressed && { backgroundColor: colors.surfacePressed },
        pressedLook(pressed, reduceMotion),
      ]}
    >
      {body}
    </Focusable>
  );
}
