/** What the tests of things that are written without internet share. */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { fireEvent, screen } from "expo-router/testing-library";

import { settle } from "./app";

/** What is said once something is saved here alone, while the phone is offline. */
export const SAVED = "Saved on this device. It goes to your account when you are online again.";
/** On its page, when it is all there is of it (offline). */
export const ONLY_HERE =
  "This is only on this device so far. It goes to your account by itself when you are online again.";
export const CHANGES_HERE =
  "Your changes are only on this device so far. They go to your account by themselves when you are online again.";

/**
 * The same while the phone is online and Via Fidei gives no answer (round 4, round 2): never
 * "when you are online again". Tests that only take the website away (`server.down`) and leave
 * the phone online hear these.
 */
export const SAVED_NO_ANSWER =
  "Saved on this device. It goes to your account once Via Fidei answers again.";
export const ONLY_HERE_NO_ANSWER =
  "This is only on this device so far. It goes to your account by itself once Via Fidei answers again.";
export const CHANGES_HERE_NO_ANSWER =
  "Your changes are only on this device so far. They go to your account by themselves once Via Fidei answers again.";
/** A press that needed an answer and got none: offline, and online. */
export const NEEDS_INTERNET =
  "This needs the internet, and no answer came back. Check your connection, then try again.";
export const NOTHING_CHANGED =
  "Via Fidei isn't answering right now, so nothing was changed. Please try again in a little while.";
/** The phone cannot keep it either: offline, and online. */
export const NOT_KEPT =
  "This is not in your account yet, and this device cannot keep it right now. Its storage may be full. Leave the app open until you are online again, or free some space.";
export const NOT_KEPT_NO_ANSWER =
  "This is not in your account yet, and this device cannot keep it right now. Its storage may be full. Leave the app open until Via Fidei answers again, or free some space.";

const day = new Intl.DateTimeFormat("en", { month: "long", day: "numeric", year: "numeric" });
/** This day as the app writes it. */
export const TODAY = day.format(new Date());

/** Back from the page in front. */
export async function back(): Promise<void> {
  await fireEvent.press(screen.getAllByTestId("header-back").at(-1)!);
  await settle();
}

/**
 * The phone takes nothing more (its storage is full) while `test` runs; then it has room again,
 * is tried once more after a pause, and has everything.
 */
export async function onFullPhone(test: () => Promise<void>): Promise<void> {
  const { setItem, multiSet } = AsyncStorage;
  const refuse = () => Promise.reject(new Error("database or disk is full"));
  Object.assign(AsyncStorage, { setItem: refuse, multiSet: refuse });
  try {
    await test();
  } finally {
    Object.assign(AsyncStorage, { setItem, multiSet });
    await settle(60_000);
  }
}
