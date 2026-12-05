import type { BaseKey } from "../../en";

/**
 * The base keys this part changes (DESIGN-1.1 §9.3): the base dictionaries are frozen after
 * M0, so a word is changed by defining its key again in this part, in all 12 languages, and
 * naming it here. __tests__/i18n-parts.test.ts holds the rules.
 */
export const OVERRIDES = [] as const satisfies readonly BaseKey[];
