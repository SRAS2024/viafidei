import { AccessibilityInfo, Platform } from "react-native";

import { spokenMs } from "@/a11y/heard";
import { say as sayInTurn } from "@/a11y/voice";
import { useAccount } from "@/store/account";

/** The welcome is said after the tabs' heading (focused at 450 ms) has been named. */
export const WELCOME_SAID_AFTER_MS = 1100;
/**
 * iOS: the welcome waits behind the main page's heading (it is queued) and VoiceOver reports
 * when it has been said; this is only the most it is waited for. Android: the most it is waited
 * for while it has not begun (the voice holds it behind a page's name).
 */
export const WELCOME_HEARD_CAP_MS = 6000;
/**
 * Android reports nothing: about the phrase at TalkBack's default rate, from when it is begun
 * (polish lane data, round 3: not from when it is given to the voice, which may hold it a moment).
 * The least it is waited for: a longer welcome is waited for as long as it takes (welcomeHeardMs).
 */
export const WELCOME_HEARD_ANDROID_MS = 2500;

/**
 * Pure and tested: how long the welcome is waited for on Android from when it is begun. Round 4:
 * as long as the app reckons that sentence takes (src/a11y/heard.ts), in its language and with
 * the member's own first name (Italian, Spanish, Tagalog and German take longer than English; so
 * does Korean, each Hangul character a syllable: round 2), never less than
 * WELCOME_HEARD_ANDROID_MS: else the offline line cut the end of it off.
 */
export function welcomeHeardMs(text: string): number {
  return Math.max(WELCOME_HEARD_ANDROID_MS, spokenMs(text));
}

export type WelcomeDeps = {
  os: string;
  screenReaderOn: () => Promise<boolean>;
  /**
   * Says `text` in turn (src/a11y/voice.ts); `begun` is told as it is begun. Returns the way to
   * take it back while it has not been.
   */
  say: (text: string, begun: () => void) => () => void;
  /** Listens for the end of announcements; returns the way to stop listening. */
  onFinished: (listener: (announcement: string) => void) => () => void;
  /** Runs `fn` after `ms`; returns the way to cancel it. */
  later: (fn: () => void, ms: number) => () => void;
};

export type Welcome = {
  /** Says `text` after `delayMs` (a later call or cancel() replaces it). */
  say: (text: string, delayMs?: number) => void;
  /**
   * The welcome will not be said after all, nor go on being waited for: signed out again (the
   * server refused the new sign-in at once, or the member signed out soon after coming in).
   */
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
      let unsay: () => void = () => undefined;
      let reader: boolean | null = null;
      /** Given to the voice; and begun by it (TalkBack's phrase is timed from then). */
      let said = false;
      let begun = false;
      const settle = () => {
        if (settled) return;
        settled = true;
        stopListening();
        cancelWait();
        resolve();
      };
      const waitForIt = () => {
        cancelWait();
        stopListening();
        if (deps.os === "ios") {
          stopListening = deps.onFinished((announcement) => {
            if (announcement === text) settle();
          });
          cancelWait = deps.later(settle, WELCOME_HEARD_CAP_MS);
        } else {
          cancelWait = deps.later(settle, begun ? welcomeHeardMs(text) : WELCOME_HEARD_CAP_MS);
        }
      };
      const onBegun = () => {
        begun = true;
        if (!settled && reader && deps.os !== "ios") waitForIt();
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
          unsay = deps.say(text, onBegun);
          return;
        }
        // Listen before speaking: VoiceOver may report the end at once.
        if (reader) waitForIt();
        unsay = deps.say(text, onBegun);
      }, delayMs);
      cancelCurrent = () => {
        cancelSay();
        unsay();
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
  say: (text, begun) => sayInTurn(text, begun),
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

// Signed out, wherever the member is by then (polish lane data, round 3): a welcome on its way is
// for nobody. The landing is not there inside the tabs to take it back, and the tabs take over a
// moment before the welcome is said.
useAccount.subscribe((s, prev) => {
  if (prev.user && !s.user) welcome.cancel();
});
