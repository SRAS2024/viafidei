/**
 * The dictionary keys a computed Latin calendar is named and annotated with, shared by
 * the API (calendar.name, calendar.note), the readings page and the calendar page.
 */
import type { LiturgicalCalendarId } from "@/lib/content-shared/liturgical-calendar";

/** Each computed calendar's name (dictionary key). */
export const CALENDAR_NAME_KEYS: Readonly<Record<LiturgicalCalendarId, string>> = {
  "roman-us": "api.calendar.name.romanUs",
  "roman-general": "api.calendar.name.romanGeneral",
  "roman-ca": "api.calendar.name.romanCa",
  "roman-gb-eng": "api.calendar.name.romanGbEng",
  "roman-gb-wls": "api.calendar.name.romanGbWls",
  "roman-ie": "api.calendar.name.romanIe",
  "roman-au": "api.calendar.name.romanAu",
  "roman-nz": "api.calendar.name.romanNz",
  "roman-ph": "api.calendar.name.romanPh",
};

/**
 * What a calendar's answer must say beside it (dictionary key), or null: the General
 * Roman Calendar that it is not the country's own; the Philippines', Australia's and New Zealand's that
 * some proper celebrations are not yet in; England's, reached from "GB" alone (a time zone), that
 * Wales, Scotland and Northern Ireland keep their own.
 */
export function calendarNoteKey(id: LiturgicalCalendarId, country: string | null): string | null {
  if (id === "roman-general") return "api.calendar.generalRomanNote";
  if (id === "roman-ph") return "api.calendar.phPropersNote";
  if (id === "roman-au") return "api.calendar.auPropersNote";
  if (id === "roman-nz") return "api.calendar.nzPropersNote";
  if (id === "roman-gb-eng" && country === "GB") return "api.calendar.gbNationNote";
  return null;
}
