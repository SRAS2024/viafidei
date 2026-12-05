import { Children, Fragment, type ReactNode } from "react";
import { useWindowDimensions, View } from "react-native";

import { spoken } from "@/a11y";
import { Eyebrow, Focusable, Icon, Text } from "@/components";
import { useT } from "@/i18n";
import { Glyph } from "@/parish/glyphs";
import { useTheme, valueUnderTitle } from "@/theme";
import { size, space } from "@/theme/tokens";

/**
 * Profile's grouped lists (DESIGN-1.1 §5.1, §8.2): a small heading over an inset card of
 * rows with hairlines between them, and an optional note under the card. S2's own until
 * the shared GroupedList (S3, M1) replaces it; the rows and their words stay the same.
 */
const CARD_RADIUS = 12;

export function Group({
  title,
  note,
  children,
  testID,
}: {
  title: string;
  note?: string;
  children: ReactNode;
  testID?: string;
}) {
  const { colors } = useTheme();
  const items = Children.toArray(children).filter(Boolean);
  return (
    <View
      testID={testID}
      style={{ paddingHorizontal: space.gutter, paddingTop: space.related, gap: space.tight }}
    >
      <View style={{ paddingHorizontal: space.hair }}>
        <Eyebrow accessibilityRole="header">{title}</Eyebrow>
      </View>
      <View
        style={{
          backgroundColor: colors.surfaceCard,
          borderRadius: CARD_RADIUS,
          borderWidth: 1,
          borderColor: colors.rule,
          overflow: "hidden",
        }}
      >
        {items.map((item, i) => (
          <Fragment key={i}>
            {i > 0 ? (
              <View
                aria-hidden
                style={{ height: 1, marginLeft: space.gutter, backgroundColor: colors.rule }}
              />
            ) : null}
            {item}
          </Fragment>
        ))}
      </View>
      {note ? (
        <View style={{ paddingHorizontal: space.hair }}>
          <Text variant="meta" tone="faint">
            {note}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/** Content inside a group's card that is not a row (a segmented choice under its name). */
export function GroupItem({ children, testID }: { children: ReactNode; testID?: string }) {
  return (
    <View testID={testID} style={{ padding: space.gutter, gap: space.close }}>
      {children}
    </View>
  );
}

/**
 * One row: its name, a value at the right (under the name with large text), and a chevron
 * when it opens a page, ↗ when it opens the browser. One stop for the screen reader:
 * "Favorites, 12, link".
 */
export function GroupRow({
  title,
  value,
  detail,
  onPress,
  role = "link",
  hint,
  external = false,
  destructive = false,
  testID,
}: {
  title: string;
  value?: string;
  detail?: string;
  onPress?: () => void;
  role?: "link" | "button";
  hint?: string;
  /** Opens the browser: the ↗ glyph, and "Opens in your browser." as the hint. */
  external?: boolean;
  /** What deletes (Delete account): red words, no chevron. */
  destructive?: boolean;
  testID?: string;
}) {
  const t = useT();
  const { colors } = useTheme();
  // The value under the name with large text or when it is long: the name is never starved
  // into letter fragments ("Język modli / twy") by a value that keeps its own width.
  const stacked = valueUnderTitle(useWindowDimensions().fontScale, value);
  const label = spoken([title, detail, value].filter(Boolean).join(", "));
  const content = (
    <>
      <View style={{ flex: 1, minWidth: "40%", gap: 2, paddingVertical: space.close }}>
        <Text variant="rowTitle" tone={destructive ? "error" : "ink"}>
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
          style={{
            marginLeft: space.close,
            flexShrink: 1,
            maxWidth: "55%",
            textAlign: "right",
            fontVariant: ["lining-nums", "tabular-nums"],
          }}
        >
          {value}
        </Text>
      ) : null}
      {onPress && external ? <Glyph name="external" size={18} color={colors.inkFaint} /> : null}
      {onPress && !external && !destructive && role === "link" ? (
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
      accessibilityRole={external ? "link" : role}
      accessibilityLabel={label}
      accessibilityHint={external ? (hint ?? t("common.opensBrowser")) : hint}
      onPress={onPress}
      style={({ pressed }) => [rowStyle, pressed && { backgroundColor: colors.surfacePressed }]}
    >
      {content}
    </Focusable>
  );
}
