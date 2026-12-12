import { Children, createContext, isValidElement, use, type ReactNode, type Ref } from "react";
import { ActivityIndicator, useWindowDimensions, View } from "react-native";

import type { ViewRef } from "@/a11y";
import { stackLabels, useTheme } from "@/theme";
import { radius, siteRadius, size, space } from "@/theme/tokens";
import { Focusable } from "./Focusable";
import { Icon, type IconName } from "./Icon";
import { Text } from "./Text";
import { useWholeWords, WholeWords } from "./wholeWords";

export type ButtonProps = {
  /** For the screen reader to be put on it (what it stood on has gone). */
  ref?: Ref<ViewRef>;
  label: string;
  /** What the screen reader says when the drawn label alone is too short ("Remove Hail Mary from favorites"). */
  spokenLabel?: string;
  onPress: () => void;
  /**
   * The website's three treatments plus its red: primary (blue fill, affirmative), secondary
   * (outlined, neutral), quiet (a text action in sentence case, as "Forgot password?") and
   * danger (red fill: only for what deletes).
   */
  variant?: "primary" | "secondary" | "quiet" | "danger";
  hint?: string;
  disabled?: boolean;
  /** Said instead of a silent dim: why the button can't be used now. */
  disabledHint?: string;
  busy?: boolean;
  /** As wide as what holds it (forms, sheets, players), so stacked controls line up. */
  block?: boolean;
  /** A line icon before the words (decorative: the words are the name). */
  icon?: IconName;
  /** A line icon after the words ("Next day ›"). */
  iconAfter?: IconName;
  /** 1.1: the one large action of a screen (52 pt: Pray along, the welcome's buttons). */
  large?: boolean;
  /** A capsule (the app's round controls) instead of the website's 3 pt corners. */
  pill?: boolean;
  testID?: string;
};

/** Inside a ButtonRow each button fills its share of the row, top to bottom too. */
const RowContext = createContext(false);

/**
 * The website's button (.vf-btn): Inter 500, uppercase, .06em tracking, at least 44 pt / 48 dp,
 * the website's 3 pt corners (1.2: the owner asked for the website's look again; a capsule
 * for a pill). A quiet button is the website's text action: sentence case, the link colour.
 * 1.3.1: its words wrap only between words (wholeWords.tsx): where a word would break, the
 * icon goes above the words, and a word wider than the whole button is set just small enough.
 */
export function Button({
  ref,
  label,
  spokenLabel,
  onPress,
  variant = "primary",
  hint,
  disabled,
  disabledHint,
  busy,
  block,
  icon,
  iconAfter,
  large,
  pill,
  testID,
}: ButtonProps) {
  const { colors, minTarget } = useTheme();
  const inRow = use(RowContext);
  // An icon keeps pace with the words beside it (up to twice its size).
  const iconSize = Math.round(18 * Math.min(useWindowDimensions().fontScale, 2));
  const inactive = Boolean(disabled || busy);
  const filled = variant === "primary" || variant === "danger";
  const quiet = variant === "quiet";
  const fill =
    variant === "danger"
      ? { rest: colors.destructive, pressed: colors.destructivePressed }
      : { rest: colors.accent, pressed: colors.accentPressed };
  const ink = filled ? colors.onAccent : quiet ? colors.link : colors.ink;
  const fit = useWholeWords(label);
  return (
    <Focusable
      ref={ref}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={spokenLabel ?? label}
      accessibilityHint={inactive && disabledHint ? disabledHint : hint}
      aria-disabled={inactive}
      aria-busy={Boolean(busy)}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: large ? Math.max(size.largeControl, minTarget) : minTarget,
        minWidth: minTarget,
        alignSelf: block || inRow ? "stretch" : undefined,
        flexGrow: inRow ? 1 : undefined,
        paddingHorizontal: quiet ? space.tight : space.gutter + 4,
        paddingVertical: space.tight,
        borderRadius: pill ? radius.chip : siteRadius.control,
        alignItems: "center",
        justifyContent: "center",
        // Words drawn one by one stand under the icon (wholeWords.tsx).
        flexDirection: fit.whole ? "column" : "row",
        gap: space.tight,
        opacity: inactive ? 0.55 : 1,
        backgroundColor: filled
          ? pressed
            ? fill.pressed
            : fill.rest
          : pressed
            ? colors.surfacePressed
            : "transparent",
        borderWidth: quiet ? 0 : 1,
        borderColor:
          variant === "secondary"
            ? colors.ruleControl
            : variant === "primary"
              ? (colors.accentEdge ?? fill.rest)
              : fill.rest,
      })}
    >
      {busy ? (
        <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <ActivityIndicator color={filled ? colors.onAccent : colors.link} />
        </View>
      ) : icon ? (
        <Icon name={icon} size={iconSize} color={ink} />
      ) : null}
      {fit.whole ? (
        <WholeWords
          text={label}
          variant={quiet ? "action" : "button"}
          weight="medium"
          uppercase={!quiet}
          style={{ textAlign: "center", color: ink }}
          after={iconAfter ? <Icon name={iconAfter} size={iconSize} color={ink} /> : null}
        />
      ) : (
        <Text
          variant={quiet ? "action" : "button"}
          weight="medium"
          uppercase={!quiet}
          onTextLayout={fit.onTextLayout}
          style={{ textAlign: "center", color: ink, flexShrink: 1 }}
        >
          {label}
        </Text>
      )}
      {iconAfter && !fit.whole ? <Icon name={iconAfter} size={iconSize} color={ink} /> : null}
    </Focusable>
  );
}

