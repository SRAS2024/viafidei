import { useWindowDimensions, View } from "react-native";

import type { ReactNode, Ref } from "react";

import { mainLanguage, spoken, useA11yFlag, useVoiceFor, type ViewRef } from "@/a11y";
import { useTheme } from "@/theme";
import { fonts, site, siteRadius, space, type } from "@/theme/tokens";
import { Focusable, pressedLook } from "./Focusable";
import { Text } from "./Text";
import { WaitsLine } from "./WaitsLine";

/**
 * The website's card ground (.vf-entry, .vf-card, .vf-panel): the card fill, a hairline edge
 * at ink 8 %, the website's 3 pt corners and no shadow (the website lifts a card only under
 * the pointer). More contrast (iOS Increase Contrast, Android High contrast text) draws the
 * stronger rule.
 */
export function useCardFrame() {
  const { colors } = useTheme();
  const highContrast = useA11yFlag("highContrast");
  return {
    borderRadius: siteRadius.control,
    borderWidth: 1,
    borderColor: highContrast ? colors.ruleStrong : colors.rule,
    backgroundColor: colors.surfaceCard,
  };
}

/** The endings that make another form of the same word: "vocations", "vocational". */
const SIMPLE_ENDINGS = ["s", "es", "al", "als"];

function words(text: string): string[] {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .split(" ")
    .filter(Boolean);
}

function sameWord(a: string, b: string): boolean {
  if (a === b) return true;
  const [shorter, longer] = a.length < b.length ? [a, b] : [b, a];
  return (
    shorter.length >= 5 &&
    longer.startsWith(shorter) &&
    SIMPLE_ENDINGS.includes(longer.slice(shorter.length))
  );
}

/**
 * Pure and tested: a line under a title that says nothing the title does not ("Almsgiving"
 * under "Almsgiving", "Penance" under "Friday Penance") is left off, as the website's cards
 * do (ContentCard.lineRepeatsTitle): a screen reader would otherwise read the word twice.
 */
export function lineRepeatsTitle(title: string, line: string): boolean {
  const titleWords = words(title);
  const lineWords = words(line);
  return lineWords.length > 0 && lineWords.every((w) => titleWords.some((o) => sameWord(w, o)));
}

/**
 * Pure and tested: the website's lines of description beside a title of this length
 * (ContentCard.summaryLinesFor): a long title gives up a line of description, so cards side
 * by side keep one height.
 */
export function summaryLinesFor(title: string, wanted = 4): number {
  const titleLines = Math.max(1, Math.ceil(title.trim().length / 32));
  return Math.max(2, wanted + 1 - titleLines);
}

/**
 * Pure and tested: the card's lines under its title, in order, without repeats of the title.
 * `keepSubtitle` keeps the first line even when the title holds its words: a parish's kind
 * ("Parish" under "St. Mary Parish") is always printed, as the website's ParishCard does.
 */
export function cardLines(
  title: string,
  subtitle: string | undefined,
  meta: readonly (string | null | undefined)[] | undefined,
  keepSubtitle = false,
): string[] {
  const out: string[] = [];
  [subtitle, ...(meta ?? [])].forEach((line, i) => {
    const l = line?.trim();
    if (!l || out.includes(l)) return;
    if (!(keepSubtitle && i === 0) && lineRepeatsTitle(title, l)) return;
    out.push(l);
  });
  return out;
}

/**
 * One item of a collection, as the website's card (ContentCard, .vf-entry): the title first
 * and largest (Cormorant 23), then its short lines (Inter 15, faint: a type, a patronage, a
 * feast day, years), a novena's intention in italic, the description cut to a few lines
 * (Cormorant 18), and the quiet "Open →" on the bottom line when the list has one.
 *
 * The whole card is one link for the screen reader: its name is the title, then the lines
 * and the description, as the website's stretched link. With large text nothing is cut.
 * `trailing` holds controls of its own under the words (Today's Pray along, a parish's
 * Directions): the words are then one stop and each control another.
 */
