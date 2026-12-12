import { Platform, Text as RNText, type TextProps, type TextStyle } from "react-native";

import { startA11yFlags, useA11yFlags } from "@/a11y/flags";
import { fonts, type, tracking, type TypeRole } from "@/theme/tokens";
import { useTheme } from "@/theme";

const GREEK = /[Ͱ-Ͽἀ-῿]/;

/** Cormorant has no Greek glyphs: Greek text is set in EB Garamond (same weight, Garamond cut). */
export function serifFamilyFor(text: unknown, base: string = fonts.serif): string {
  return typeof text === "string" && GREEK.test(text) ? fonts.serifGreek : base;
}

export type Tone = "ink" | "soft" | "faint" | "accent" | "link" | "error" | "onAccent";

/**
 * Vietnamese letters with two marks stacked above (ấ ầ ẩ ẫ ậ, ắ … ặ, ế … ệ, ố … ộ). In capitals
 * the upper mark rises well above the usual top of the line, and Android cuts off whatever
 * rises above a set line height: the 1.3.1 store pictures showed "TIÊNG LATINH" for "TIẾNG
 * LATINH" at the largest text size. iOS draws above the line, so only Android needs the room.
 */
const STACKED_MARKS = /[\u1EA4-\u1EB7\u1EBE-\u1EC7\u1ED0-\u1ED9]/u;
/** The line height (in sizes) that holds a capital with two stacked marks whole. */
export const STACKED_CAPS_LINE = 1.6;

/** The words of a text's children, as far as they are plain strings. */
function plainText(children: unknown): string {
  if (typeof children === "string") return children;
  if (Array.isArray(children)) return children.map(plainText).join("");
  return "";
}

/** Whether Android must give this text the taller line (capitals with stacked marks). */
export function needsStackedRoom(uppercase: boolean | undefined, children: unknown): boolean {
  return Platform.OS === "android" && uppercase === true && STACKED_MARKS.test(plainText(children));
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

export function Text({
  variant = "body",
  tone = "ink",
  weight = "regular",
  italic,
  uppercase,
  lang,
  style,
  children,
  ...rest
}: AppTextProps) {
  const { colors } = useTheme();
  startA11yFlags();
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
  const base: TextStyle = {
    fontFamily: family,
    // iOS (Fabric) matches a named face within its family by style, so the italic face is
    // only used when the style says italic too; Android loads the named file itself (and would
    // slant an italic file a second time), so there the family alone is enough.
    ...(serif && italic && Platform.OS === "ios" ? { fontStyle: "italic" as const } : null),
    fontSize: spec.size,
    lineHeight: Math.round(
      spec.size *
        (needsStackedRoom(uppercase, children)
          ? Math.max(spec.line, STACKED_CAPS_LINE)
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
  return (
    <RNText
      maxFontSizeMultiplier={MAX_SCALE[variant]}
      accessibilityLanguage={lang}
      style={[base, style]}
      {...rest}
    >
      {children}
    </RNText>
  );
}
