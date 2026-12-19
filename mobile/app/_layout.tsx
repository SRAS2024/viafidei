import {
  DarkTheme,
  DefaultTheme,
  Stack,
  ThemeProvider as NavigationTheme,
  type ErrorBoundaryProps,
} from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Platform, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { bootAccount } from "@/account";
import { onAgreementPrompt, promptAgreement } from "@/account/agreementPrompt";
import { TermsNotice } from "@/account/TermsNotice";
import { CALM_FOR_MS, useCalmMoment, whenAllIsHeard } from "@/account/useCalmMoment";
import {
  focusScreenReaderOn,
  HEADING_FOCUS_MS,
  useReduceMotion,
  useSpokenLanguage,
  type ViewRef,
} from "@/a11y";
import { FocusRest } from "@/a11y/FocusRest";
import { useHushed } from "@/a11y/hush";
import { useMagicTapPrayAlong } from "@/audio/magicTap";
import { PrayAlongVoice } from "@/audio/PrayAlongVoice";
import { probeHours } from "@/hours/availability";
import { startSavedDays } from "@/mycontent/savedDays";
import { restoreDownloads } from "@/offline/downloads";
import { startKeeping } from "@/offline/keep";
import { startFollowingMoves } from "@/offline/moves";
import { watchConnection } from "@/offline/network";
import { OfflineVoice } from "@/offline/OfflineLine";
import { FirstEntry } from "@/onboarding/FirstEntry";
import {
  accountPresentation,
  keptPresentation,
  useRootGate,
  useSignOutExit,
  type AccountPresentation,
  type Gate,
} from "@/onboarding/gate";
import { useEmailLinkOpen, useNothingOverTabs } from "@/onboarding/heldLink";
import {
  holdSplash,
  releaseSplash,
  SPLASH_HAND_OFF_MAX_MS,
  splashUp,
  whenSplashGone,
} from "@/onboarding/splash";
import { startReminders } from "@/reminders/scheduler";
import { useNav } from "@/routes/nav";
import { useStackOptions } from "@/shell/stack";
import { AppStatusBar } from "@/shell/statusBar";
import { Button, Paper, Text } from "@/components";
import { useT } from "@/i18n";
import { useNotificationTaps } from "@/inbox/useNotificationTaps";
import { useOnboarding } from "@/onboarding/plan";
import { useAccount } from "@/store/account";
import { storesRead, whenStoresRead } from "@/store/phone";
import { useSettings } from "@/store/settings";
import { useTerms } from "@/store/terms";
import { ThemeProvider, useTheme } from "@/theme";
import { light, space } from "@/theme/tokens";

holdSplash();
const SPLASH_HOLD_MAX_MS = 4000;

/**
 * The splash stays until everything kept on this phone has been read: the first frame is already
 * in the right look, and no page opens on an empty store that is about to be filled (a form
 * would not find the words left in it). A phone that does not answer holds nobody up.
 */
function useStoresRead(): boolean {
  const [ready, setReady] = useState(storesRead);
  useEffect(() => {
    if (ready) return undefined;
    const forget = whenStoresRead(() => setReady(true));
    const cap = setTimeout(() => setReady(true), SPLASH_HOLD_MAX_MS);
    return () => {
      forget();
      clearTimeout(cap);
    };
  }, [ready]);
  return ready;
}

/**
 * Signed in, but the current Agreement is not yet accepted in this app: the Agreement screen
 * opens by itself, once for each version in each login. The server may say so at launch, at a
 * sign-in, or any time while the app is open (an account write it holds, or /me), and the page
 * comes at a calm moment after that (useCalmMoment), never over a prayer. It opens at once when
 * the member presses what the hold stops, or saves a favorite meanwhile. Reading never waits for
 * it; accepting it resumes the writes that waited. Nothing opens over the landing or the first
 * entry's pre-alerts: a reminder's link waits for the tabs, and the Agreement asks once the tabs
 * are showing and the first entry is over (`done`).
 */
