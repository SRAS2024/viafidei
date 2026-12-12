import { StatusBar } from "expo-status-bar";
import { useEffect, useLayoutEffect } from "react";
import { AppState, Platform } from "react-native";

import { useTheme, type Theme } from "@/theme";

/** The clock and the battery: dark on the ivory page, light on the charcoal one. */
function styleOn(scheme: Theme["scheme"]): "light" | "dark" {
  return scheme === "dark" ? "light" : "dark";
}

/** The look the bar was last given. */
let given = styleOn("light");

/**
 * 1.4: the 1.3.1 store pictures of the iPhone have a black clock on the charcoal page. On iOS
 * the status bar is one setting of the whole app, and React Native sends it only when its own
 * value changes: what a library writes behind its back stays. The parish's web view did (see
 * ParishWebView) and is told not to any more; this says the bar's look again wherever a site
 * could have left it otherwise (a video it showed on the full screen), and whenever the person
 * comes back to the app. Android is told at every change of the look, and nothing else there
 * writes it.
 */
export function restoreStatusBar(): void {
  if (Platform.OS !== "ios") return;
  StatusBar.setHidden(false);
  StatusBar.setStyle(given);
}

/** The status bar over every page, in the app's own look, whatever the phone's is. */
export function AppStatusBar() {
  const { scheme } = useTheme();
  // With the bar's own change (its layout phase), so that no later call can say the old look.
  useLayoutEffect(() => {
    given = styleOn(scheme);
  }, [scheme]);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") restoreStatusBar();
    });
    return () => sub.remove();
  }, []);
  return <StatusBar style={styleOn(scheme)} />;
}
