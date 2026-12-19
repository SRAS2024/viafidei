import { useEffect, useImperativeHandle, useRef, type ReactNode, type Ref } from "react";
import {
  ActivityIndicator,
  type AccessibilityActionEvent,
  type AccessibilityActionInfo,
  useWindowDimensions,
  View,
} from "react-native";

import type { ViewRef } from "@/a11y";
import { useTheme } from "@/theme";
import { radius, site, siteRadius, space, type as typeScale } from "@/theme/tokens";
import { useAnchors } from "./anchors";
import { Focusable } from "./Focusable";
import { Icon, type IconName } from "./Icon";
import { useOnePress } from "./onePress";
import { Text } from "./Text";
import { useWholeWords, WholeWords } from "./wholeWords";

/** A box's padding above and below its words, and its edge (points). */
const BOX_PAD_Y = 6;
const BOX_EDGE = 1;

/**
 * Pure and tested: the side of a round box (the pray-along megaphone, its Stop): as tall as a box
 * with one line of words beside it at the reader's text size, so it grows with them (1.5 round 5,
 * iPad F8: 44 pt beside 78 pt boxes at the largest sizes), and never under the least target.
 */
export function roundSide(minTarget: number, fontScale: number): number {
  const line = Math.round(typeScale.button.size * typeScale.button.line);
  const oneLine = Math.round(line * Math.max(1, fontScale)) + 2 * (BOX_PAD_Y + BOX_EDGE);
  return Math.max(minTarget, oneLine);
}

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
 * asks whether to (Save, Set as my parish, the megaphone). Its "activate" action, where a box
 * offers one (the Latin and Greek boxes on Android), counts as a press for this too.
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
  const side = round ? roundSide(minTarget, fontScale) : minTarget;
  const on = pressed === true;
  /** On or off for the screen reader too: a toggle button. */
  const toggle = pressed !== undefined && !named;
  const filled = on || variant === "primary";
  const inactive = Boolean(disabled || busy);
  const ink = filled ? colors.onAccent : emphasis ? colors.link : colors.ink;
  const words = drawn ?? label;
  const fit = useWholeWords(words);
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
      onAccessibilityAction={
        onAccessibilityAction
          ? (e) => {
              // "activate" is a press too (TalkBack's double tap on Android, Switch Access, Voice
              // Access): pressed twice at once, it is pressed once, as a touch is (1.5, round 4).
              if (e.nativeEvent.actionName === "activate" && !newPress()) return;
              onAccessibilityAction(e);
            }
          : undefined
      }
      aria-disabled={inactive}
      disabled={inactive}
      onPress={() => {
        if (newPress()) onPress();
      }}
      style={({ pressed: touching }) => ({
        minHeight: side,
        minWidth: side,
        maxWidth: "100%",
        flexShrink: 1,
        width: round ? side : undefined,
        height: round ? side : undefined,
        paddingHorizontal: round ? 0 : 14,
        paddingVertical: round ? 0 : BOX_PAD_Y,
        borderRadius: round ? radius.round : siteRadius.control,
        borderWidth: BOX_EDGE,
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
        // Words drawn one by one stand under the icon (wholeWords.tsx).
        flexDirection: fit.whole ? "column" : "row",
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
          onTextLayout={fit.onTextLayout}
          style={{ color: ink, textAlign: "center", flexShrink: 1 }}
        >
          {words}
        </Text>
      )}
    </Focusable>
  );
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
