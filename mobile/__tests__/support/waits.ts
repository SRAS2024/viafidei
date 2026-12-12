/** What the tests of things that are written without internet share. */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { fireEvent, screen } from "expo-router/testing-library";

import { settle } from "./app";

/** What is said once something is saved here alone. */
export const SAVED = "Saved on this device. It goes to your account when you are online again.";
/** On its page, when it is all there is of it. */
export const ONLY_HERE =
  "This is only on this device so far. It goes to your account by itself when you are online again.";
export const CHANGES_HERE =
  "Your changes are only on this device so far. They go to your account by themselves when you are online again.";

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
