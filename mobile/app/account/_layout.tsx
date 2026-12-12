import { Stack } from "expo-router";
import { useMemo, useState } from "react";
import { Platform } from "react-native";

import { useReduceMotion } from "@/a11y";
import { accountPresentation, usePhase } from "@/onboarding/gate";
import { useStackOptions } from "@/shell/stack";

/**
 * The account screens' own stack (DESIGN-1.1 §2.6): Log in, Create account, Forgot password,
 * Verify email, the page that asks to accept the Terms & Conditions, their text and the Privacy
 * Policy, and Delete account. Name, Change password and Delete account from Profile are pages of
 * Profile's own stack.
 *
 * Signed out (1.2) they are pages of the landing: each slides in from the right with Back on
 * the left (Screen header="stack"; Reduce Motion: a cross-fade). Inside the app the root stack
 * presents the group as a modal (a page sheet on iPad, full screen on a phone); each screen
 * shows Close on the left (header="modal"), which goes back one page: from the group's first
 * page, back to the tabs.
 */
export default function AccountStack() {
  const base = useStackOptions();
  const reduceMotion = useReduceMotion();
  const phase = usePhase();
  // The group keeps the look it was opened with, even when one of its pages signs out.
  const [inside] = useState(phase === "in");
  // Inside the app the pages within the modal keep the 1.1 pushes.
  const options = useMemo(() => {
    if (inside) return base;
    const { gestureEnabled, animation } = accountPresentation(false, reduceMotion, Platform.OS);
    return { ...base, gestureEnabled, animation };
  }, [base, inside, reduceMotion]);
  return <Stack screenOptions={options} />;
}
