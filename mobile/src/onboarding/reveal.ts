import { useEffect, useState } from "react";
import { AccessibilityInfo, Animated, Easing } from "react-native";

export type RevealStep = { delay: number; duration: number };

/** Reduce Motion is on, or a screen reader is running: nothing moves. */
export async function stillness(): Promise<boolean> {
  const [reduce, reader] = await Promise.all([
    AccessibilityInfo.isReduceMotionEnabled().catch(() => false),
    AccessibilityInfo.isScreenReaderEnabled().catch(() => false),
  ]);
  return Boolean(reduce || reader);
}

/**
 * Values from 0 to 1 that bring a screen's parts in, one after another (DESIGN-1.1 §3.2, §3.3,
 * §9.5). With Reduce Motion everything is simply there; with VoiceOver or TalkBack running too
 * (nothing to see, and a view still fading in could be passed over by the cursor).
 */
export function useReveal(steps: readonly RevealStep[]): Animated.Value[] {
  const [values] = useState(() => steps.map(() => new Animated.Value(0)));
  const [plan] = useState(steps);
  useEffect(() => {
    let live = true;
    let run: Animated.CompositeAnimation | null = null;
    const show = () => {
      run?.stop();
      values.forEach((v) => v.setValue(1));
    };
    void stillness().then((still) => {
      if (!live) return;
      if (still) return show();
      run = Animated.parallel(
        plan.map((s, i) =>
          Animated.timing(values[i]!, {
            toValue: 1,
            delay: s.delay,
            duration: s.duration,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        ),
      );
      run.start();
    });
    const subs = [
      AccessibilityInfo.addEventListener("reduceMotionChanged", (on: boolean) => on && show()),
      AccessibilityInfo.addEventListener("screenReaderChanged", (on: boolean) => on && show()),
    ];
    return () => {
      live = false;
      run?.stop();
      subs.forEach((s) => s.remove());
    };
  }, [plan, values]);
  return values;
}
