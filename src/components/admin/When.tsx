import { LocalTime } from "./LocalTime";
import { utcDay, utcWhen } from "./local-time";

/**
 * A moment, and a day, as the console draws them wherever the reader should
 * see their own time zone — the Support area and Admin Users: the server
 * writes the UTC words (saying UTC) and `LocalTime` rewrites them in the
 * browser's zone. Server Components; `LocalTime` is the one client piece.
 */

/** "Oct 26, 3:14 PM", in the reader's zone. */
export function When({ at, now }: { at: Date; now: Date }) {
  return <LocalTime iso={at.toISOString()} fallback={utcWhen(at, now)} />;
}

/** "Oct 26", in the reader's zone. */
export function Day({ at, now }: { at: Date; now: Date }) {
  return <LocalTime iso={at.toISOString()} fallback={utcDay(at, now)} day />;
}
