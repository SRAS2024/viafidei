/**
 * The daily reading reminder's week (owner item 33): while the switch is on, one week of
 * the saved Church's readings is downloaded at a time (small, and only then), so Today
 * opens offline on those days and each 8:00 a.m. notice can name the day. Never Saved.
 *
 * `GET /api/v1/readings/week` (agreement lane) is used when the server has it; until then
 * each day is asked of `/today` with the same query the Today screen sends.
 */
import { getApiClient } from "@/api";
import type { Today } from "@/api/types";
import { deviceTimeZone } from "@/screens/time";
import { useReminders } from "@/store/reminders";
import { useSettings } from "@/store/settings";
import { civil, readingsNeedRefresh, weekFrom, type ReadingDay } from "./model";

type WeekAnswer = { days?: Today[] };

export async function refreshReadingsWeek(force = false): Promise<boolean> {
  const st = useReminders.getState();
  if (!st.readings.enabled) return false;
  const church = useSettings.getState().church;
  const tz = deviceTimeZone();
  const today = civil(new Date(), tz);
  if (!force && st.readings.church === church && !readingsNeedRefresh(st.readings.days, today)) {
    return false;
  }
  const client = getApiClient();
  const dates = weekFrom(today);
  const days: ReadingDay[] = [];
  let week: Today[] | null = null;
  try {
    const r = await client.get<WeekAnswer>("/readings/week", {
      query: { start: today, tz, church },
    });
    const list = r.data?.days;
    if (Array.isArray(list) && list.every((d) => d && typeof d.date === "string" && d.calendar)) {
      week = list;
    }
  } catch {
    week = null; // not on this server yet (404), or offline: ask day by day
  }
  for (const date of dates) {
    let day: Today | null = week?.find((d) => d.date === date) ?? null;
    if (day) {
      await client.store("/today", { query: { date, tz, church } }, day);
    } else {
      try {
        day = (await client.get<Today>("/today", { query: { date, tz, church } })).data;
      } catch {
        day = null;
      }
    }
    if (day && day.calendar?.church === church) {
      days.push({ date, celebration: day.day?.celebration ?? null });
    }
  }
  if (!useReminders.getState().readings.enabled) return false;
  if (days.length) useReminders.getState().setReadings({ days, church });
  return days.length > 0;
}
