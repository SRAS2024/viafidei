import { useCallback, useState } from "react";
import { AccessibilityInfo, Linking, Platform } from "react-native";

import { announce } from "@/a11y";
import { useT } from "@/i18n";
import { asTheAppOpens } from "@/routes/links";
import { SYSTEM_SCHEMES } from "./web/policy";
import { parseUrl } from "./web/url";

/** At most one open per second (a page cannot send a person away again and again). */
export const OPEN_INTERVAL_MS = 1000;
/**
 * With a screen reader on, "Opens in your browser" is said, then the browser opens. On iOS
 * the browser waits for the announcement's own end (VoiceOver names the new app as it comes
 * forward and would cut the warning short), at most this long.
 */
export const SPOKEN_CAP_MS = 1500;
/** Android says when nothing has finished: about the phrase's length at TalkBack's default rate. */
export const SPOKEN_WAIT_ANDROID_MS = 1200;

/** Opens `url` outside the app; `said` is "Opens in your browser." in the reader's language. */
export type Opener = (url: string, said: string) => void;

/** Runs `fn` once `text`, just announced, has been said (or the platform's wait is over). */
export type SpokenWait = (text: string, fn: () => void) => void;

/**
 * Pure and tested: the wait after "Opens in your browser". iOS: the announcement's own
 * "finished" event for that text, or SPOKEN_CAP_MS, whichever comes first. Android has no such
 * event: SPOKEN_WAIT_ANDROID_MS.
 */
export function createSpokenWait(deps: {
  os: string;
  /** Listens for the end of announcements; returns the way to stop listening. */
  onFinished: (listener: (announcement: string) => void) => () => void;
  /** Runs `fn` after `ms`; returns the way to cancel it. */
  later: (fn: () => void, ms: number) => () => void;
}): SpokenWait {
  return (text, fn) => {
    if (deps.os !== "ios") {
      deps.later(fn, SPOKEN_WAIT_ANDROID_MS);
      return;
    }
    let done = false;
    let stopListening: () => void = () => undefined;
    let cancelTimer: () => void = () => undefined;
    const finish = () => {
      if (done) return;
      done = true;
      stopListening();
      cancelTimer();
      fn();
    };
    stopListening = deps.onFinished((announcement) => {
      if (announcement === text) finish();
    });
    cancelTimer = deps.later(finish, SPOKEN_CAP_MS);
  };
}

/**
 * Pure and tested: the opener the Parish tab uses for every "outside" decision (DESIGN-1.1
 * §6.3). http(s) goes to the browser (said first while a screen reader runs, and opened once
 * it has been said, so the switch to another app does not cut it short); Mail, Phone,
 * Messages, FaceTime and Maps open at once (the system speaks its own sheet); any other app's
 * link only when the system says it can be opened.
 */
export function createOpener(deps: {
  now: () => number;
  screenReaderOn: () => Promise<boolean>;
  say: (text: string) => void;
  open: (url: string) => void;
  canOpen: (url: string) => Promise<boolean>;
  afterSpoken: SpokenWait;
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
          deps.afterSpoken(said, () => deps.open(u.href));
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

const spokenWait = createSpokenWait({
  os: Platform.OS,
  onFinished: (listener) => {
    const sub = AccessibilityInfo.addEventListener("announcementFinished", (e) =>
      listener(e.announcement),
    );
    return () => sub.remove();
  },
  later: (fn, ms) => {
    const id = setTimeout(fn, ms);
    return () => clearTimeout(id);
  },
});

/** The opener for one screen (its own once-a-second limit). */
export function useOpenOutside(): (url: string) => void {
  const t = useT();
  const [opener] = useState(() =>
    createOpener({
      now: Date.now,
      screenReaderOn: () => AccessibilityInfo.isScreenReaderEnabled(),
      say: announce,
      open: (url) => void Linking.openURL(asTheAppOpens(url)).catch(() => undefined),
      canOpen: (url) => Linking.canOpenURL(url),
      afterSpoken: spokenWait,
    }),
  );
  return useCallback((url: string) => opener(url, t("common.opensBrowser")), [opener, t]);
}
