import { Children, Fragment, isValidElement, type ReactNode } from "react";
import { useWindowDimensions, View } from "react-native";

import { mainLanguage, spoken, useA11yFlag, useVoiceFor } from "@/a11y";
import { haptics } from "@/feedback/haptics";
import { useTheme, valueUnderTitle } from "@/theme";
import { siteRadius, size, space, type TypeRole } from "@/theme/tokens";
import { Eyebrow } from "./Eyebrow";
import { Focusable, pressedLook } from "./Focusable";
import { Icon, type IconName } from "./Icon";
import { Text } from "./Text";

/**
 * An inset grouped card of rows (DESIGN-1.1 §8.2; the platform's grouped list, in the
 * website's colours): an eyebrow over the card names the group (a heading for the screen
 * reader), the rows sit inside one card (surfaceCard, 12 pt corners) with hairlines between
 * them inset 16 pt, and an optional note under the card. Used by the Prayers hub, Profile,
 * Downloads, Reminders and the other lists of a few rows.
 */
export function GroupedList({
  title,
  note,
  children,
  inset = true,
  testID,
}: {
  /** The group's name, drawn as an eyebrow over the card (a heading). */
  title?: string;
  /** A line under the card (help text). */
  note?: string;
  children: ReactNode;
  /** Off when it already sits inside the page's gutters (a two-column pane, a grid cell). */
  inset?: boolean;
  testID?: string;
}) {
  const { colors, scheme } = useTheme();
  const highContrast = useA11yFlag("highContrast");
  const rows = Children.toArray(children).filter((c) => isValidElement(c));
  return (
    <View
      testID={testID}
      style={{
        paddingHorizontal: inset ? space.gutter : 0,
        paddingTop: space.wide,
        gap: space.tight,
      }}
    >
      {title ? (
        <View style={{ paddingHorizontal: space.gutter - 2 }}>
          <Eyebrow accessibilityRole="header">{title}</Eyebrow>
        </View>
      ) : null}
      <View
        testID={testID ? `${testID}-card` : undefined}
        style={{
          backgroundColor: colors.surfaceCard,
          borderRadius: siteRadius.control,
          borderWidth: 1,
          borderColor: highContrast ? colors.ruleStrong : colors.rule,
          overflow: "hidden",
          // The light theme's card shadow (none in dark: the lighter card carries the depth).
          ...(scheme === "light"
            ? {
                shadowColor: "#000",
                shadowOpacity: 0.06,
                shadowRadius: 12,
                shadowOffset: { width: 0, height: 2 },
                elevation: 1,
              }
            : null),
        }}
      >
        {rows.map((row, i) => (
          <Fragment key={(isValidElement(row) && row.key) || i}>
            {i > 0 ? (
              <View
                aria-hidden
                style={{
                  height: 1,
                  marginLeft: space.gutter,
                  backgroundColor: highContrast ? colors.ruleStrong : colors.rule,
                }}
              />
            ) : null}
            {row}
          </Fragment>
        ))}
      </View>
      {note ? (
        <Text variant="meta" tone="faint" style={{ paddingHorizontal: space.gutter - 2 }}>
          {note}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * A row inside a GroupedList: the name (serif, the website's link-row size), an optional
 * detail under it, a value at the trailing edge (a count, a choice), and the row's sign: a
 * chevron when it opens a page, an arrow out when it opens the browser, a tick when it is the
 * chosen one. One stop for the screen reader ("Saints, 6,420, link"). With large text the
 * value moves under the name.
 */
export function GroupedRow({
  title,
  detail,
  value,
  onPress,
  role = "link",
  hint,
  selected,
  external,
  destructive,
  icon,
  chevron,
  lang,
  titleVariant = "rowTitle",
  testID,
}: {
  title: string;
  detail?: string;
  value?: string;
  onPress?: () => void;
  role?: "link" | "button" | "radio";
  hint?: string;
  selected?: boolean;
  /** Opens outside the app (the browser): an arrow instead of the chevron. */
  external?: boolean;
  /** Deletes something: drawn in the error colour (Delete account). */
  destructive?: boolean;
  /** A line icon before the name (decorative). */
  icon?: IconName;
  /** A button row that opens a choice (a sheet) shows the chevron too. */
  chevron?: boolean;
  lang?: string;
  titleVariant?: Extract<TypeRole, "rowTitle" | "note" | "cardTitle">;
  testID?: string;
}) {
  const { colors, minTarget } = useTheme();
  // The value under the name with large text or when it is long: the name is never starved
  // into letter fragments ("Język modli / twy") by a value that keeps its own width.
  const stacked = valueUnderTitle(useWindowDimensions().fontScale, value);
  const label = spoken([title, detail, value].filter(Boolean).join(", "));
  const language = useVoiceFor()(
    mainLanguage([{ text: title, lang }, { text: detail }, { text: value }]),
  );
  const content = (
    <>
      {icon ? (
        <View aria-hidden>
          <Icon name={icon} size={22} color={destructive ? colors.errorText : colors.inkFaint} />
        </View>
      ) : null}
      <View style={{ flex: 1, minWidth: "40%", paddingVertical: space.close, gap: 2 }}>
        <Text
          variant={titleVariant}
          lang={lang}
          style={destructive ? { color: colors.errorText } : undefined}
        >
          {title}
        </Text>
        {detail ? (
          <Text variant="meta" tone="faint">
            {detail}
          </Text>
        ) : null}
        {value && stacked ? (
          <Text
            variant="meta"
            tone="faint"
            style={{ fontVariant: ["lining-nums", "tabular-nums"] }}
          >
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
      {role === "radio" && selected ? (
        <View style={{ marginLeft: space.tight }} aria-hidden>
          <Icon name="check" size={22} color={colors.link} />
        </View>
      ) : null}
      {onPress && (role === "link" || (role === "button" && chevron)) ? (
        <View aria-hidden>
          <Icon
            name={external ? "external" : "chevronRight"}
            size={external ? 18 : 20}
            color={colors.inkFaint}
          />
        </View>
      ) : null}
    </>
  );
  const rowStyle = {
    minHeight: Math.max(size.linkRow, minTarget),
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: space.close,
    paddingHorizontal: space.gutter,
  };
  if (!onPress) {
    return (
      <View
        accessible
        accessibilityLabel={label}
        accessibilityLanguage={language}
        style={rowStyle}
        testID={testID}
      >
        {content}
      </View>
    );
  }
  return (
    <Focusable
      testID={testID}
      accessibilityRole={role}
      accessibilityLabel={label}
      accessibilityLanguage={language}
      accessibilityHint={hint}
      // One state for one of several (r4 sac): checked; iOS makes it selected (stateInWords).
      aria-checked={role === "radio" ? Boolean(selected) : undefined}
      onPress={() => {
        // A choice gives the selection tick (DESIGN-1.1 §9.6); opening a page gives none.
        if (role === "radio" && !selected) haptics.selection();
        onPress();
      }}
      // Rows inside a card only dim (a scale would pull them off the card's edge).
      style={({ pressed }) => [
        rowStyle,
        pressed && { backgroundColor: colors.surfacePressed },
        pressedLook(pressed, true),
      ]}
    >
      {content}
    </Focusable>
  );
}
