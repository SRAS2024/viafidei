import type { BaseKey } from "../../en";

/** The base keys this part changes (defined again here in all 12 languages). */
export const OVERRIDES = [
  "account.delete.onThisPhone",
  "account.deleted",
] as const satisfies readonly BaseKey[];