function AccountGate({ done }: { done: boolean }) {
  const router = useNav();
  const held = useAccount((a) => Boolean(a.user) && a.agreementRequired);
  const version = useTerms((s) => (s.standing?.required ? s.standing.version : null));
  // What the page was last opened for over the tabs in this login: a version, or "" while none was
  // named. (The one on the way in is the sign-in's: whoever leaves it there is asked here once.)
  const asked = useRef<string | null>(null);
  const calm = useCalmMoment(done);
  useEffect(() => {
    onAgreementPrompt(() => {
      if (!useAccount.getState().user) return;
      const { standing } = useTerms.getState();
      asked.current = standing?.required ? standing.version : "";
      router.push("/account/agreement");
    });
    return () => onAgreementPrompt(null);
  }, [router]);
  useEffect(() => {
    void bootAccount();
    startReminders();
    startSavedDays();
    void restoreDownloads();
    void probeHours();
    // 1.5 offline: the app follows the network, moved items, and keeps what opens offline.
    watchConnection();
    startFollowingMoves();
    startKeeping();
  }, []);
  // A reminder's tap opens its screen (src/inbox/useNotificationTaps, stream D in 1.2).
  useNotificationTaps(router);
  useEffect(() => {
    if (!held) asked.current = null;
    // The server has named the version since the page was opened for it.
    else if (asked.current === "" && version) asked.current = version;
    if (!held || !calm || asked.current === (version ?? "")) return undefined;
    let still = true;
    const id = setTimeout(() => {
      void whenAllIsHeard().then(() => still && promptAgreement("launch"));
    }, CALM_FOR_MS);
    return () => {
      still = false;
      clearTimeout(id);
    };
  }, [held, version, calm]);
  return null;
}

/**
 * The account screens' group (DESIGN-1.1 §2.6). Signed out they are pages of the landing: Log
 * in and Create account slide in from the right, with Back (and the iOS edge swipe); over the
 * tabs (the Agreement, and what it opens) they stay one modal stack: a sheet on iOS, a
 * slide-up on Android.
 */
function isAccountRoute(name: string): boolean {
  return name === "account" || name.startsWith("account/");
}

