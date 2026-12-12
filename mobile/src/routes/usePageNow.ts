import { useCallback, useEffect, useRef } from "react";

import { usePageNavigation, type NavLike } from "@/explore/navigation";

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

type RootNav = NavLike & { addListener: (event: "state", run: () => void) => () => void };

/** The email's link is the page in front: it opens over whatever is open, also signed out. */
function linkInFront(root: NavLike): boolean {
  const { index, routes } = root.getState() as { index: number; routes: { name: string }[] };
  return routes[index]?.name === "verify-email";
}

/**
 * For an account page that has done its work and takes the person on: `go` runs at once or, while
 * the email's link stands in front, as soon as that has been left. It came from outside, the
 * person is hearing what it answers, and nothing closes it under them.
 */
export function useOnceLinkIsLeft(): (go: () => void) => void {
  const navigation = usePageNavigation();
  return useCallback(
    (go) => {
      const root = navigation?.getParent() as RootNav | undefined;
      if (!root || !linkInFront(root)) return go();
      const forget = root.addListener("state", () => {
        if (linkInFront(root)) return;
        forget();
        go();
      });
    },
    [navigation],
  );
}
