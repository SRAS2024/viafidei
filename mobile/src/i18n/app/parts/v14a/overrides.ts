import type { BaseKey } from "../../en";

/** The base keys this part changes (defined again here in all 12 languages). */
export const OVERRIDES = [
  "account.signedOut",
  "prayAlong.offlineNotDownloaded",
] as const satisfies readonly BaseKey[];
