import * as Crypto from "expo-crypto";

/**
 * The id the app gives what it is about to create (a goal, a step, a journal): 20 to 40
 * lower-case letters and digits, starting with a letter. It is made once, before the first
 * request, and kept with the words until the server has them, so a request sent again because
 * its answer was lost finds what the first one made instead of making a second.
 */
export function newId(): string {
  const bytes = Crypto.getRandomBytes(16);
  return `c${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}`;
}

/** Pure and tested: whether the server takes `id` as one made by the app. */
export function isNewId(id: unknown): id is string {
  return typeof id === "string" && /^[a-z][a-z0-9]{19,39}$/.test(id);
}
