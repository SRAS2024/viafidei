import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { AppState } from "react-native";

import { deviceTimeZone } from "@/screens/time";
import { civil } from "./model";

/** Today's civil date in the phone's zone now (the zone by name: Hermes keeps the one it started in). */
export function todayHere(now = new Date()): string {
  return civil(now, deviceTimeZone());
}

/**
 * Today's civil date, kept current: read again whenever the screen comes into view and whenever
 * the app comes back (a prayer marked yesterday is not "prayed today" this morning).
 */
export function useToday(): string {
  const [today, setToday] = useState(() => todayHere());
  const update = useCallback(() => setToday(todayHere()), []);
  useFocusEffect(update);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") update();
    });
    return () => sub.remove();
  }, [update]);
  return today;
}
