import { useState, type ReactNode } from "react";
import { type TextLayoutEvent, useWindowDimensions, View } from "react-native";

import { tracking, type } from "@/theme/tokens";
import { MAX_SCALE, Text, type AppTextProps } from "./Text";

/**
 * 1.3.1: one rule for every labelled button (Button, and the boxes of an item page: Share,
 * Favorite, Pray this daily, Download, the Latin and Greek boxes): a label wraps only between
 * words, never inside one, at every text size and in every language. The store pictures
 * showed "COMPARTI / R", "COMPARTI / LHAR", "UDOSTĘPN / IJ" and "ULUBIONYC / H" at the
 * largest text size on a 402 pt iPhone: the word was wider than the room beside the icon, or
 * than the whole box.
 *
 * The label is drawn exactly as before, and the text engine's own lines are read
 * (onTextLayout). Only where it broke a word does the control draw its words one by one
 * (WholeWords): the icon above them, the words wrapping between words, and a word wider than
 * the whole control set just small enough to fit (the engine's own fitting); every other word
 * keeps the reader's size. Nothing changes where no word breaks, so the default text size
 * looks as it did.
 *
 * Between words means at a space, or after a hyphen or dash the label writes
 * ("Via-Fidei- / Vereinbarung", "Sumang- / ayon"), as in print. Chinese, written without
 * spaces, breaks between its characters as it always does; Korean keeps its words whole.
 */

/** A laid-out line as the text engine reports it (onTextLayout's lines). */
export type LaidOutLine = { text: string };

const SPACE = /\s/u;
/** A written hyphen, dash or slash: a line may end after it. */
const BREAK_AFTER = /[-\u2010\u2013\u2014/]/u;
/** Chinese and Japanese characters (and their punctuation): a line may end beside them. */
const IDEOGRAPHIC =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\u3000-\u303f\uff00-\uffef]/u;

/** Pure and tested: whether the engine's lines end inside a word ("COMPARTI" / "R"). */
export function breaksInsideWord(lines: readonly LaidOutLine[]): boolean {
  for (let i = 0; i + 1 < lines.length; i++) {
    const end = [...(lines[i]?.text ?? "")].pop();
    const start = [...(lines[i + 1]?.text ?? "")][0];
    if (end === undefined || start === undefined) continue;
    if (SPACE.test(end) || SPACE.test(start) || BREAK_AFTER.test(end)) continue;
    if (IDEOGRAPHIC.test(end) || IDEOGRAPHIC.test(start)) continue;
    return true;
  }
  return false;
}

/**
 * Pure and tested: a label's words (split at its spaces; a no-break space holds), each in the
 * pieces a line may end after (its written hyphens and dashes): "Via-Fidei-Vereinbarung
 * lesen" is [["Via-", "Fidei-", "Vereinbarung"], ["lesen"]].
 */
export function wordsOf(text: string): string[][] {
  return text
    .split(/[^\S\u00a0\u202f]+/u)
    .filter(Boolean)
    .map((word) =>
      (word.match(/[^-\u2010\u2013\u2014/]*(?:[-\u2010\u2013\u2014/]+|$)/gu) ?? [word]).filter(
        Boolean,
      ),
    );
}

/** The letters a label draws, however its lines fell and whatever its case. */
function squash(text: string): string {
  return text.replace(/\s/gu, "").toUpperCase();
}

/**
 * Pure and tested: whether `text` as laid out has a word broken. Lines of another text (a late
 * report from before a change) are not taken.
 */
export function laidOutBroken(text: string, lines: readonly LaidOutLine[]): boolean {
  return squash(lines.map((l) => l.text).join("")) === squash(text) && breaksInsideWord(lines);
}

/**
 * Whether a control draws its words one by one: from the moment its own lines are seen to
 * break a word. It starts over (drawn as one text again) when the words, the text size or the
 * window's width change, so a wider window or a smaller size gets the control's usual look
 * back.
 */
export function useWholeWords(text: string): {
  whole: boolean;
  onTextLayout: ((e: TextLayoutEvent) => void) | undefined;
} {
  const { fontScale, width } = useWindowDimensions();
  const key = `${fontScale}|${width}|${text}`;
  const [brokenAt, setBrokenAt] = useState<string | null>(null);
  const whole = brokenAt === key;
  return {
    whole,
    onTextLayout: whole
      ? undefined
      : (e) => {
          if (laidOutBroken(text, e.nativeEvent.lines)) setBrokenAt(key);
        },
  };
}

const wrap = {
  flexDirection: "row",
  flexWrap: "wrap",
  justifyContent: "center",
  alignItems: "center",
} as const;

/**
 * A control's words drawn one by one (useWholeWords): centred (or, 1.4, from the leading edge:
 * a link in a sentence), a space apart, wrapping only between them (and after a hyphen a word
 * writes). A word wider than the whole control is set just small enough to fit on its line; the
 * others keep the reader's size. `after` follows the last word (a trailing icon).
 */
export function WholeWords({
  text,
  after,
  align = "center",
  style,
  ...props
}: AppTextProps & { text: string; after?: ReactNode; align?: "center" | "start" }) {
  const { fontScale } = useWindowDimensions();
  const role = props.variant ?? "body";
  const cap = props.maxFontSizeMultiplier ?? MAX_SCALE[role] ?? fontScale;
  const size = type[role].size * Math.min(fontScale, cap);
  // A space as the engine leaves one between words (Inter's is 0.27 em), and the tracking.
  const gap = Math.round(size * 0.27 + (props.uppercase ? type[role].size * tracking.button : 0));
  const line = align === "start" ? { ...wrap, justifyContent: "flex-start" as const } : wrap;
  const piece = (words: string, key: number) => (
    <Text
      key={key}
      {...props}
      numberOfLines={1}
      adjustsFontSizeToFit
      style={[style, { flexShrink: 1 }]}
    >
      {words}
    </Text>
  );
  return (
    <View testID="whole-words" style={[line, { alignSelf: "stretch", columnGap: gap }]}>
      {wordsOf(text).map((pieces, i) =>
        pieces.length === 1 ? (
          piece(pieces[0] ?? "", i)
        ) : (
          // A word written with hyphens: its pieces may take a line each, no space between.
          <View key={i} style={[line, { flexShrink: 1 }]}>
            {pieces.map(piece)}
          </View>
        ),
      )}
      {after}
    </View>
  );
}
