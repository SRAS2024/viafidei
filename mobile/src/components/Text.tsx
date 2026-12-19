import {
  createContext,
  createElement,
  use,
  useState,
  type ComponentRef,
  type ReactNode,
  type Ref,
} from "react";
import {
  Platform,
  StyleSheet,
  Text as RNText,
  type TextLayoutEvent,
  type TextProps,
  type TextStyle,
} from "react-native";

import { startA11yFlags, useA11yFlags } from "@/a11y/flags";
import { voiceFor } from "@/a11y/language";
import { matchLocale, useLocale } from "@/i18n";
import { fonts, type, tracking, type TypeRole } from "@/theme/tokens";
import { useTheme } from "@/theme";
import { startTextRoom, useTextRoom } from "@/theme/textRoom";
import { factorToFit, holdWords, laidOutBroken, widestWord } from "./holds";

const GREEK = /[Ͱ-Ͽἀ-῿]/;

/** Cormorant has no Greek glyphs: Greek text is set in EB Garamond (same weight, Garamond cut). */
export function serifFamilyFor(text: unknown, base: string = fonts.serif): string {
  return typeof text === "string" && GREEK.test(text) ? fonts.serifGreek : base;
}

export type Tone = "ink" | "soft" | "faint" | "accent" | "link" | "error" | "onAccent";

/**
 * Vietnamese letters with two marks stacked above (ấ ầ ẩ ẫ ậ, ắ … ặ, ế … ệ, ố … ộ). In capitals
 * the upper mark stands 1.105 sizes above the line's foot (Inter), and both systems cut off
 * whatever rises above a set line height: the 1.3.1 store pictures showed "TIÊNG LATINH" for
 * "TIẾNG LATINH" on Android, the 1.4 ones the same mark cut flat on the iPhone.
 */
const STACKED_MARKS = /[\u1EA4-\u1EB7\u1EBE-\u1EC7\u1ED0-\u1ED9]/u;
/** The line height (in sizes) that holds a capital with two stacked marks whole. */
export const STACKED_CAPS_LINE = 1.6;

/**
 * Pure and tested: the line height (in sizes) that keeps about STACKED_CAPS_LINE as the reader
 * sees it. From Android 14 on a larger text size grows small type more than large, and a line
 * height is grown as type of its own size would be: at twice the size 14 becomes 26 and a line
 * of 22 only 35, too low for the upper mark. So there the line is asked for taller.
 */
export function stackedLine(scale: number): number {
  const uneven = Platform.OS === "android" && Number(Platform.Version) >= 34;
  if (!uneven || scale <= 1) return STACKED_CAPS_LINE;
  return Math.min(2.4, STACKED_CAPS_LINE * scale);
}

/** The words of a text's children, as far as they are plain strings. */
function plainText(children: unknown): string {
  if (typeof children === "string") return children;
  if (Array.isArray(children)) return children.map(plainText).join("");
  return "";
}

/** Whether this text must have the taller line (capitals with stacked marks). */
export function needsStackedRoom(uppercase: boolean | undefined, children: unknown): boolean {
  return uppercase === true && STACKED_MARKS.test(plainText(children));
}

/** Headings and reading text are serif; controls, labels and metadata are sans (the website's rule). */
const SERIF_ROLES: ReadonlySet<TypeRole> = new Set([
  "display",
  "largeTitle",
  "wordmarkBar",
  "wordmarkHero",
  "pageTitle",
  "section",
  "subsection",
  "cardTitle",
  "rowTitle",
  "lede",
  "body",
  "prayer",
  "factValue",
  "note",
]);

/**
 * Titles may grow to about twice their size with the largest text settings; reading text
 * grows fully. Secondary text above the content is capped too, so at every size the page
 * title stays the largest text and each heading level stays above the next:
 * pageTitle 72 > section 66 > subsection 60 > cardTitle 57.5 > rowTitle 50; lede 40,
 * meta 39, the field and fact names 36 and the uppercase label 30 (in capitals these read
 * larger than their size).
 */
export const MAX_SCALE: Partial<Record<TypeRole, number>> = {
  display: 2,
  largeTitle: 2,
  // Chrome (the app bar's title and wordmark) grows to 1.5x at most, as the bar itself.
  compactTitle: 1.5,
  wordmarkBar: 1.5,
  wordmarkHero: 2,
  pageTitle: 2,
  section: 2.2,
  subsection: 2.5,
  cardTitle: 2.5,
  rowTitle: 2.5,
  lede: 2,
  meta: 2.6,
  fieldLabel: 2.6,
  eyebrowLong: 2.6,
  label: 2.5,
  tab: 1.3,
};

/**
 * Reading text grows with the reader's text size without a limit, whatever its words. Every
 * other role names something (a title, a fact, a control, a chosen value, a line of details),
 * and a word of it is never broken: at the largest text sizes a word wider than its line
 * ("Benachrichtigungen") would be cut in two, so the text is drawn just small enough for that
 * word. A longer text is reading text whatever its role.
 */
