import {
  usePathname,
  useRouter,
  DarkTheme,
  DefaultTheme,
  SplashScreen,
  Stack,
  ThemeProvider as NavigationTheme,
  type ErrorBoundaryProps,
} from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import * as Notifications from "expo-notifications";

import { bootAccount } from "@/account";
import { onAgreementPrompt, promptAgreement } from "@/account/agreementPrompt";
import { probeHours } from "@/hours/availability";
import { restoreDownloads } from "@/offline/downloads";
import { startReminders } from "@/reminders/scheduler";
import { routeForIncoming } from "@/routes/links";
import { holdVerifyToken } from "@/routes/verifyLink";
import { useReduceMotion } from "@/a11y";
import { Button, Paper, Text } from "@/components";
import { translate, useT } from "@/i18n";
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
 * accepting it resumes the writes that waited.
 */
function AccountGate() {
  const router = useRouter();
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
    const path = holdVerifyToken(routeForIncoming(url));
    const timer = setTimeout(() => {
      router.push(path);
      // Handled once: a later launch must not open it again.
      try {
        Notifications.clearLastNotificationResponse();
      } catch {
        // Older systems keep it; the id check above still stops a repeat in this run.
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [tapped, router]);
  useEffect(() => {
    if (!held || shown.current) return;
    shown.current = true;
    const id = setTimeout(() => promptAgreement("launch"), 600);
    return () => clearTimeout(id);
  }, [held]);
  return null;
}

function Navigation() {
  const theme = useTheme();
  const reduceMotion = useReduceMotion();
  const t = useT();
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
  return (
    <NavigationTheme value={navTheme}>
      <StatusBar style={theme.scheme === "dark" ? "light" : "dark"} />
      <AccountGate />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.colors.paper },
          animation: reduceMotion ? "none" : "default",
        }}
      >
        <Stack.Screen name="(tabs)" options={{ title: "Via Fidei" }} />
        <Stack.Screen name="search" options={{ title: t("site:nav.search") }} />
        <Stack.Screen name="favorites" options={{ title: t("site:profile.section.favorites") }} />
      </Stack>
    </NavigationTheme>
  );
}

export default function RootLayout() {
  const hydrated = useSettingsHydrated();
  useEffect(() => {
    if (hydrated) void SplashScreen.hideAsync().catch(() => undefined);
  }, [hydrated]);
  if (!hydrated) return null;
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <Navigation />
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