export function Card({
  ref,
  title,
  subtitle,
  keepSubtitle,
  excerpt,
  address,
  meta,
  waits,
  theme,
  action,
  onPress,
  hint,
  lang,
  trailing,
  fill,
  testID,
}: {
  /** A card that opens a page: its one stop, for the screen reader to be put on. */
  ref?: Ref<ViewRef>;
  title: string;
  /** The first short line under the title (the website's meta). */
  subtitle?: string;
  /** Prints the subtitle even when the title holds its words (a parish's kind). */
  keepSubtitle?: boolean;
  excerpt?: string;
  /**
   * A postal address, one line per part, never cut: the website's .vf-address on a parish
   * card (Cormorant 500, 18 / 1.45, ink-soft). Spoken as one phrase after the short lines.
   */
  address?: readonly string[];
  /** More short lines, one under another. */
  meta?: readonly (string | null | undefined)[];
  /** It is not, or not all, in the member's account yet: the words that say so. */
  waits?: string | null;
  /** A thematic sentence under the title (a novena's intention), in italic. */
  theme?: string;
  /** The quiet action on the card's bottom line ("Open"), drawn with its arrow. */
  action?: string;
  onPress?: () => void;
  hint?: string;
  lang?: string;
  trailing?: ReactNode;
  /** Grows to the height of its row (cards side by side in a grid keep one height). */
  fill?: boolean;
  testID?: string;
}) {
  const { colors } = useTheme();
  const frameLook = useCardFrame();
  const { fontScale } = useWindowDimensions();
  const lines = cardLines(title, subtitle, meta, keepSubtitle);
  const themeLine = theme && !lineRepeatsTitle(title, theme) ? theme : undefined;
  const where = address?.length ? address.join(", ") : undefined;
  const label = spoken(
    [title, ...lines, waits, themeLine, where, excerpt].filter(Boolean).join(". "),
  );
  const language = useVoiceFor()(
    mainLanguage([
      ...[title, themeLine, excerpt].map((text) => ({ text, lang })),
      ...[...lines, waits, where].map((text) => ({ text })),
    ]),
  );
  // As the website: the description is cut to a few lines so a list stays easy to scan (the
  // whole of it is spoken, and the page shows it); with large text nothing is cut.
  const clamp = fontScale > 1.3 ? undefined : summaryLinesFor(title);
  const body = (
    <>
      <Text variant="cardTitle" lang={lang}>
        {title}
      </Text>
      {lines.map((line, i) => (
        <Text
          key={`${i}:${line}`}
          variant="meta"
          tone="faint"
          style={{ marginTop: i === 0 ? 6 : 2 }}
          numberOfLines={fontScale > 1.3 ? undefined : 2}
        >
          {line}
        </Text>
      ))}
      {waits ? <WaitsLine text={waits} /> : null}
      {themeLine ? (
        <Text
          variant="note"
          tone="soft"
          italic
          lang={lang}
          style={{
            marginTop: space.tight,
            fontSize: site.theme.size,
            lineHeight: Math.round(site.theme.size * site.theme.line),
          }}
        >
          {themeLine}
        </Text>
      ) : null}
      {address?.length ? (
        <Text
          variant="note"
          tone="soft"
          testID={testID ? `${testID}-address` : undefined}
          style={{
            marginTop: space.close,
            fontFamily: fonts.serif,
            fontSize: site.summary.size,
            lineHeight: Math.round(site.summary.size * site.summary.line),
          }}
        >
          {address.join("\n")}
        </Text>
      ) : null}
      {excerpt ? (
        <Text
          variant="note"
          tone="soft"
          lang={lang}
          numberOfLines={clamp}
          style={{
            marginTop: 10,
            fontFamily: fonts.serif,
            fontSize: site.summary.size,
            lineHeight: Math.round(site.summary.size * site.summary.line),
          }}
        >
          {excerpt}
        </Text>
      ) : null}
      {action ? (
        <Text
          variant="action"
          weight="medium"
          tone="link"
          aria-hidden
          style={{ marginTop: "auto", paddingTop: 14, fontSize: type.button.size }}
        >
          {`${action} →`}
        </Text>
      ) : null}
    </>
  );
  const frame = {
    paddingVertical: site.cardPadY,
    paddingHorizontal: site.cardPadX,
    ...frameLook,
    ...(fill ? { flexGrow: 1 } : null),
  };
  if (trailing) {
    // The words are one stop (a link when the card opens a page), each control another.
    return (
      <View style={[frame, { gap: space.close }]} testID={testID}>
        {onPress ? (
          <Focusable
            ref={ref}
            testID={testID ? `${testID}-link` : undefined}
            accessibilityRole="link"
            accessibilityLabel={label}
            accessibilityLanguage={language}
            accessibilityHint={hint}
            onPress={onPress}
            style={({ pressed }) => [pressedLook(pressed, true)]}
          >
            {body}
          </Focusable>
        ) : (
          <View accessible accessibilityLabel={label} accessibilityLanguage={language}>
            {body}
          </View>
        )}
        {trailing}
      </View>
    );
  }
  if (!onPress) {
    return (
      <View
        accessible
        accessibilityLabel={label}
        accessibilityLanguage={language}
        style={frame}
        testID={testID}
      >
        {body}
      </View>
    );
  }
  return (
    <Focusable
      ref={ref}
      testID={testID}
      accessibilityRole="link"
      accessibilityLabel={label}
      accessibilityLanguage={language}
      accessibilityHint={hint}
      onPress={onPress}
      // The website's card under the pointer: the stronger edge; a touch also dims it.
      style={({ pressed }) => [
        frame,
        pressed && { borderColor: colors.ruleControl, backgroundColor: colors.surfacePressed },
        pressedLook(pressed, true),
      ]}
    >
      {body}
    </Focusable>
  );
}