const READING: ReadonlySet<TypeRole> = new Set(["body", "prayer", "note"]);
const LONGEST_NAME = 100;
/** A text is never drawn under this much of its usual size to keep a word whole. */
export const SMALLEST = 0.8;
/** A phone's width: in a wider window the columns text stands in are about as wide. */
const PHONE = 400;
/** A group of words is held together up to this share of the width (holds.ts). */
const HELD_SHARE = 0.6;
/**
 * Narrower than this, in points, a word or a held group fits every box the app draws, so its
 * lines are not read: at the usual text size (and smaller), and at a larger one.
 */
const SURELY_FITS = { usual: 120, larger: 80 } as const;

/** Set inside a Text that holds other Texts: they are parts of its lines. */
const InsideText = createContext(false);

/** A text's words when its children are words alone (no Text inside it), else null. */
function wordsAlone(children: ReactNode): string | null {
  if (typeof children === "string") return children;
  if (typeof children === "number") return String(children);
  if (children === null || children === undefined || typeof children === "boolean") return "";
  if (!Array.isArray(children)) return null;
  const parts = (children as ReactNode[]).map(wordsAlone);
  return parts.includes(null) ? null : parts.join("");
}

/** A style drawn smaller by `factor`, its line and its tracking with it. */
function drawnAt(style: TextStyle, factor: number): TextStyle {
  const by = (n: unknown) => (typeof n === "number" ? n * factor : undefined);
  return {
    ...style,
    fontSize: by(style.fontSize),
    lineHeight: by(style.lineHeight),
    letterSpacing: by(style.letterSpacing),
  };
}

export type AppTextProps = TextProps & {
  /** The type role (size, line height, family). */
  variant?: TypeRole;
  tone?: Tone;
  /** Sans weight for controls/labels (serif is always 500). */
  weight?: "regular" | "medium" | "strong";
  italic?: boolean;
  uppercase?: boolean;
  /** BCP 47 language of this text when it differs from the interface (prayer in Latin, …). */
  lang?: string;
  /** The text as drawn (React passes it on with the rest): a heading the cursor is put on. */
  ref?: Ref<ComponentRef<typeof RNText>>;
};

/** The roles drawn in Cormorant SemiBold whatever the weight asked (the large titles). */
const STRONG_SERIF: ReadonlySet<TypeRole> = new Set(["largeTitle"]);
/** The roles drawn in Inter SemiBold (the app bar's compact title). */
const STRONG_SANS: ReadonlySet<TypeRole> = new Set(["compactTitle"]);

/**
 * Pure and tested: the face for a role, a weight and the reader's Bold Text setting (iOS;
 * DESIGN-1.1 §9.1-11): Inter Regular becomes Medium, Cormorant Medium becomes SemiBold.
 */
export function familyFor(
  variant: TypeRole,
  weight: "regular" | "medium" | "strong",
  italic: boolean | undefined,
  bold: boolean,
  text?: unknown,
): string {
  if (SERIF_ROLES.has(variant)) {
    if (italic) return fonts.serifItalic;
    const strong = weight === "strong" || STRONG_SERIF.has(variant) || bold;
    return serifFamilyFor(text, strong ? fonts.serifStrong : fonts.serif);
  }
  const w = STRONG_SANS.has(variant) ? "strong" : weight;
  if (w === "strong") return fonts.sansStrong;
  if (w === "medium" || bold) return fonts.sansMedium;
  return fonts.sans;
}

/** What a text's own lines asked for, at one text size and width (see Text). */
type Fitted = {
  written: string;
  scale: number;
  width: number;
  /** Its held groups were let go: one was wider than its box. */
  loose: boolean;
  /** How much smaller it is drawn, for its widest word to stand whole. */
  factor: number;
};

/**
 * Every word the app draws. Its lines end only where the reader's language lets them
 * (holds.ts), and a word is broken only in reading text, where it is wider than the whole
 * line. Both are done by the engine's own lines (onTextLayout), read only where a word or a
 * held group could be too wide: at the usual text size the app is drawn as it always was. A
 * caller that reads the lines itself (wholeWords.tsx) settles its broken words itself.
 */
