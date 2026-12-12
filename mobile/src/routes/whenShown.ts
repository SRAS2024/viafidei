import * as Network from "expo-network";
import { useFocusEffect } from "expo-router";
import { useCallback, useRef, type RefObject } from "react";
import { AppState } from "react-native";

import { isOnline } from "@/parish/online";

/**
 * Whether this page is the one shown now (a slow answer must not close the page that came after
 * it). `load` runs each time it is shown: opened, come back to, or with the app brought to the
 * front on it.
 */
export function useWhenShown(load?: () => unknown): RefObject<boolean> {
  const shown = useRef(false);
  useFocusEffect(
    useCallback(() => {
      shown.current = true;
      load?.();
      const app = AppState.addEventListener("change", (state) => {
        if (state === "active") load?.();
      });
      return () => {
        shown.current = false;
        app.remove();
      };
    }, [load]),
  );
  return shown;
}

/**
 * For a form, which closes once its words are saved. `close` runs what it is given at once while
 * the page is the one shown, and else as soon as it is shown again: the member may be in another
 * tab by the time the answer comes, where nothing moves, and does not find a form that is
 * finished with when they are back.
 */
export function useClosing(): { shown: RefObject<boolean>; close: (run: () => void) => void } {
  const waiting = useRef<(() => void) | null>(null);
  const shown = useWhenShown(
    useCallback(() => {
      const run = waiting.current;
      waiting.current = null;
      run?.();
    }, []),
  );
  const close = useCallback(
    (run: () => void) => {
      if (shown.current) run();
      else waiting.current = run;
    },
    [shown],
  );
  return { shown, close };
}

/**
 * While the page is shown and `waiting` for the internet (something could not be had, or sent),
 * `run` runs as soon as it is back: nobody has to press Try again for it.
 */
export function useBackOnline(run: () => unknown, waiting: boolean): void {
  useFocusEffect(
    useCallback(() => {
      if (!waiting) return undefined;
      const network = Network.addNetworkStateListener((now) => {
        if (isOnline(now)) run();
      });
      return () => network.remove();
    }, [run, waiting]),
  );
}
