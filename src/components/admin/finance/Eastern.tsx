import { easternDay, easternWhen } from "@/lib/finance/periods";

/**
 * A moment (or with `day`, a date) in Eastern time, as every sum in Finances is counted, and
 * not in the reader's own zone as elsewhere in the console: a list and its totals agree.
 */
export function Eastern({ at, now, day = false }: { at: Date; now: Date; day?: boolean }) {
  return (
    <time dateTime={at.toISOString()}>{day ? easternDay(at, now) : easternWhen(at, now)}</time>
  );
}