export function Text({
  variant = "body",
  tone = "ink",
  weight = "regular",
  italic,
  uppercase,
  lang,
  style,
  children,
  onTextLayout,
  maxFontSizeMultiplier = MAX_SCALE[variant],
  lineBreakStrategyIOS,
  accessibilityLabel,
  ...rest
}: AppTextProps) {
  const { colors } = useTheme();
  startA11yFlags();
  startTextRoom();
  // One number for both settings, so a Text redraws only when one of them changes.
  const flags = useA11yFlags((s) => (s.boldText ? 1 : 0) | (s.highContrast ? 2 : 0));
  const bold = (flags & 1) === 1;
  const highContrast = (flags & 2) === 2;
  const spec = type[variant];
  const serif = SERIF_ROLES.has(variant);
  const color = {
    ink: colors.ink,
    soft: colors.inkSoft,
    // Increase Contrast / High contrast text: faint words take the soft ink.
    faint: highContrast ? colors.inkSoft : colors.inkFaint,
    // As text, the action colour is the link colour (dark mode's blue fill is too dim for words).
    accent: colors.link,
    link: colors.link,
    error: colors.errorText,
    onAccent: colors.onAccent,
  }[tone];
  const family = familyFor(variant, weight, italic, bold, children);
  const { scale, width } = useTextRoom();
  const capitals = uppercase || StyleSheet.flatten(style)?.textTransform === "uppercase";
  const base: TextStyle = {
    fontFamily: family,
    // iOS (Fabric) matches a named face within its family by style, so the italic face is
    // only used when the style says italic too; Android loads the named file itself (and would
    // slant an italic file a second time), so there the family alone is enough.
    ...(serif && italic && Platform.OS === "ios" ? { fontStyle: "italic" as const } : null),
    fontSize: spec.size,
    lineHeight: Math.round(
      spec.size *
        (needsStackedRoom(capitals, children)
          ? Math.max(spec.line, stackedLine(scale))
          : spec.line),
    ),
    color,
    // Lining figures everywhere (Cormorant's old-style "1" reads as "I").
    fontVariant: ["lining-nums"],
    letterSpacing: serif && spec.size >= 24 ? spec.size * tracking.heading : undefined,
    ...(uppercase
      ? { textTransform: "uppercase", letterSpacing: spec.size * tracking.button }
      : null),
  };

  const locale = useLocale();
  const language = lang ? matchLocale(lang) : locale;
  const nested = use(InsideText);
  const [fitted, setFitted] = useState<Fitted | null>(null);
  const written = wordsAlone(children);
  const fit =
    fitted?.written === written && fitted.scale === scale && fitted.width === width ? fitted : null;
  // A size of type in points, as the reader sees it.
  const grown =
    rest.allowFontScaling === false ? 1 : Math.min(scale, maxFontSizeMultiplier || scale);
  const point = (StyleSheet.flatten(style)?.fontSize ?? spec.size) * grown;
  const room = fit?.loose ? 0 : (HELD_SHARE * Math.min(width, PHONE)) / point;
  // A prayer's words are drawn exactly as they are written.
  const hold = (text: string) =>
    variant === "prayer"
      ? { drawn: text, marked: false, widest: 0 }
      : holdWords(language, text, {
          room,
          os: Platform.OS,
          nested: nested || written === null,
          uppercase,
        });
  const held = written === null ? null : hold(written);

  const named = !READING.has(variant) && written !== null && written.length <= LONGEST_NAME;
  const widest = Math.max(held?.widest ?? 0, named ? widestWord(written, uppercase) : 0);
  const watched =
    !nested &&
    !onTextLayout &&
    rest.numberOfLines !== 1 &&
    widest * point > (grown > 1 ? SURELY_FITS.larger : SURELY_FITS.usual);
  const readLines = (e: TextLayoutEvent) => {
    const { lines } = e.nativeEvent;
    if (written === null || !laidOutBroken(written, lines)) return;
    if (held !== null && held.widest > 0) {
      setFitted({ written, scale, width, loose: true, factor: fit?.factor ?? 1 });
    } else if (named) {
      const factor = (fit?.factor ?? 1) * factorToFit(lines);
      if (factor * Math.max(grown, 1) >= SMALLEST) {
        setFitted({ written, scale, width, loose: true, factor });
      }
    }
  };

  const factor = fit?.factor ?? 1;
  const props: TextProps = {
    maxFontSizeMultiplier,
    accessibilityLanguage: voiceFor(lang, locale),
    // What is drawn may hold marks no speech engine should meet: the words as written.
    accessibilityLabel: accessibilityLabel ?? (held?.marked ? (written ?? undefined) : undefined),
    // Korean on iOS: no line ends inside a word. (Android: the joiners of holds.ts.)
    lineBreakStrategyIOS:
      Platform.OS === "ios" && language === "ko"
        ? lineBreakStrategyIOS === "push-out"
          ? "standard"
          : "hangul-word"
        : lineBreakStrategyIOS,
    onTextLayout: watched ? readLines : onTextLayout,
    style: factor < 1 ? drawnAt({ ...base, ...StyleSheet.flatten(style) }, factor) : [base, style],
    ...rest,
  };
  if (held !== null) {
    return <RNText {...props}>{held.drawn === written ? children : held.drawn}</RNText>;
  }
  // Words and other Texts together: each is drawn as a part of the same lines.
  const parts = (Array.isArray(children) ? children : [children]) as ReactNode[];
  return (
    <RNText {...props}>
      {createElement(
        InsideText,
        { value: true },
        ...parts.map((part) => (typeof part === "string" ? hold(part).drawn : part)),
      )}
    </RNText>
  );
}
