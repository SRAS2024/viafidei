import {
  usePathname,
  DarkTheme,
  DefaultTheme,
  SplashScreen,
  Stack,
  ThemeProvider as NavigationTheme,
  type ErrorBoundaryProps,
} from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, Platform, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import * as Notifications from "expo-notifications";

import { bootAccount } from "@/account";
import { onAgreementPrompt, promptAgreement } from "@/account/agreementPrompt";
import { useReduceMotion } from "@/a11y";
import { useMagicTapPrayAlong } from "@/audio/magicTap";
import { probeHours } from "@/hours/availability";
import { restoreDownloads } from "@/offline/downloads";
import { holdLink } from "@/onboarding/heldLink";
import { useOnboardingGate, type Gate } from "@/onboarding/gate";
import { startReminders } from "@/reminders/scheduler";
import { routeForIncoming } from "@/routes/links";
import { inOwningTab, useNav } from "@/routes/nav";
import { holdVerifyToken } from "@/routes/verifyLink";
import { useStackOptions } from "@/shell/stack";
import { Button, Paper, Text } from "@/components";
import { translate } from "@/i18n";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { useAccount } from "@/store/account";
import { useSettings } from "@/store/settings";
import { ThemeProvider, useTheme } from "@/theme";
import { light, space } from "@/theme/tokens";

void SplashScreen.preventAutoHideAsync().catch(() => undefined);
const SPLASH_HOLD_MAX_MS = 4000;

/** The splash stays until saved settings are read, so the first frame is already in the right look. */
function useSettingsHydrated(): boolean {
  const [ready, setReady] = useState(() => useSettings.persist.hasHydrated());
  useEffect(() => {
    const unsub = useSettings.persist.onFinishHydration(() => setReady(true));
    const cap = setTimeout(() => setReady(true), SPLASH_HOLD_MAX_MS);
    return () => {
      unsub();
      clearTimeout(cap);
    };
  }, []);
  return ready;
}

const AGREEMENT_ROUTE = "/account/agreement";

/**
 * Signed in, but the current Agreement is not yet accepted in this app: the Agreement
 * screen opens once per launch, and again whenever the server holds an account write
 * (403 agreement_required) or a favorite is saved while held. Reading never waits for it;
 * accepting it resumes the writes that waited. Nothing opens over the first-open screens: a
 * reminder's link waits for the tabs, and the Agreement asks once the flow is over.
 */
function AccountGate({ done }: { done: boolean }) {
  const router = useNav();
  const pathname = usePathname();
  const where = useRef(pathname);
  useEffect(() => {
    where.current = pathname;
  }, [pathname]);
  const held = useAccount((a) => Boolean(a.user) && a.agreementRequired);
  const shown = useRef(false);
  useEffect(() => {
    onAgreementPrompt(() => {
      if (where.current === AGREEMENT_ROUTE) return;
      if (!useAccount.getState().user) return;
      router.push(AGREEMENT_ROUTE);
    });
    return () => onAgreementPrompt(null);
  }, [router]);
  useEffect(() => {
    void bootAccount();
    startReminders();
    void restoreDownloads();
    void probeHours();
  }, []);
  // A reminder's tap opens its screen, from a cold start or from the background.
  const tapped = Notifications.useLastNotificationResponse();
  const handled = useRef<string | null>(null);
  useEffect(() => {
    if (!tapped) return;
    const id = `${tapped.notification.request.identifier}|${tapped.notification.date}`;
    if (handled.current === id) return;
    handled.current = id;
    const url = tapped.notification.request.content.data?.url;
    if (typeof url !== "string") return;
    // It opens in the tab that owns its content (a prayer in Prayers, an Hour in Today).
    const path = inOwningTab(holdVerifyToken(routeForIncoming(url)));
    const forget = () => {
      // Handled once: a later launch must not open it again.
      try {
        Notifications.clearLastNotificationResponse();
      } catch {
        // Older systems keep it; the id check above still stops a repeat in this run.
      }
    };
    if (!useSettings.getState().onboardingDone) {
      holdLink(path);
      forget();
      return;
    }
    const timer = setTimeout(() => {
      router.push(path);
      forget();
    }, 400);
    return () => clearTimeout(timer);
  }, [tapped, router]);
  useEffect(() => {
    if (!done || !held || shown.current) return;
    shown.current = true;
    const id = setTimeout(() => promptAgreement("launch"), 600);
    return () => clearTimeout(id);
  }, [held, done]);
  return null;
}

