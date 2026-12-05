import type { BaseKey } from "../../en";

/**
 * The base keys this part changes (DESIGN-1.1 §9.3): the base dictionaries are frozen after
 * M0, so a word is changed by defining its key again in this part, in all 12 languages, and
 * naming it here. __tests__/i18n-parts.test.ts holds the rules.
 *
 * account.syncNote: device-neutral words ("your other devices", never "phones": an iPad and
 * an Android tablet read it too).
 */
export const OVERRIDES = ["account.syncNote"] as const satisfies readonly BaseKey[];
