import { useSegments } from "expo-router";
import { useEffect, useState } from "react";
import { AppState } from "react-native";

import { usePlayer } from "@/audio";
import { isActiveState } from "@/audio/nowPraying";
import { appIsActive } from "@/onboarding/landingMode";
import { isTabRoot } from "@/routes/nav";

function useAppActive(): boolean {
  const [active, setActive] = useState(() => appIsActive(AppState.currentState));
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => setActive(appIsActive(s)));
    return () => sub.remove();
  }, []);
  return active;
}

/**
 * Whether something about the Terms & Conditions may come over the tabs by itself now: the notice
 * of a new version (TermsNotice) or the page that asks again (AccountGate in app/_layout.tsx).
 * Never over a prayer: only on a tab's first page with nothing over it, no Pray along under way,
 * and the app in front. Until then it waits. `ready`: the tabs show and the first entry is over.
 * (After a sign-in both also let the welcome be heard to its end: whenWelcomeHeard.)
 */
export function useCalmMoment(ready: boolean): boolean {
  const onFirstPage = isTabRoot(useSegments() as readonly string[]);
  const praying = usePlayer((s) => isActiveState(s.state));
  const active = useAppActive();
  return ready && onFirstPage && !praying && active;
}
