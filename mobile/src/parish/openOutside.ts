import { useCallback, useState } from "react";
import { AccessibilityInfo, Linking } from "react-native";

import { announce } from "@/a11y";
import { useT } from "@/i18n";
import { SYSTEM_SCHEMES } from "./web/policy";
import { parseUrl } from "./web/url";

/** At most one open per second (a page cannot send a person away again and again). */
export const OPEN_INTERVAL_MS = 1000;
/** With a screen reader on, "Opens in your browser" is said, then the browser opens. */
export const SPOKEN_WAIT_MS = 400;

/** Opens `url` outside the app; `said` is "Opens in your browser." in the reader's language. */
export type Opener = (url: string, said: string) => void;

/**
 * Pure and tested: the opener the Parish tab uses for every "outside" decision (DESIGN-1.1
 * §6.3). http(s) goes to the browser (said first while a screen reader runs, so the switch to
 * another app is heard); Mail, Phone, Messages, FaceTime and Maps open at once (the system
 * speaks its own sheet); any other app's link only when the system says it can be opened.
 */
export function createOpener(deps: {
  now: () => number;
  screenReaderOn: () => Promise<boolean>;
  say: (text: string) => void;
  open: (url: string) => void;
  canOpen: (url: string) => Promise<boolean>;
  later: (fn: () => void, ms: number) => void;
}): Opener {
  let last = Number.NEGATIVE_INFINITY;
  return (url, said) => {
    const u = parseUrl(url);
    if (!u) return;
    const now = deps.now();
    if (now - last < OPEN_INTERVAL_MS) return;
    last = now;
    if (u.protocol === "https:" || u.protocol === "http:") {
      void deps
        .screenReaderOn()
        .catch(() => false)
        .then((on) => {
          if (!on) return deps.open(u.href);
          deps.say(said);
          deps.later(() => deps.open(u.href), SPOKEN_WAIT_MS);
        });
      return;
    }
    if (SYSTEM_SCHEMES.has(u.protocol)) {
      deps.open(u.href);
      return;
    }
    void deps
      .canOpen(u.href)
      .then((ok) => {
        if (ok) deps.open(u.href);
      })
      .catch(() => undefined);
  };
}

/** The opener for one screen (its own once-a-second limit). */
export function useOpenOutside(): (url: string) => void {
  const t = useT();
  const [opener] = useState(() =>
    createOpener({
      now: Date.now,
      screenReaderOn: () => AccessibilityInfo.isScreenReaderEnabled(),
      say: announce,
      open: (url) => void Linking.openURL(url).catch(() => undefined),
      canOpen: (url) => Linking.canOpenURL(url),
      later: (fn, ms) => setTimeout(fn, ms),
    }),
  );
  return useCallback((url: string) => opener(url, t("common.opensBrowser")), [opener, t]);
}
