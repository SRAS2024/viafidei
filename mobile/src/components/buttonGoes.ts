import { useEffect, useRef } from "react";

import { useInFront } from "@/a11y";
import { useScreenFocus } from "./Screen";

/**
 * For a notice whose buttons change with what it says. When the one that was pressed (`pressed`,
 * as long as what it asked for is under way) is not among `there` after that, the screen reader
 * has lost its place with it, and goes to the page's heading.
 */
export function useButtonGoes(pressed: string | null, there: readonly string[]): void {
  const screen = useScreenFocus();
  const inFront = useInFront();
  const on = useRef<string | null>(null);
  useEffect(() => {
    const was = on.current;
    // The page may be busy with something that was asked for elsewhere on it.
    on.current = pressed !== null && there.includes(pressed) ? pressed : null;
    if (was && pressed === null && !there.includes(was) && inFront()) screen?.focusHeading(250);
  });
}
