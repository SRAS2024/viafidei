import type { BaseKey } from "../../en";

/** The base keys this part changes (defined again here in all 12 languages). */
export const OVERRIDES = [
  "rosary.prayedOn",
  "tabs.today.lede",
  "liturgical.label",
  "liturgical.spoken",
  "parish.nearExplain",
  "sources.forLede",
  "sources.openLicence",
  "downloads.lede",
  "reminders.changeTime",
  "parish.widened",
  "parish.widenedAnywhere",
] as const satisfies readonly BaseKey[];
