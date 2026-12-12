import type { BaseKey } from "../../en";

/** The base keys this part changes (defined again here in all 12 languages). */
export const OVERRIDES = [
  "rosary.prayedOn",
  "liturgical.label",
  "liturgical.spoken",
  "sources.forLede",
  "downloads.lede",
  "parish.widened",
  "parish.widenedAnywhere",
] as const satisfies readonly BaseKey[];
