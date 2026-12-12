import { useFocusEffect } from "expo-router";
import { useCallback } from "react";

/** What has its own page in front, by its id. */
const watched = new Set<string>();

/**
 * Whether the page of this one is in front: it says itself that what waited has gone to the
 * account (useWaits), so whoever sent it does not say it too.
 */
export const isWatched = (id: string): boolean => watched.has(id);

export function useWatched(id: string): void {
  useFocusEffect(
    useCallback(() => {
      watched.add(id);
      return () => void watched.delete(id);
    }, [id]),
  );
}
