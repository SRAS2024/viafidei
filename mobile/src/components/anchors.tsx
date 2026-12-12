import { createContext, use, useEffect, useRef, type ReactNode, type RefObject } from "react";
import { View } from "react-native";

import { useVoiceFor, type ViewRef } from "@/a11y";
import { haptics } from "@/feedback/haptics";
import { useT } from "@/i18n";
import { useTheme } from "@/theme";
import { siteRadius, space } from "@/theme/tokens";
import { Eyebrow } from "./Eyebrow";
import { Focusable } from "./Focusable";
import { Text } from "./Text";

export type Anchors = {
  register: (id: string, ref: React.RefObject<ViewRef | null>) => () => void;
  /** Scrolls to the anchor and moves the screen reader onto it. False if it isn't drawn. */
  jumpTo: (id: string) => boolean;
  /**
   * Scrolls the page as far as a field being typed in needs to stand above the keyboard, after
   * the page has grown above it: the system scrolls only when the keyboard comes or a key is
   * pressed, and then no further than the cursor.
   */
  keepAboveKeyboard: (field: RefObject<Measured | null>) => void;
};

type Measured = {
  measureInWindow: (cb: (x: number, y: number, width: number, height: number) => void) => void;
};

/** Pure and tested: how much further the page scrolls for `bottom` to clear the keyboard's top. */
export function behindKeyboard(bottom: number, keyboardTop: number | undefined): number {
  return keyboardTop === undefined ? 0 : Math.max(0, Math.ceil(bottom + space.tight - keyboardTop));
}

export const AnchorContext = createContext<Anchors>({
  register: () => () => undefined,
  jumpTo: () => false,
  keepAboveKeyboard: () => undefined,
});

export function useAnchors(): Anchors {
  return use(AnchorContext);
}

/**
 * A section heading that "On this page" links can jump to: it is a header for the screen
 * reader, and the cursor lands on it after the jump (the website's focusable h2).
 * `look="eyebrow"` draws it as a section label over a hairline (Today's Readings, Saints…),
 * centred over centred rows with `align` (Milestones).
 */
export function AnchorHeading({
  id,
  title,
  lang,
  variant = "section",
  look = "title",
  align,
  headingRef,
  children,
}: {
  id: string;
  title: string;
  lang?: string;
  variant?: "section" | "subsection";
  look?: "title" | "eyebrow";
  align?: "left" | "center";
  /** The heading itself, for a page that moves the screen reader onto it. */
  headingRef?: RefObject<ViewRef | null>;
  children?: ReactNode;
}) {
  const own = useRef<ViewRef>(null);
  const ref = headingRef ?? own;
  const anchors = useAnchors();
  const voice = useVoiceFor();
  const { colors } = useTheme();
  useEffect(() => anchors.register(id, ref), [anchors, id, ref]);
  return (
    <View
      ref={ref}
      collapsable={false}
      accessible
      accessibilityRole="header"
      accessibilityLabel={title}
      accessibilityLanguage={voice(lang)}
      testID={`anchor-${id}`}
      style={
        look === "eyebrow"
          ? {
              paddingBottom: space.tight,
              borderBottomWidth: 1,
              borderBottomColor: colors.ruleStrong,
            }
          : undefined
      }
    >
      {look === "eyebrow" ? (
        <Eyebrow hidden lang={lang} align={align}>
          {title}
        </Eyebrow>
      ) : (
        <Text
          variant={variant}
          lang={lang}
          style={align === "center" ? { textAlign: "center" } : undefined}
        >
          {title}
        </Text>
      )}
      {children}
    </View>
  );
}

/**
 * "On this page" as a row of capsule chips (DESIGN-1.1 §4.1): each moves the scroll and the
 * screen reader to its section's heading. Centred; buttons with the hint "Moves to the
 * section". Not drawn for fewer than two sections.
 */
export function JumpChips({
  links,
  testID = "jump-chips",
}: {
  links: { id: string; title: string }[];
  testID?: string;
}) {
  const t = useT();
  const anchors = useAnchors();
  const { colors, minTarget } = useTheme();
  if (links.length < 2) return null;
  return (
    <View
      testID={testID}
      accessibilityLabel={t("item.onThisPage")}
      style={{
        flexDirection: "row",
        flexWrap: "wrap",
        justifyContent: "center",
        gap: space.tight,
      }}
    >
      {links.map((l) => (
        <Focusable
          key={l.id}
          testID={`jump-${l.id}`}
          accessibilityRole="button"
          accessibilityLabel={l.title}
          accessibilityHint={t("today.jumpHint")}
          onPress={() => {
            haptics.selection();
            anchors.jumpTo(l.id);
          }}
          style={({ pressed }) => ({
            minHeight: minTarget,
            minWidth: minTarget,
            justifyContent: "center",
            alignItems: "center",
            paddingHorizontal: space.close + 4,
            // With large text a title takes two lines: it stays off the chip's edge, centred.
            paddingVertical: 6,
            borderRadius: siteRadius.control,
            borderWidth: 1,
            borderColor: colors.ruleControl,
            backgroundColor: pressed ? colors.surfacePressed : colors.surfaceCard,
          })}
        >
          <Text variant="chip" weight="medium" style={{ textAlign: "center" }}>
            {l.title}
          </Text>
        </Focusable>
      ))}
    </View>
  );
}
