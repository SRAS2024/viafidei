import { useEffect, useRef, useState } from "react";
import { Animated, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { focusScreenReaderOn, type ViewRef } from "@/a11y";
import { Paper } from "@/components/Paper";
import { Text } from "@/components/Text";
import { useT } from "@/i18n";
import { navColors } from "@/shell/colors";
import { useTheme } from "@/theme";
import { useWindowClass } from "@/theme/layout";
import { motion } from "@/theme/tokens";
import { StepGlyph, type GlyphName } from "./glyphs";
import { ONBOARDING_BUTTON, OnboardingButton } from "./OnboardingButton";
import { useOnboarding, type OnboardingStep } from "./plan";
import { useReveal } from "./reveal";

/** The column of the first-open screens on a tablet (DESIGN-1.1 §3.2, `layout.welcome`). */
export const ONBOARDING_COLUMN = 480;

const REVEAL = [{ delay: 0, duration: motion.normal }] as const;

/**
 * A pre-alert (DESIGN-1.1 §3.2; the HIG's privacy guidance): before the system asks, a calm
 * page says why, in the words the privacy label uses. It has exactly one button, Continue,
 * which opens the system's alert; whatever the answer, the next step follows. A refusal is
 * final and never asked again here. In 1.2 it is drawn over the tabs right after the first
 * entry (FirstEntry.tsx), once per device.
 *
 * VoiceOver and TalkBack land on the heading; then the words, the note and Continue. On a
 * phone Continue sits at the bottom, under the thumb; on a tablet it stays with the words, the
 * whole step one group in the middle of the screen.
 */
export function PermissionStep({
  step,
  glyph,
  title,
  body,
  ask,
}: {
  step: OnboardingStep;
  glyph: GlyphName;
  title: string;
  body: string;
  /** Opens the system's own alert; resolves when it closes (any answer, or none). */
  ask: () => Promise<unknown>;
}) {
  const t = useT();
  const theme = useTheme();
  const { colors } = theme;
  const insets = useSafeAreaInsets();
  const wide = useWindowClass().windowClass !== "compact";
  const heading = useRef<ViewRef>(null);
  const [asking, setAsking] = useState(false);
  const [shown] = useReveal(REVEAL);

  // Each step is drawn fresh (keyed by step): the screen reader lands on its heading.
  useEffect(() => focusScreenReaderOn(heading, 450), []);

  const onContinue = async () => {
    if (asking) return;
    setAsking(true);
    try {
      await ask();
    } catch {
      // The system could not ask (or the answer could not be read): the flow goes on.
    } finally {
      useOnboarding.getState().advance(step);
    }
  };

  return (
    <View style={{ flex: 1 }} testID={`onboarding-${step}`}>
      <Paper />
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          paddingTop: insets.top + 24,
          paddingBottom: insets.bottom + 24,
          paddingLeft: Math.max(insets.left, 24),
          paddingRight: Math.max(insets.right, 24),
          alignItems: "center",
        }}
      >
        <Animated.View
          style={{
            flex: 1,
            width: "100%",
            maxWidth: ONBOARDING_COLUMN,
            justifyContent: "center",
            gap: wide ? 16 : 0,
            opacity: shown,
          }}
        >
          <View
            style={{ flex: wide ? 0 : 1, justifyContent: "center", gap: 20, paddingVertical: 24 }}
          >
            <StepGlyph
              name={glyph}
              color={colors.accentEdge ?? colors.accent}
              background={navColors(theme).indicator}
            />
            <View ref={heading} accessible accessibilityRole="header" accessibilityLabel={title}>
              <Text
                variant="section"
                weight="strong"
                style={{ textAlign: "center" }}
                textBreakStrategy="balanced"
                lineBreakStrategyIOS="push-out"
              >
                {title}
              </Text>
            </View>
            <Text variant="body" tone="soft" style={{ textAlign: "center" }}>
              {body}
            </Text>
            <Text variant="meta" tone="faint" style={{ textAlign: "center" }}>
              {t("onboarding.changeLater")}
            </Text>
          </View>
          <View
            style={{ width: "100%", maxWidth: ONBOARDING_BUTTON.maxWidth, alignSelf: "center" }}
          >
            <OnboardingButton
              testID="onboarding-continue"
              label={t("onboarding.continue")}
              onPress={() => void onContinue()}
              busy={asking}
            />
          </View>
        </Animated.View>
      </ScrollView>
    </View>
  );
}
