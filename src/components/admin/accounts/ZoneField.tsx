"use client";

import { useSyncExternalStore } from "react";

const subscribeToNothing = () => () => undefined;

/**
 * The reader's time zone, sent along with a form that asks for days, so that a day begins and
 * ends where the times beside it say it does (src/lib/admin/day-range.ts). Says which days
 * they are: without JavaScript nothing is sent, and they are UTC's.
 */
export function ZoneField({ hintId }: { hintId: string }) {
  const zone = useSyncExternalStore(
    subscribeToNothing,
    () => Intl.DateTimeFormat().resolvedOptions().timeZone,
    () => "",
  );
  return (
    <>
      <input type="hidden" name="zone" value={zone} />
      <p className="admin__hint" id={hintId}>
        {zone ? "Days are in your own time zone." : "Days are in UTC."}
      </p>
    </>
  );
}
