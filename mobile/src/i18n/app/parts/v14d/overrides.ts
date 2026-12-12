import type { BaseKey } from "../../en";

/**
 * The base keys this part changes (defined again here in all 12 languages): the sentences that
 * told a member to accept "the Via Fidei Agreement" name what the app now shows and asks for,
 * the Terms & Conditions; and "Not now" on the members' page says "log out", as every other
 * button does.
 */
export const OVERRIDES = [
  "account.agreementChanged",
  "account.agreementUnreachable",
  "account.agreementHeld",
  "account.agreementNotNow",
  "account.agreementHeldSignedOut",
] as const satisfies readonly BaseKey[];
