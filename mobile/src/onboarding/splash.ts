/**
 * The native splash (app.config.ts, expo-splash-screen): the crucifix on ivory, in both themes.
 * It is held from the root layout's first line until what follows it is on screen, then let go
 * once: signed in, as soon as the launch is resolved (the tabs come at once); signed out, by the
 * landing, once its first frame draws the crucifix exactly where the splash does, on the
 * splash's ivory (landingMotion.ts SPLASH), so the hand-off cannot be seen. The root layout
 * lets it go anyway SPLASH_HAND_OFF_MAX_MS after the launch is resolved.
 */
import { isRunningInExpoGo } from "expo";
import { SplashScreen } from "expo-router";
import { setOptions } from "expo-splash-screen";

/** The longest the landing may keep the splash once the launch is resolved. */
export const SPLASH_HAND_OFF_MAX_MS = 1000;

let up = true;
let markGone: () => void = () => undefined;
let gone = new Promise<void>((resolve) => {
  markGone = resolve;
});

/** At the root layout's first line: keep the splash; on iOS it goes with a short fade. */
export function holdSplash(): void {
  void SplashScreen.preventAutoHideAsync().catch(() => undefined);
  try {
    // iOS only (Android ignores it): a sub-pixel difference from the landing's first frame melts.
    // Expo Go keeps its own splash (and only warns).
    if (!isRunningInExpoGo()) setOptions({ fade: true, duration: 200 });
  } catch {
    // A native build without the option: the splash simply goes.
  }
}

/** Whether the splash is still on screen (a landing that opens under it starts as it ends). */
export function splashUp(): boolean {
  return up;
}

/** Let the splash go (once; later calls do nothing). */
export function releaseSplash(): void {
  if (!up) return;
  up = false;
  void SplashScreen.hideAsync().catch(() => undefined);
  markGone();
}

/** Let it go two frames from now: after the frame just committed is on screen. */
export function releaseSplashAfterFrames(): void {
  if (!up) return;
  requestAnimationFrame(() => requestAnimationFrame(releaseSplash));
}

/** Resolves once the splash is gone (at once when it already is). */
export function whenSplashGone(): Promise<void> {
  return gone;
}

/** Tests only: a new launch, under the splash. */
export function resetSplashForTests(): void {
  up = true;
  gone = new Promise<void>((resolve) => {
    markGone = resolve;
  });
}
