import { useState } from "react";

/** A press this soon after the one before it is the same press twice. */
const SAME_PRESS_MS = 600;

/**
 * For the buttons of a page that change as they are answered, or bring something else under the
 * finger (Archive becomes Restore, the next step's Remove comes up, a question opens). The
 * function it gives is asked at each press: true for one to answer, false for the second half of
 * a double press, whatever stands there by then.
 */
export function useOnePress(): () => boolean {
  const [newPress] = useState(() => {
    let last = Number.NEGATIVE_INFINITY;
    return () => {
      const now = Date.now();
      if (now >= last && now - last < SAME_PRESS_MS) return false;
      last = now;
      return true;
    };
  });
  return newPress;
}
