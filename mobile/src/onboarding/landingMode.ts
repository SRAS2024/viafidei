import { AccessibilityInfo } from "react-native";

/*
 * The landing's own motion (1.3.1, A2). The owner, who uses VoiceOver, found that the cathedral
 * never coloured in, zoomed or opened its doors after he signed in: the landing used
 * reveal.ts's stillness, which keeps everything still while a screen reader runs. Every other
 * screen keeps that rule; the landing's two animations follow these instead:
 *
 * - the entering after a sign-in plays in full with VoiceOver or TalkBack running, exactly as
 *   for sighted people (A2.2); with Reduce Motion it is the gentle one: the colour comes in, the
 *   doors open and the light blooms, with no zoom and no flying lockup (A2.3);
 * - the opening on a launch signed out plays with a screen reader too, its buttons whole and
 *   working from the first frame, only the decorative parts moving (A2.4); with Reduce Motion
 *   nothing moves, as before;
 * - the entering waits for the app to be active, and starts again from the beginning (once)
 *   when the app stops being active before it is half-way (A2.5: iOS's "Save Password?" sheet
 *   over a first sign-in).
 */

export type LandingFlags = { reduceMotion: boolean; screenReader: boolean };

/**
 * - opening "full": as for sighted people (a tap anywhere skips it; the buttons come at its
 *   end); "decorative": a screen reader runs, so the buttons are there and work from the first
 *   frame, only the crucifix, the wordmark and the drawing move, and nothing stands over the
 *   page to take the screen reader; "still": Reduce Motion, the landing cross-fades in whole.
 * - entering "full": the colour, the zoom toward the doors, the doors, the light, the paper and
 *   the lockup moving into the tabs' header; "gentle": Reduce Motion (with or without a screen
 *   reader), the colour cross-fades in while the doors open and the light blooms, the cathedral
 *   where it rests and the lockup where it stands, then the tabs cross-fade in.
 */
export type LandingMode = {
  opening: "full" | "decorative" | "still";
  entering: "full" | "gentle";
};

/** Pure and tested: the landing's motion for the phone's two settings. */
export function landingMode({ reduceMotion, screenReader }: LandingFlags): LandingMode {
  if (reduceMotion) return { opening: "still", entering: "gentle" };
  return { opening: screenReader ? "decorative" : "full", entering: "full" };
}

/** The phone's two settings now (one that cannot be read counts as off). */
export async function readLandingFlags(): Promise<LandingFlags> {
  const [reduce, reader] = await Promise.all([
    AccessibilityInfo.isReduceMotionEnabled().catch(() => false),
    AccessibilityInfo.isScreenReaderEnabled().catch(() => false),
  ]);
  return { reduceMotion: reduce === true, screenReader: reader === true };
}

/**
 * Pure and tested: whether the app is in front and active. iOS makes it "inactive" while a
 * system sheet or Control Center is over it, "background" once it is left; anything else
 * (active, or not known yet) counts as active.
 */
export function appIsActive(state: unknown): boolean {
  return state !== "inactive" && state !== "background";
}

/** How often one entering starts again after the app stopped being active (A2.5). */
export const ENTERING_RESTARTS = 1;

/**
 * Pure and tested (A2.5): the app stopped being active during the entering. Before half-way
 * the entering is held and starts again from the beginning once the app is active again, at
 * most ENTERING_RESTARTS times; past half-way, or once it has started again, it plays on.
 */
export function restartAfterAway(pastHalf: boolean, restarts: number): boolean {
  return !pastHalf && restarts < ENTERING_RESTARTS;
}