/**
 * Buttons side by side at equal widths and equal heights, so a row is symmetrical whatever
 * its words: two to a row (an odd last one takes the whole row). With large text, or when
 * asked, they stack one under another, each the full width. Order (and so the screen
 * reader's order) is the order given.
 */
export function ButtonRow({
  children,
  columns = 2,
  testID,
}: {
  children: ReactNode;
  columns?: 1 | 2;
  testID?: string;
}) {
  const { fontScale } = useWindowDimensions();
  const items = Children.toArray(children).filter(Boolean);
  // The drawn words of each button (a Button's label, the Favorite toggle's `drawn`).
  const labels = items.flatMap((c) => {
    if (!isValidElement(c)) return [];
    const p = c.props as { label?: unknown; drawn?: unknown };
    const text = typeof p.drawn === "string" ? p.drawn : p.label;
    return typeof text === "string" ? [text] : [];
  });
  // Large text, or a label too long for half the width ("Ustaw przypomnienie"): one per row,
  // so no word is ever broken in the middle.
  const perRow = stackLabels(fontScale, labels) ? 1 : columns;
  const rows: ReactNode[][] = [];
  for (let i = 0; i < items.length; i += perRow) rows.push(items.slice(i, i + perRow));
  return (
    <RowContext value>
      <View style={{ gap: space.tight }} testID={testID}>
        {rows.map((row, r) => (
          <View key={r} style={{ flexDirection: "row", gap: space.tight }}>
            {row.map((child, c) => (
              <View key={c} style={{ flex: 1, flexDirection: "column" }}>
                {child}
              </View>
            ))}
          </View>
        ))}
      </View>
    </RowContext>
  );
}

/** For controls drawn like a button but not a Button (the Favorite toggle): fill a row's share. */
export function useInButtonRow(): boolean {
  return use(RowContext);
}

/**
 * A square button that shows only a line icon (‹ and › around a date): outlined as the
 * website's secondary button, at least 44 pt / 48 dp each way. Its name is spoken (and is
 * what Voice Control answers to).
 */
export function IconButton({
  label,
  icon,
  onPress,
  hint,
  disabled,
  disabledHint,
  testID,
}: {
  label: string;
  icon: IconName;
  onPress: () => void;
  hint?: string;
  disabled?: boolean;
  disabledHint?: string;
  testID?: string;
}) {
  const { colors, minTarget } = useTheme();
  return (
    <Focusable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={disabled && disabledHint ? disabledHint : hint}
      aria-disabled={Boolean(disabled)}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        width: minTarget,
        height: minTarget,
        borderRadius: siteRadius.control,
        borderWidth: 1,
        borderColor: colors.ruleControl,
        alignItems: "center",
        justifyContent: "center",
        opacity: disabled ? 0.55 : 1,
        backgroundColor: pressed ? colors.surfacePressed : "transparent",
      })}
    >
      <Icon name={icon} size={22} color={colors.ink} />
    </Focusable>
  );
}
