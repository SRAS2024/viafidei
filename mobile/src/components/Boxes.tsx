import {
  createContext,
  useContext,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from "react";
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
/**
 * 1.5 round 6 (tablet F11): boxes kept at one height (a parish card's two, EvenBoxes). Each box
 * says how tall it is drawn (`tell`) and is drawn at least `minHeight` tall: the tallest box's
 * height, given to the others (tallIs).
 */
export const EvenHeight = createContext<{
  minHeight: number | undefined;
  tell: (height: number) => void;
} | null>(null);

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
  const even = useContext(EvenHeight);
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
  // Beside the icon the words have the box less its sides (14 each), its edge (1 each), the icon
  // and the gap.
  const line = useOneLine(
    words,
    oneLine && Boolean(icon) && !round,
    2 * 14 + 2 + iconSize + space.tight,
  );
  const onLayout =
    line.onLayout || even
      ? (e: LayoutChangeEvent) => {
          line.onLayout?.(e);
          even?.tell(e.nativeEvent.layout.height);
        }
      : undefined;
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
      onLayout={onLayout}
      onPress={() => {
        if (newPress()) onPress();
      }}
      style={({ pressed: touching }) => ({
        minHeight: Math.max(side, even?.minHeight ?? 0),
        minWidth: side,
        maxWidth: "100%",
        flexShrink: 1,
        width: round ? side : undefined,
        height: round ? side : undefined,
        paddingHorizontal: round ? 0 : line.above ? space.hair : 14,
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
 * What a box with `oneLine` knows of its words (for `key`: the text size and the words): the
 * box's width, the words' own width on one line (`exact`, once they were seen on one line), the
 * most an estimate from wrapped lines gave (`est`), and whether the icon stands above them.
 */
export type OneLine = {
  key: string;
  box: number;
  exact: number | null;
  est: number | null;
  above: boolean;
};

/**
 * Pure and tested: where the icon stands, given what is known (`beside`: what the icon, the gap
 * and the sides take of the box's width). Above when the words' width on one line is more than
 * the room beside it, so they keep to one line under it where they can (and wrap there, centred,
 * where even that is too narrow: fewer lines than beside it); back beside only once they fit
 * beside it with a point to spare.
 *
 * Round 6 (the round 5 verifier): decided afresh from the latest width each time, with no
 * memory, words within half a point too wide for the room beside the icon flipped it for ever.
 * Beside it they wrapped, and the estimate from the wrapped lines (more than a space for each
 * break) sent the icon above; there they fitted on one line, and that line's own width, under the
 * threshold, sent it back. Now the words' own width, once seen, stands for the estimate, and the
 * way back needs a point more room than the way up, so a device's own rounding of the room (a
 * pixel, under half a point) cannot flip it either; words seen wrapping beside it go above it
 * whatever the sums say. One move at most for each new width or word width: never a loop.
 */
export function settleOneLine(s: OneLine, beside: number): OneLine {
  const words = s.exact ?? s.est;
  if (words === null || !(s.box > 0)) return s;
  const room = s.box - beside;
  const above = s.above ? words > room - 1 : words > room + 0.5;
  return above === s.above ? s : { ...s, above };
}

/**
 * Pure and tested: the words (for `key`) laid out as `lines`. Other words or another text size
 * start afresh, the icon beside them.
 */
export function linesSeen(
  s: OneLine,
  key: string,
  lines: readonly { width: number; height: number }[],
  beside: number,
): OneLine {
  const width = oneLineWidth(lines);
  if (width === null) return s;
  let next: OneLine = s.key === key ? s : { key, box: s.box, exact: null, est: null, above: false };
  if (lines.length === 1) {
    if (next.exact === null || Math.abs(next.exact - width) >= 0.5)
      next = { ...next, exact: width };
  } else {
    if (next.est === null || width > next.est + 0.5) next = { ...next, est: width };
    // Wrapped beside the icon: they do not fit there, whatever the sums say (a device's room can
    // be a pixel short of them).
    if (!next.above && next.box > 0) next = { ...next, above: true };
  }
  return settleOneLine(next, beside);
}

/** Pure and tested: the box laid out `width` wide. */
export function boxSeen(s: OneLine, width: number, beside: number): OneLine {
  return Math.abs(s.box - width) < 0.5 ? s : settleOneLine({ ...s, box: width }, beside);
}

/**
 * Whether a box's words are drawn under its icon (Box `oneLine`): settleOneLine, from the box's
 * width and the words' as laid out.
 *
 * Round 5 repair (tablet F11, the verifier): it was decided once, from the moment the words were
 * seen on two lines, until the window's width changed; the box stayed with its pin above at a
 * new, wider width. It is decided again whenever the box's width or the words' change.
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
  const [s, setS] = useState<OneLine>(() => ({
    key,
    box: 0,
    exact: null,
    est: null,
    above: false,
  }));
  if (!on) return { above: false, onTextLayout: undefined, onLayout: undefined };
  return {
    above: s.key === key && s.above,
    onTextLayout: (e) => setS((was) => linesSeen(was, key, e.nativeEvent.lines, beside)),
    onLayout: (e) => setS((was) => boxSeen(was, e.nativeEvent.layout.width, beside)),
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
