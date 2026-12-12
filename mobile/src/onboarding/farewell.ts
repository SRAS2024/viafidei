import { AppState } from "react-native";
import { create } from "zustand";

import { announce } from "@/a11y";
import type { MessageKey } from "@/i18n";
import { useAccount } from "@/store/account";
import { appIsActive } from "./landingMode";

/**
 * What the landing says first after a member left (1.4): logged out, logged out of every
 * device, the account deleted, or the server ended the login. One line above Log in, for as
 * long as nobody signs in, and said once by the screen reader after the landing has been named.
 * The account layer sets it as the member leaves (src/account/door.ts), so it is there from the
 * landing's first frame. In memory only: a new launch starts without it.
 */
type Farewell = {
  line: MessageKey | null;
  /** The screen reader has said it: coming back to the landing does not say it again. */
  said: boolean;
  /**
   * Something the member made here has not reached their account: it stays on this phone for
   * them (src/account/shelf.ts), and the landing says so after the line.
   */
  stays?: true;
};

export const useFarewell = create<Farewell>(() => ({ line: null, said: false }));

export function setFarewell(line: MessageKey | null): void {
  useFarewell.setState({ line, said: false });
}

export function setWhatStays(stays: boolean): void {
  if (Boolean(useFarewell.getState().stays) === stays) return;
  useFarewell.setState({ stays: stays || undefined, said: false });
}

// Somebody signed in: it was about the login before.
useAccount.subscribe((s, prev) => {
  if (prev.user || !s.user) return;
  setFarewell(null);
  setWhatStays(false);
});

/** After the landing's heading, which takes the screen reader at 450 ms (Landing.tsx). */
export const FAREWELL_SAID_AFTER_MS = 1000;

/**
 * Says the line once, while the landing is on screen (the landing stops it by what this
 * returns). Only to somebody who is there: a login that ended while the app was away is said
 * when the person is back.
 */
export function sayFarewell(text: string): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const say = () => {
    if (useFarewell.getState().said || !appIsActive(AppState.currentState)) return;
    useFarewell.setState({ said: true });
    announce(text);
  };
  const soon = () => {
    clearTimeout(timer);
    timer = setTimeout(say, FAREWELL_SAID_AFTER_MS);
  };
  const sub = AppState.addEventListener("change", (state) => {
    if (appIsActive(state)) soon();
  });
  soon();
  return () => {
    clearTimeout(timer);
    sub.remove();
  };
}
