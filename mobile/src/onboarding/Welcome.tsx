import { useFocusEffect } from "expo-router";
import { useCallback, useRef } from "react";
import { Animated, ScrollView, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { focusScreenReaderOn, type ViewRef } from "@/a11y";
import { Paper } from "@/components/Paper";
import { Text } from "@/components/Text";
import { haptics } from "@/feedback/haptics";
import { useT } from "@/i18n";
import { useNav } from "@/routes/nav";
import { useAccount } from "@/store/account";
import { useWindowClass } from "@/theme/layout";
import { BrandLockup } from "./BrandLockup";
import { Cathedral, CATHEDRAL_ASPECT } from "./Cathedral";
import { ONBOARDING_BUTTON, OnboardingButton } from "./OnboardingButton";
import { ONBOARDING_COLUMN } from "./PermissionStep";
import { finishOnboarding } from "./plan";
import { useReveal } from "./reveal";

/** Above this text size the welcome scrolls and the drawing steps back (DESIGN-1.1 §3.3). */
export const WELCOME_LARGE_TEXT = 1.3;

/** The cathedral's width: 340 pt at most on a phone, 420 on a tablet, 60% (min 180) with large text. */
export function cathedralWidth(windowWidth: number, wide: boolean, fontScale: number): number {
  const base = wide ? 420 : Math.min(340, windowWidth - 64);
  return fontScale > WELCOME_LARGE_TEXT ? Math.max(180, Math.round(base * 0.6)) : base;
}

/** DESIGN-1.1 §3.3: the words, then the drawing (rising 8 pt), then the buttons. */
const REVEAL = [
  { delay: 0, duration: 300 },
  { delay: 150, duration: 600 },
  { delay: 450, duration: 300 },
] as const;

/**
 * The welcome (DESIGN-1.1 §3.3; the owner's words): VIA FIDEI with the crucifix at the top,
 * centred; the Augustine Journal's cathedral in Via Fidei's colours in the middle; Create
 * account and Log in at the bottom, and, quieter under them, Continue without an account (an
 * account is never required: App Review 5.1.1(v)).
 *
 * It ends the first-open flow: Continue without an account, or coming back from the account
 * modal with an account (a sign-in or a new one): Today opens. Closing the modal without one
 * comes back here, and VoiceOver lands on the heading again.
 */
export function Welcome() {
  const t = useT();
  const router = useNav();
  const insets = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  const { windowClass } = useWindowClass();
  const wide = windowClass !== "compact";
  const drawing = cathedralWidth(width, wide, fontScale);
  const heading = useRef<ViewRef>(null);
  const [top, art, actions] = useReveal(REVEAL);

  useFocusEffect(
    useCallback(() => {
      // Back from the account modal with an account (signed in, or just made): the flow is
      // over and Today opens. Ending it while the modal is still up would close this screen
      // under the modal, leaving the modal nothing to go back to.
      if (useAccount.getState().user) {
        finishOnboarding();
        return undefined;
      }
      // VoiceOver and TalkBack land on the heading, again when the modal closes.
      return focusScreenReaderOn(heading, 450);
    }, []),
  );

  const lockup = (
    <Animated.View style={{ opacity: top, alignItems: "center", gap: 10 }}>
      <BrandLockup size="hero" headingRef={heading} testID="welcome-heading" />
      <Text variant="body" italic tone="soft" style={{ textAlign: "center" }}>
        {t("site:brand.tagline")}
      </Text>
    </Animated.View>
  );
  const cathedral = (
    <Animated.View
      style={{
        opacity: art,
        transform: [{ translateY: art!.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }],
      }}
    >
      <Cathedral width={drawing} hero />
    </Animated.View>
  );
  const buttons = (
    <Animated.View
      style={{
        opacity: actions,
        width: "100%",
        maxWidth: ONBOARDING_BUTTON.maxWidth,
        alignSelf: "center",
        gap: 12,
      }}
    >
      <OnboardingButton
        testID="welcome-create"
        label={t("site:auth.toRegister")}
        onPress={() => {
          haptics.selection();
          router.push("/account/sign-up");
        }}
      />
      <OnboardingButton
        testID="welcome-login"
        variant="secondary"
        label={t("site:auth.signIn")}
        onPress={() => router.push("/account/sign-in")}
      />
      <OnboardingButton
        testID="welcome-continue"
        variant="quiet"
        label={t("welcome.continueWithout")}
        onPress={finishOnboarding}
      />
    </Animated.View>
  );

  return (
    <View style={{ flex: 1 }} testID="welcome">
      <Paper />
      <ScrollView
        alwaysBounceVertical={false}
        contentContainerStyle={{
          flexGrow: 1,
          paddingTop: insets.top + 32,
          paddingBottom: insets.bottom + 24,
          paddingLeft: Math.max(insets.left, 16),
          paddingRight: Math.max(insets.right, 16),
          alignItems: "center",
          // On a tablet the whole welcome is one group in the middle of the screen.
          justifyContent: wide ? "center" : "flex-start",
        }}
      >
        <View
          style={{
            width: "100%",
            maxWidth: ONBOARDING_COLUMN,
            flexGrow: wide ? 0 : 1,
            gap: wide ? 40 : 0,
          }}
        >
          {lockup}
          {/* A phone keeps the drawing in the middle of the space between the words and the buttons. */}
          <View
            style={{
              flexGrow: wide ? 0 : 1,
              justifyContent: "center",
              minHeight: Math.round(drawing * CATHEDRAL_ASPECT) + 48,
            }}
          >
            {cathedral}
          </View>
          {buttons}
        </View>
      </ScrollView>
    </View>
  );
}
