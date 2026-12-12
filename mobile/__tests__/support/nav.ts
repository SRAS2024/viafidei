/**
 * A page that has asked to be closed is still drawn while the one under it comes (the system's
 * transition). The tests' navigator has no transition: this holds the page open instead, for a
 * test file that has `jest.mock("@/routes/nav", () => jest.requireActual("./support/nav").withHeldBack)`.
 */
import { useMemo } from "react";

const nav = jest.requireActual<typeof import("@/routes/nav")>("@/routes/nav");

let asked: number | null = null;

export const withHeldBack = {
  ...nav,
  useNav: (): ReturnType<typeof nav.useNav> => {
    const real = nav.useNav();
    return useMemo(
      () => ({
        ...real,
        back: (...args) => {
          if (asked === null) real.back(...args);
          else asked += 1;
        },
      }),
      [real],
    );
  },
};

/** From now on Back leaves the page as it is. Gives back how often it was asked for since. */
export function holdThePage(): () => number {
  asked = 0;
  return () => asked ?? 0;
}
/** Back closes pages again (after each test). */
export function letGo(): void {
  asked = null;
}
