import type { BaseKey } from "../../en";

/**
 * The base keys this part changes (defined again here in all 12 languages).
 *
 * notFound.action and calendar.churchNote: 1.2 has no Today tab; what it showed is the
 * Explore main page (the not-found page's button goes there; Settings and the Calendar say
 * the main page follows the Church chosen).
 */
export const OVERRIDES = [
  "notFound.action",
  "calendar.churchNote",
] as const satisfies readonly BaseKey[];
