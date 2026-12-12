import { useSegments } from "expo-router";
import { useEffect, useState } from "react";
import { AppState } from "react-native";

import { whenHeard } from "@/a11y/heard";
import { usePlayer } from "@/audio";
import { isActiveState } from "@/audio/nowPraying";
import { appIsActive } from "@/onboarding/landingMode";
import { whenWelcomeHeard } from "@/onboarding/welcome";
import { isTabRoot } from "@/routes/nav";

function useAppActive(): boolean {
  const [active, setActive] = useState(() => appIsActive(AppState.currentState));
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => setActive(appIsActive(s)));
    return () => sub.remove();
  }, []);
  return active;
}

/** The tabs are seen, and their heading named, before something comes over them by itself. */
export const CALM_FOR_MS = 1500;

/** Ends once the welcome of a sign-in, and what the page in front had to say, have been heard. */
export async function whenAllIsHeard(): Promise<void> {
  await whenWelcomeHeard();
  await whenHeard();
}

/**
 * Whether something about the Terms & Conditions may come over the tabs by itself now: the notice
 * of a new version (TermsNotice) or the page that asks again (AccountGate in app/_layout.tsx).
 * Never over a prayer: only on a tab's first page with nothing over it, no Pray along under way,
 * and the app in front. Until then it waits. `ready`: the tabs show and the first entry is over.
 * It comes once that has been so for CALM_FOR_MS, and nothing is being said (whenAllIsHeard).
 */
export function useCalmMoment(ready: boolean): boolean {
  const onFirstPage = isTabRoot(useSegments() as readonly string[]);
  const praying = usePlayer((s) => isActiveState(s.state));
  const active = useAppActive();
  return ready && onFirstPage && !praying && active;
}
