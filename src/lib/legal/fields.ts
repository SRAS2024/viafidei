/** The clickwrap's form field names, shared by the forms and the routes that read them. */

/**
 * The one control, "I Agree with Terms & Conditions". Section 2 of the Agreement says what
 * checking it gives: the Agreement with its Privacy Policy, and the consent to keep what a
 * member saves. So it stands for both of the consents that an acceptance records.
 */
export const TERMS_FIELD = "terms";
/**
 * The two boxes the website's forms had before the one control. Still read, so that a page
 * opened before this version can be sent: it is then told that the text changed, not that a
 * box was left empty.
 */
export const AGREEMENT_FIELD = "agreement";
export const FAITH_FIELD = "faithConsent";

export const AGREEMENT_VERSION_FIELD = "agreementVersion";
export const AGREEMENT_SHA_FIELD = "agreementSha256";

/** The two consents a website form gives, from its one control (or an older page's two boxes). */
export function consentsFromForm(read: (field: string) => unknown): {
  agreement: boolean;
  faith: boolean;
} {
  if (read(TERMS_FIELD) === "on") return { agreement: true, faith: true };
  return { agreement: read(AGREEMENT_FIELD) === "on", faith: read(FAITH_FIELD) === "on" };
}
