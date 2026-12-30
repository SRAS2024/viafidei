"use client";

import { useSyncExternalStore } from "react";

import { formatDay, formatWhen } from "./local-time";

const subscribeToNothing = () => () => undefined;

/** False while the server's HTML is being hydrated, true for anything drawn after. */
function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribeToNothing,
    () => true,
    () => false,
  );
}

/**
 * A moment in the reader's own time zone: "Oct 26, 3:14 PM" (or, with
 * `day`, just "Oct 26") — the console's one time component, used by the
 * Support area and Admin Users alike (words in `./local-time.ts`).
 *
 * The server does not know the reader's zone, so it draws the same words in
 * UTC and says so ("Oct 26, 7:14 PM UTC", `fallback`: `utcWhen`, or
 * `utcDay` for a day); once the page is running in the browser this
 * rewrites it in local time, and without JavaScript the UTC words stay. The
 * first render in the browser uses the server's words exactly, so hydration
 * never disagrees. One drawn after the page is running — a job card flipped
 * to, say — starts in local time, so a live region around it changes once
 * and is read once, never first with the UTC day. The machine value stays in
 * `dateTime` either way.
 */
export function LocalTime({
  iso,
  fallback,
  day = false,
}: {
  iso: string;
  fallback: string;
  day?: boolean;
}) {
  const hydrated = useHydrated();
  const date = hydrated ? new Date(iso) : null;
  const text =
    date === null || Number.isNaN(date.getTime())
      ? fallback
      : day
        ? formatDay(date)
        : formatWhen(date);
  return <time dateTime={iso}>{text}</time>;
}
