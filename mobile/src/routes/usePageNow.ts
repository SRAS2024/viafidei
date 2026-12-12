import { useCallback, useEffect, useRef } from "react";

import { usePageNavigation } from "@/explore/navigation";

/**
 * Where the page this is drawn in is, when an answer it asked for arrives: Back may have been
 * pressed, another tab opened, or a reminder's page, while it was on its way.
 *
 * - "open": on screen.
 * - "covered": kept under another page or in another tab. What it has to say is written on it
 *   and said; it must not go back for the person (that would take away the page they are on) or
 *   take the keyboard.
 * - "gone": what it has to say can only be said.
 */
export type PageNow = "open" | "covered" | "gone";

export function usePageNow(): () => PageNow {
  const navigation = usePageNavigation();
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  return useCallback(() => {
    if (!mounted.current) return "gone";
    return navigation?.isFocused?.() === false ? "covered" : "open";
  }, [navigation]);
}
