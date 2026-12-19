import { Platform, type TextProps } from "react-native";

import { useLocale } from "@/i18n";
import { EYEBROW_CAPITALS_MAX, tracking, type } from "@/theme/tokens";
import { Text, type Tone } from "./Text";

/** Han and Hangul are never letter-spaced (DESIGN-1.1 §9.3): spaced, they read as separate words. */
const UNSPACED = new Set(["ko", "zh"]);

/**
 * Pure and tested: the website's eyebrow rule (eyebrow.ts). Spaced capitals suit a word or
 * two ("Rosary", "Cathedral"); at the length of a phrase ("Roman calendar for the United
 * States") they become a line nobody reads, so a label longer than 24 characters keeps its
 * own case, a little larger.
 */
export function eyebrowKind(text: string): "capitals" | "sentence" {
  return text.trim().length > EYEBROW_CAPITALS_MAX ? "sentence" : "capitals";
}

export type EyebrowKind = ReturnType<typeof eyebrowKind>;

/**
 * Pure and tested (r4 sac, Pixel F11): one kind for labels of one family, which stand in the same
 * place on pages of one kind (a sacrament's group over its page's title): spaced capitals only if
 * every one of them is short enough for it. By the length rule alone the one short label stood in
 * capitals among its kin ("SACRAMENT OF HEALING" beside "Sacrament of Christian Initiation").
 */
export function familyEyebrowKind(family: readonly string[]): EyebrowKind {
  return family.some((label) => eyebrowKind(label) === "sentence") ? "sentence" : "capitals";
}

/**
 * The small label over (or under) a title: Inter 500, faint ink. Its words are read as they
 * are written (capitals are only drawn, so the screen reader never spells them out).
 */
export function Eyebrow({
  children,
  tone = "faint",
  align,
  lang,
  testID,
  accessibilityRole,
  accessibilityLabel,
  hidden = false,
  kind,
  style,
}: {
  children: string;
  /** Its family's kind (familyEyebrowKind); else its own length decides. */
  kind?: EyebrowKind;
  /** Only drawn: something else already says it to the screen reader. */
  hidden?: boolean;
  tone?: Tone;
  align?: "left" | "center";
  lang?: string;
  testID?: string;
  accessibilityRole?: TextProps["accessibilityRole"];
  accessibilityLabel?: string;
  style?: TextProps["style"];
}) {
  const capitals = (kind ?? eyebrowKind(children)) === "capitals";
  const unspaced = UNSPACED.has(useLocale()) || (lang ? UNSPACED.has(lang.slice(0, 2)) : false);
  return (
    <Text
      variant={capitals ? "label" : "eyebrowLong"}
      weight="medium"
      tone={tone}
      lang={lang}
      testID={testID}
      accessibilityRole={accessibilityRole}
      // Capitals are only drawn: iOS would hand the screen reader the drawn capitals
      // ("READINGS"), so the words go as written.
      accessibilityLabel={accessibilityLabel ?? (capitals && !hidden ? children : undefined)}
      aria-hidden={hidden || undefined}
      style={[
        capitals
          ? {
              textTransform: "uppercase",
              letterSpacing: unspaced ? 0 : type.label.size * tracking.eyebrow,
            }
          : { letterSpacing: unspaced ? 0 : type.eyebrowLong.size * 0.01 },
        align === "center" ? { textAlign: "center" } : null,
        style,
      ]}
    >
      {children}
    </Text>
  );
}

/**
 * A field's or a fact's name, drawn above it (the website's .vf-label: Inter 500, 14,
 * sentence case). Hidden from the screen reader when the control already says it. A group of
 * choices says its name on Android only, as TalkBack goes into it; iOS knows no such group, and
 * there VoiceOver reads the drawn name, before the choices ("group").
 */
export function FieldLabel({
  children,
  hidden = true,
  tone = "soft",
  testID,
}: {
  children: string;
  /** The control it names carries the same words (the usual case), or a group does. */
  hidden?: boolean | "group";
  tone?: Tone;
  testID?: string;
}) {
  const skipped = hidden === "group" ? Platform.OS === "android" : hidden;
  return (
    <Text
      variant="fieldLabel"
      weight="medium"
      tone={tone}
      testID={testID}
      {...(skipped
        ? { importantForAccessibility: "no" as const, accessibilityElementsHidden: true }
        : null)}
    >
      {children}
    </Text>
  );
}
