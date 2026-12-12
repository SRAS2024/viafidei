import * as Location from "expo-location";
import { useEffect, useState } from "react";
import { Animated, BackHandler, StyleSheet } from "react-native";

import { useReduceMotion } from "@/a11y";
import { useT } from "@/i18n";
import { askPermission } from "@/reminders/scheduler";
import { useSettings } from "@/store/settings";
import { motion } from "@/theme/tokens";
import { deviceSources } from "./gate";
import { PermissionStep } from "./PermissionStep";
import { readPlan, useOnboarding, type OnboardingStep } from "./plan";
import { whenWelcomeHeard } from "./welcome";

/**
 * The pre-alerts wait this long after the tabs appear, so the entering is seen whole first;
 * with a screen reader, also until the welcome ("Welcome, Emma. You're logged in.") has been
 * heard, so the first pre-alert's heading never cuts it off or speaks over it.
 */
export const FIRST_ENTRY_DELAY_MS = 700;

/** Not now: the step counts as answered without the system's alert (never asked again here). */
function notNow(step: OnboardingStep): void {
  useOnboarding.getState().advance(step);
}

/**
 * The first entry (1.2; DESIGN-1.1 §3.2's two pre-alerts, same pages and words): right after
 * this device is first let in, the location page and then the notifications page are drawn
 * over the tabs, each only while the system has never asked; once per device. They are modal
 * for VoiceOver and TalkBack (the tabs behind are hidden from them); Continue opens the
 * system's alert, and the escape gesture or Android Back moves on without it.
 *
 * `ready`: the tabs have appeared, or the email's link did before them (tapped while the doors
 * opened). `active`: the tabs are there and nothing stands over them. A page over them (the code
 * page after Create account, an email's link, the Agreement) is never covered: the pre-alert is
 * there as that page closes, so the tabs behind are not named in between.
 */
export function FirstEntry({ ready, active }: { ready: boolean; active: boolean }) {
  const t = useT();
  const done = useSettings((s) => s.onboardingDone);
  const plan = useOnboarding((s) => s.plan);
  const step = useOnboarding((s) => s.step);
  const reduceMotion = useReduceMotion();
  const [shown] = useState(() => new Animated.Value(0));
  const open = active && step !== null;

  useEffect(() => {
    if (!ready || done || plan) return undefined;
    let live = true;
    const id = setTimeout(() => {
      void Promise.all([readPlan(deviceSources()), whenWelcomeHeard()]).then(([p]) => {
        if (live && !useSettings.getState().onboardingDone) useOnboarding.getState().begin(p);
      });
    }, FIRST_ENTRY_DELAY_MS);
    return () => {
      live = false;
      clearTimeout(id);
    };
  }, [ready, done, plan]);

  useEffect(() => {
    if (!open) {
      shown.setValue(0);
      return undefined;
    }
    if (reduceMotion) shown.setValue(1);
    else
      Animated.timing(shown, {
        toValue: 1,
        duration: motion.normal,
        useNativeDriver: true,
      }).start();
    return undefined;
  }, [open, reduceMotion, shown]);

  useEffect(() => {
    if (!open || !step) return undefined;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      notNow(step);
      return true;
    });
    return () => sub.remove();
  }, [open, step]);

  if (!open || !step) return null;
  return (
    <Animated.View
      testID="first-entry"
      accessibilityViewIsModal
      onAccessibilityEscape={() => notNow(step)}
      style={[StyleSheet.absoluteFill, { zIndex: 10, opacity: shown }]}
    >
      {step === "location" ? (
        <PermissionStep
          key="location"
          step="location"
          glyph="location"
          title={t("onboarding.location.title")}
          body={t("onboarding.location.body")}
          ask={() => Location.requestForegroundPermissionsAsync()}
        />
      ) : (
        <PermissionStep
          key="notifications"
          step="notifications"
          glyph="bell"
          title={t("onboarding.notifications.title")}
          body={t("onboarding.notifications.body")}
          ask={askPermission}
        />
      )}
    </Animated.View>
  );
}
