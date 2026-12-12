import { useFocusEffect } from "expo-router";
import * as Network from "expo-network";
import { useCallback, useState } from "react";
import { AppState } from "react-native";

import { isOnline } from "@/parish/online";
import { refreshMilestones } from "./actions";

type ListState = {
  problem: "offline" | "server" | null;
  /** How many times Try again has not worked since the list last came, so each is said. */
  tries: number;
  /** Try again is under way. */
  asking: boolean;
};

/**
 * Keeps the list fresh while the page is shown: asked for each time the page appears, when the
 * app comes back to the front, and when the internet is back. What was last there stays on the
 * page meanwhile. `problem` is why the list is not newer (null: it is); a server with no
 * milestones yet is no problem here: the store says so, and the page in its own words.
 */
export function useMilestoneList(): ListState & {
  /** Try again: whether the list came. */
  retry: () => Promise<boolean>;
} {
  const [state, setState] = useState<ListState>({ problem: null, tries: 0, asking: false });

  const load = useCallback(async (pressed: boolean): Promise<boolean> => {
    if (pressed) setState((s) => ({ ...s, asking: true }));
    const result = await refreshMilestones();
    if (!result.ok && result.failure === "gone") return false;
    const problem =
      result.ok || result.failure === "unavailable"
        ? null
        : result.failure === "offline"
          ? "offline"
          : "server";
    setState((s) =>
      // Try again has asked too: it answers for both, so what went wrong is said once.
      s.asking && !pressed
        ? s
        : { problem, tries: problem === null ? 0 : s.tries + (pressed ? 1 : 0), asking: false },
    );
    return result.ok;
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load(false);
      const app = AppState.addEventListener("change", (next) => {
        if (next === "active") void load(false);
      });
      const network = Network.addNetworkStateListener((now) => {
        if (isOnline(now)) void load(false);
      });
      return () => {
        app.remove();
        network.remove();
      };
    }, [load]),
  );

  return { ...state, retry: useCallback(() => load(true), [load]) };
}
