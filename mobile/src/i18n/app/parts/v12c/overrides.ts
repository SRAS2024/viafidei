import type { BaseKey } from "../../en";

/**
 * The base keys this part changes (defined again here in all 12 languages).
 *
 * parish.directions: the website's words for a parish's maps button, "Get directions"
 * (MapsAddressLink), on the parish page, the directory's cards and the My Parish card.
 */
export const OVERRIDES = ["parish.directions"] as const satisfies readonly BaseKey[];
