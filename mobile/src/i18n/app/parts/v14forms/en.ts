/**
 * Lane forms (1.4): what the pages for getting in say that the website has no words for. Spread
 * after the earlier parts (../../en.ts), so a key here wins: a key that changes a base word must
 * be listed in ./overrides.ts. Every language file of this part has exactly these keys (a missing
 * or extra one is a type error).
 */
export const v14formsen = {
  /**
   * An expired "Verify email" link, where the button that sends a new one stands right under the
   * sentence (logged in). {resend} is that button's own label (site:auth.verify.resend).
   */
  "account.verifyLinkExpired":
    "This verification link has expired. Select “{resend}” to get a new one.",
} as const;
export type V14FormsKey = keyof typeof v14formsen;
export type V14FormsDict = Record<V14FormsKey, string>;
