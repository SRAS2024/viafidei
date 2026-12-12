import { civil } from "@/reminders/model";
import { deviceTimeZone } from "@/screens/time";

/**
 * The dates the rule (./days.ts) works with at `now`: today where the phone is, and the date where
 * it last recorded a prayer (`lastZone`; today when that is not known). Its zone is read by name,
 * at that moment: the JavaScript engine's own keeps the one it started in.
 */
export function datesNow(
  lastZone: string | null,
  now = new Date(),
): { zone: string; today: string; there: string } {
  const zone = deviceTimeZone();
  const today = civil(now, zone);
  return { zone, today, there: lastZone ? civil(now, lastZone) : today };
}