function Navigation({ gate }: { gate: Gate }) {
  const theme = useTheme();
  const stackOptions = useStackOptions();
  const reduceMotion = useReduceMotion();
  const magicTap = useMagicTapPrayAlong();
  const onboardingDone = useSettings((s) => s.onboardingDone);
  const step = useOnboarding((s) => s.step);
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
  const inside = gate.phase === "in";
  // Signed out from inside: the landing alone, nothing left over it.
  useSignOutExit(inside);
  // Each account page keeps the presentation it was opened with (a sheet that signs the member
  // out stays a sheet until the exit dismisses it).
  const [presented] = useState(() => new Map<string, AccountPresentation>());
  const screenOptions = useCallback(
    ({ route }: { route: { name: string; key?: string } }) => {
      if (!isAccountRoute(route.name)) return stackOptions;
      const now = accountPresentation(inside, reduceMotion, Platform.OS);
      return {
        ...stackOptions,
        ...(route.key ? keptPresentation(presented, route.key, now) : now),
      };
    },
    [stackOptions, reduceMotion, inside, presented],
  );
  // At launch the landing opens under the splash, already drawn as the splash ends (Landing.tsx),
  // so it comes with no transition: the stack's cross-fade would make the crucifix the splash
  // hands over blink out and back in. Once the splash is gone the cross-fade is back.
  const [launching, setLaunching] = useState(splashUp);
  useEffect(() => {
    if (!launching) return undefined;
    let on = true;
    void whenSplashGone().then(() => {
      if (on) setLaunching(false);
    });
    return () => {
      on = false;
    };
  }, [launching]);
  // The landing and the tabs replace one another with a cross-fade (a cross-fade is kept with
  // Reduce Motion: it does not move), and neither can be swiped away.
  const swap = useMemo(
    () => ({ gestureEnabled: false, animation: launching ? ("none" as const) : ("fade" as const) }),
    [launching],
  );
  const tabs = useMemo(() => ({ ...swap, title: "Via Fidei" }), [swap]);
  // The first entry's pre-alerts are drawn over the tabs, never over a page that stands over
  // them (the code page after Create account comes first): modal for the screen reader.
  const tabsAlone = useNothingOverTabs();
  const linkOpen = useEmailLinkOpen();
  const entered = inside && gate.tabsMounted;
  const firstEntry = entered && tabsAlone && step !== null;
  // A page that waits for its heading after Set as my parish (src/a11y/hush.ts): nothing of the
  // app is in TalkBack's reach meanwhile (Android).
  const hushed = useHushed();
  return (
    <NavigationTheme value={navTheme}>
      <AppStatusBar />
      {/* Magic Tap (the two-finger double tap) pauses and resumes Pray along anywhere. */}
      <View style={{ flex: 1 }} {...magicTap}>
        {/* First of the app's views: where Android's input focus rests while TalkBack is on. */}
        <FocusRest />
        <AccountGate done={entered && onboardingDone} />
        <TermsNotice ready={entered && onboardingDone} />
        <PrayAlongVoice />
        <OfflineVoice />
        <View
          style={{ flex: 1 }}
          accessibilityElementsHidden={firstEntry}
          importantForAccessibility={firstEntry || hushed ? "no-hide-descendants" : "auto"}
          testID="app-in-reach"
        >
          <Stack screenOptions={screenOptions}>
            {/* The sign-in wall (1.2): signed out, only the landing (and the account pages it
                opens) is in the root stack; signed in and through the doors, the tabs. Outside
                the guards: the account group, verify-email and the not-found page. */}
            <Stack.Protected guard={gate.landing} redirectTo="/">
              <Stack.Screen name="landing" options={swap} />
            </Stack.Protected>
            <Stack.Protected guard={inside} redirectTo="/landing">
              <Stack.Screen name="(tabs)" options={tabs} />
            </Stack.Protected>
          </Stack>
        </View>
        <FirstEntry ready={entered || (inside && linkOpen)} active={entered && tabsAlone} />
      </View>
    </NavigationTheme>
  );
}

export default function RootLayout() {
  useSpokenLanguage();
  const read = useStoresRead();
  // Under the splash: what is kept on this phone, then who is signed in (the Keychain).
  const gate = useRootGate(read);
  useEffect(() => {
    if (!gate.ready) return undefined;
    // Signed in, the tabs come at once: the splash goes now. Signed out, the landing lets it go
    // once its first frame draws the crucifix where the splash does; never later than this.
    if (gate.phase === "in") {
      releaseSplash();
      return undefined;
    }
    const cap = setTimeout(releaseSplash, SPLASH_HAND_OFF_MAX_MS);
    return () => clearTimeout(cap);
  }, [gate.ready, gate.phase]);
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
 * Anything that throws while drawing lands here, in the brand look, with Retry; as on every page
 * the screen reader is put on the heading, which says what happened. Uses no providers, and tells
 * the phone the app's language itself: whatever does so otherwise may be what failed.
 */
export function ErrorBoundary({ retry }: ErrorBoundaryProps) {
  useSpokenLanguage();
  const t = useT();
  const message = t("error.generic");
  const heading = useRef<ViewRef>(null);
  useEffect(() => {
    // Whatever failed, the splash never stays over this page.
    releaseSplash();
    return focusScreenReaderOn(heading, HEADING_FOCUS_MS);
  }, []);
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
        <View
          ref={heading}
          accessible
          accessibilityRole="header"
          accessibilityLabel={message}
          testID="error-title"
        >
          <Text variant="section">{message}</Text>
        </View>
        <Button label={t("error.retry")} onPress={() => void retry()} testID="error-retry" />
      </View>
    </SafeAreaProvider>
  );
}
