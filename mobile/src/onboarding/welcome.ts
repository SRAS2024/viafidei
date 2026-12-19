import { AccessibilityInfo, Platform } from "react-native";

import { announce } from "@/a11y";

/** The welcome is said after the tabs' heading (focused at 450 ms) has been named. */
export const WELCOME_SAID_AFTER_MS = 1100;
/**
 * iOS: the welcome waits behind the main page's heading (it is queued) and VoiceOver reports
 * when it has been said; this is only the most it is waited for.
 */
export const WELCOME_HEARD_CAP_MS = 6000;
/** Android reports nothing: about the phrase at TalkBack's default rate, after it is said. */
export const WELCOME_HEARD_ANDROID_MS = 2500;

export type WelcomeDeps = {
  os: string;
  screenReaderOn: () => Promise<boolean>;
  say: (text: string) => void;
  /** Listens for the end of announcements; returns the way to stop listening. */
  onFinished: (listener: (announcement: string) => void) => () => void;
  /** Runs `fn` after `ms`; returns the way to cancel it. */
  later: (fn: () => void, ms: number) => () => void;
};

export type Welcome = {
  /** Says `text` after `delayMs` (a later call or cancel() replaces it). */
  say: (text: string, delayMs?: number) => void;
  /** The welcome will not be said after all (signed out again before the tabs took over). */
  cancel: () => void;
  /**
   * Resolves once the welcome has been heard: at once when none is waiting or no screen
   * reader is running (nobody hears it); otherwise when it has been said and spoken through.
   */
  heard: () => Promise<void>;
  /**
   * Whether a welcome is on its way, or being said, and has not been heard yet: heard() waits
   * for it then (polish lane data: the offline line, which TalkBack would cut off for it).
   */
  pending: () => boolean;
};

/**
 * Pure and tested: "Welcome, Emma. You're logged in." after a log-in, and when it has been
 * heard. The first entry's pre-alert waits for it (FirstEntry.tsx), so its heading taking
 * the screen reader never cuts the welcome off or speaks over it.
 */
export function createWelcome(deps: WelcomeDeps): Welcome {
  let heard: Promise<void> = Promise.resolve();
  let cancelCurrent: () => void = () => undefined;
  let pendingNow: () => boolean = () => false;

  return {
    say: (text, delayMs = WELCOME_SAID_AFTER_MS) => {
      cancelCurrent();
      if (!text) return;
      let settled = false;
      let resolve: () => void = () => undefined;
      heard = new Promise<void>((r) => {
        resolve = r;
      });
      pendingNow = () => !settled;
      let stopListening: () => void = () => undefined;
      let cancelWait: () => void = () => undefined;
      let reader: boolean | null = null;
      let said = false;
      const settle = () => {
        if (settled) return;
        settled = true;
        stopListening();
        cancelWait();
        resolve();
      };
      const waitForIt = () => {
        if (deps.os === "ios") {
          stopListening = deps.onFinished((announcement) => {
            if (announcement === text) settle();
          });
          cancelWait = deps.later(settle, WELCOME_HEARD_CAP_MS);
        } else {
          cancelWait = deps.later(settle, WELCOME_HEARD_ANDROID_MS);
        }
      };
      void deps
        .screenReaderOn()
        .catch(() => false)
        .then((on) => {
          reader = Boolean(on);
          if (!reader) settle();
          else if (said && !settled) waitForIt();
        });
      const cancelSay = deps.later(() => {
        said = true;
        if (settled) {
          deps.say(text);
          return;
        }
        // Listen before speaking: VoiceOver may report the end at once.
        if (reader) waitForIt();
        deps.say(text);
      }, delayMs);
      cancelCurrent = () => {
        cancelSay();
        settle();
      };
    },
    cancel: () => {
      cancelCurrent();
      cancelCurrent = () => undefined;
    },
    heard: () => heard,
    pending: () => pendingNow(),
  };
}

const welcome = createWelcome({
  // Read as the welcome is said (one test file runs as both phones).
  get os() {
    return Platform.OS;
  },
  screenReaderOn: () => AccessibilityInfo.isScreenReaderEnabled(),
  say: announce,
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

export const sayWelcome = welcome.say;
export const cancelWelcome = welcome.cancel;
export const whenWelcomeHeard = welcome.heard;
export const welcomePending = welcome.pending;