/** The account screens are one modal stack (DESIGN-1.1 §2.6): a sheet on iOS, a slide-up on Android. */
function isAccountRoute(name: string): boolean {
  return name === "account" || name.startsWith("account/");
}

function Navigation({ gate }: { gate: Gate }) {
  const theme = useTheme();
  const stackOptions = useStackOptions();
  const reduceMotion = useReduceMotion();
  const magicTap = useMagicTapPrayAlong();
  // The navigator's own colours come from the palette (no grey card flash on a push).
  const navTheme = useMemo(() => {
    const base = theme.scheme === "dark" ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: theme.colors.accent,
        background: theme.colors.paper,
        card: theme.colors.paper,
        text: theme.colors.ink,
        border: theme.colors.rule,
        notification: theme.colors.destructive,
      },
    };
  }, [theme]);
  const screenOptions = useCallback(
    ({ route }: { route: { name: string } }) =>
      isAccountRoute(route.name)
        ? {
            ...stackOptions,
            presentation: "modal" as const,
            ...(Platform.OS === "android"
              ? { animation: reduceMotion ? ("none" as const) : ("slide_from_bottom" as const) }
              : null),
          }
        : stackOptions,
    [stackOptions, reduceMotion],
  );
  // The first-open screens replace one another with a cross-fade (nothing slides; with
  // Reduce Motion nothing moves), and none can be swiped away.
  const firstOpen = useMemo(
    () => ({
      gestureEnabled: false,
      animation: reduceMotion ? ("none" as const) : ("fade" as const),
    }),
    [reduceMotion],
  );
  const { done, step, entry } = gate;
  return (
    <NavigationTheme value={navTheme}>
      <StatusBar style={theme.scheme === "dark" ? "light" : "dark"} />
      {/* Magic Tap (the two-finger double tap) pauses and resumes Pray along anywhere. */}
      <View style={{ flex: 1 }} {...magicTap}>
        <AccountGate done={done} />
        <Stack screenOptions={screenOptions}>
          {/* First open (DESIGN-1.1 §3.1): only the current step's screen is open; the tabs
              are not mounted until the flow is over. Outside the guards: the account modal,
              verify-email and the not-found page. */}
          <Stack.Protected guard={!done && step === "location"} redirectTo={entry}>
            <Stack.Screen name="onboarding/location" options={firstOpen} />
          </Stack.Protected>
          <Stack.Protected guard={!done && step === "notifications"} redirectTo={entry}>
            <Stack.Screen name="onboarding/notifications" options={firstOpen} />
          </Stack.Protected>
          <Stack.Protected guard={!done && step === "welcome"} redirectTo={entry}>
            <Stack.Screen name="welcome" options={firstOpen} />
          </Stack.Protected>
          <Stack.Protected guard={done} redirectTo={entry}>
            <Stack.Screen name="(tabs)" options={{ title: "Via Fidei" }} />
          </Stack.Protected>
        </Stack>
      </View>
    </NavigationTheme>
  );
}

export default function RootLayout() {
  const hydrated = useSettingsHydrated();
  // Under the splash: the saved settings, then (first open only) which steps this device needs.
  const gate = useOnboardingGate(hydrated);
  useEffect(() => {
    if (gate.ready) void SplashScreen.hideAsync().catch(() => undefined);
  }, [gate.ready]);
  if (!gate.ready) return null;
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <Navigation gate={gate} />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

/**
 * Anything that throws while drawing lands here: said aloud, in the brand look, with Retry.
 * Uses no providers (they may be what failed).
 */
export function ErrorBoundary({ retry }: ErrorBoundaryProps) {
  const locale = useSettings.getState().locale ?? DEFAULT_LOCALE;
  const message = translate(locale, "error.generic");
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(message);
  }, [message]);
  return (
    <SafeAreaProvider>
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          padding: space.wide,
          gap: space.wide,
          backgroundColor: light.paper,
        }}
      >
        <Paper />
        <Text variant="section" accessibilityRole="header">
          {message}
        </Text>
        <Button label={translate(locale, "error.retry")} onPress={() => void retry()} />
      </View>
    </SafeAreaProvider>
  );
}
