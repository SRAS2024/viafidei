import { useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from "react";
import {
  ActivityIndicator,
  type AccessibilityActionEvent,
  type AccessibilityActionInfo,
  type LayoutChangeEvent,
  type TextLayoutEvent,
  useWindowDimensions,
  View,
} from "react-native";

import type { ViewRef } from "@/a11y";
import { useTheme } from "@/theme";
import { radius, site, siteRadius, space } from "@/theme/tokens";
import { useAnchors } from "./anchors";
import { Focusable } from "./Focusable";
import { Icon, type IconName } from "./Icon";
import { useOnePress } from "./onePress";
import { Text } from "./Text";
import { useWholeWords, WholeWords } from "./wholeWords";

/**
 * One of the website's small outlined buttons (.vf-btn .vf-btn-sm .vf-btn-ghost): the boxes
 * a page's actions are drawn in (Share, Save, Latin, Greek, a chosen Mass) and, in the
 * app, the app's own actions in the same look (Pray this daily, Download, Set as my parish).
 *
 * Inter 500 14 in capitals, .06em tracking, the control edge, the website's 3 pt corners, at
 * least 44 pt / 48 dp. A box that is on or off (`pressed`) is a toggle button for the screen
 * reader ("Saved, on") and is filled with the action blue when on, as the
 * website's `aria-pressed` look. `round` draws an icon alone in a circle (the website's
 * pray-along megaphone); its name is then only spoken.
 *
 * 1.3.1: its words wrap only between words (wholeWords.tsx): where a word would break, the
 * icon goes above the words, and a word wider than the whole box is set just small enough.
 *
 * Pressed twice at once it is pressed once (1.4): what a box does, the same box takes back, or
 * asks whether to (Save, Set as my parish, the megaphone).
 */
export function Box({
  ref,
  label,
  spokenLabel,
  value,
  hint,
  icon,
  onPress,
  pressed,
  busy,
  disabled,
  round,
  emphasis,
  variant = "ghost",
  drawn,
  named = false,
  accessibilityActions,
  onAccessibilityAction,
  anchorId,
  oneLine = false,
  testID,
}: {
  ref?: Ref<ViewRef | null>;
  /** The drawn words (and the spoken name unless `spokenLabel` says more). */
  label: string;
  spokenLabel?: string;
  /**
   * What the box stands at, said after its name and never drawn (Holy Orders' degree beside
   * "Change Ordination"): Voice Control still finds it by the drawn words alone.
   */
  value?: string;
  hint?: string;
  icon?: IconName;
  onPress: () => void;
  /** On or off: a toggle button, blue when on. Leave out for a plain button. */
  pressed?: boolean;
  busy?: boolean;
  disabled?: boolean;
  /** An icon alone, in a circle the height of the boxes beside it. */
  round?: boolean;
  /** Drawn in the link colour (a prayer under way, so a sighted reader sees which one). */
  emphasis?: boolean;
  /** "primary": the website's filled blue (a parish page's Directions). */
  variant?: "ghost" | "primary";
  /** Words drawn in place of the label (a speed: "1×"). */
  drawn?: string;
  /**
   * Its name says how it stands ("Save", then "Saved"): drawn on or off as `pressed` says, but a
   * plain button for the screen reader, with no on or off of its own (1.5 round 4, Android: a
   * press is then heard once, as the box's new name, which TalkBack says by itself).
   */
  named?: boolean;
  accessibilityActions?: AccessibilityActionInfo[];
  onAccessibilityAction?: (e: AccessibilityActionEvent) => void;
  /** An "On this page" link's target: the jump puts the cursor on this box (the website's jump control). */
  anchorId?: string;
  /**
   * 1.5 round 5 (tablet F11): its words keep to one line where the box can hold them so: where
   * they wrap beside the icon, the icon goes above them and the box's sides come in to the
   * least, so the words have its whole width.
   */
  oneLine?: boolean;
  testID?: string;
}) {
  const { colors, minTarget } = useTheme();
  const own = useRef<ViewRef>(null);
  useImperativeHandle<ViewRef | null, ViewRef | null>(ref, () => own.current);
  const anchors = useAnchors();
  useEffect(() => (anchorId ? anchors.register(anchorId, own) : undefined), [anchors, anchorId]);
  const newPress = useOnePress();
  const { fontScale } = useWindowDimensions();
  const iconSize = Math.round(18 * Math.min(fontScale, 2));
  const on = pressed === true;
  /** On or off for the screen reader too: a toggle button. */
  const toggle = pressed !== undefined && !named;
  const filled = on || variant === "primary";
  const inactive = Boolean(disabled || busy);
  const ink = filled ? colors.onAccent : emphasis ? colors.link : colors.ink;
  const words = drawn ?? label;
  const fit = useWholeWords(words);
  // Beside the icon the words have the box less its sides (14 each), its edge (1 each), the icon
  // and the gap.
  const line = useOneLine(
    words,
    oneLine && Boolean(icon) && !round,
    2 * 14 + 2 + iconSize + space.tight,
  );
  /** The icon stands above the words: a word would break, or the words keep to one line. */
  const above = fit.whole || line.above;
  const onTextLayout =
    fit.onTextLayout || line.onTextLayout
      ? (e: TextLayoutEvent) => {
          fit.onTextLayout?.(e);
          line.onTextLayout?.(e);
        }
      : undefined;
  return (
    <Focusable
      ref={own}
      testID={testID}
      accessibilityRole={toggle ? "togglebutton" : "button"}
      accessibilityLabel={spokenLabel ?? label}
      accessibilityValue={value ? { text: value } : undefined}
      accessibilityHint={hint}
      accessibilityState={{
        ...(toggle ? { checked: on } : null),
        busy: Boolean(busy),
        disabled: inactive,
      }}
      accessibilityActions={accessibilityActions}
      onAccessibilityAction={onAccessibilityAction}
      aria-disabled={inactive}
      disabled={inactive}
      onLayout={line.onLayout}
      onPress={() => {
        if (newPress()) onPress();
      }}
      style={({ pressed: touching }) => ({
        minHeight: minTarget,
        minWidth: minTarget,
        maxWidth: "100%",
        flexShrink: 1,
        width: round ? minTarget : undefined,
        paddingHorizontal: round ? 0 : line.above ? space.hair : 14,
        paddingVertical: round ? 0 : 6,
        borderRadius: round ? radius.round : siteRadius.control,
        borderWidth: 1,
        borderColor: filled
          ? (colors.accentEdge ?? (touching ? colors.accentPressed : colors.accent))
          : emphasis
            ? colors.link
            : touching
              ? colors.ink
              : colors.ruleControl,
        backgroundColor: filled
          ? touching
            ? colors.accentPressed
            : colors.accent
          : touching
            ? colors.surfacePressed
            : "transparent",
        // Words drawn one by one stand under the icon (wholeWords.tsx), and words kept to one
        // line (oneLine).
        flexDirection: above ? "column" : "row",
        alignItems: "center",
        justifyContent: "center",
        gap: space.tight,
        opacity: inactive && !busy ? 0.5 : 1,
      })}
    >
      {busy ? (
        <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <ActivityIndicator color={filled ? colors.onAccent : colors.link} />
        </View>
      ) : icon ? (
        <Icon name={icon} size={iconSize} color={ink} />
      ) : null}
      {round ? null : fit.whole ? (
        <WholeWords
          text={words}
          variant="button"
          weight="medium"
          uppercase
          style={{ color: ink, textAlign: "center" }}
        />
      ) : (
        <Text
          variant="button"
          weight="medium"
          uppercase
          onTextLayout={onTextLayout}
          style={{ color: ink, textAlign: "center", flexShrink: 1 }}
        >
          {words}
        </Text>
      )}
    </Focusable>
  );
}

/**
 * Pure and tested: a text's width on one line, from its lines as laid out: the one line's own
 * width, or (wrapped) its lines' widths together, with a space's room at least for each break
 * (half a line's height: a space of the button type, its tracking included, is less).
 */
export function oneLineWidth(lines: readonly { width: number; height: number }[]): number | null {
  if (lines.length === 0) return null;
  if (lines.length === 1) return lines[0]!.width;
  return lines.reduce((sum, l, i) => sum + l.width + (i > 0 ? l.height / 2 : 0), 0);
}

/**
 * Whether a box's words are drawn under its icon (Box `oneLine`): while they are wider than the
 * room beside it (`beside`: what the icon, the gap and the sides take of the box's width), so they
 * keep to one line under it where they can.
 *
 * Round 5 repair (tablet F11, the verifier): it was decided once, from the moment the words were
 * seen on two lines, until the window's width changed. On the tablet the window's new width came
 * before the card's, the words wrapped once more at the old width, and the box stayed with its
 * pin above at the new, wider one. Now it is decided again whenever the box's width or the words'
 * change, from the words' own width on one line (oneLineWidth) and the box's.
 */
function useOneLine(
  text: string,
  on: boolean,
  beside: number,
): {
  above: boolean;
  onTextLayout: ((e: TextLayoutEvent) => void) | undefined;
  onLayout: ((e: LayoutChangeEvent) => void) | undefined;
} {
  const { fontScale } = useWindowDimensions();
  const key = `${fontScale}|${text}`;
  const [box, setBox] = useState(0);
  const [natural, setNatural] = useState<{ key: string; width: number } | null>(null);
  const words = natural?.key === key ? natural.width : null;
  const above = on && box > 0 && words !== null && words > box - beside + 0.5;
  if (!on) return { above: false, onTextLayout: undefined, onLayout: undefined };
  return {
    above,
    onTextLayout: (e) => {
      const width = oneLineWidth(e.nativeEvent.lines);
      if (width === null) return;
      setNatural((was) =>
        was?.key === key && Math.abs(was.width - width) < 0.5 ? was : { key, width },
      );
    },
    onLayout: (e) => {
      const width = e.nativeEvent.layout.width;
      setBox((was) => (Math.abs(was - width) < 0.5 ? was : width));
    },
  };
}

/**
 * The website's row of actions under a title (.vf-detail-actions): the boxes side by side at
 * their own widths, 8 pt apart, wrapping onto as many lines as the width and the text size
 * need, in the order given (the screen reader's order too).
 */
export function BoxRow({
  children,
  label,
  align = "start",
  testID,
}: {
  children: ReactNode;
  /** A name for the group ("Prayer language"), when the boxes are one choice. */
  label?: string;
  align?: "start" | "center";
  testID?: string;
}) {
  return (
    <View
      testID={testID}
      accessibilityLabel={label}
      style={{
        flexDirection: "row",
        flexWrap: "wrap",
        alignItems: "center",
        justifyContent: align === "center" ? "center" : "flex-start",
        gap: site.actionsGap,
      }}
    >
      {children}
    </View>
  );
}
