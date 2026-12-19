/**
 * Lane app-parish (1.5): the parish's website in the My Parish tab when it does not answer, and
 * the times it could not be shown, which a request to Support may carry. Spread after the base
 * dictionary and the earlier parts (../../en.ts). Every language file of this part has exactly
 * these keys (a missing or extra one is a type error).
 */
export const v15parishen = {
  /**
   * Under the parish's card while its website does not answer (state W): said once as it comes.
   * The app tries again by itself, quietly; Open website and Try again stand under it.
   */
  "parish.web.notAnswering":
    "This parish's website isn't answering right now. The app will try again by itself.",
  /**
   * Support: a checkbox (off, as it comes: PARISH-3) shown only to a signed-in member, and only
   * when the app has noted such times for My Parish. What it sends once ticked: when, the
   * website's host, and what went wrong.
   */
  "support.parishTimes":
    "Also send the times your parish's website could not be shown in the app, with the website's address, so our support team can see why.",
} as const;

export type V15ParishKey = keyof typeof v15parishen;
export type V15ParishDict = Record<V15ParishKey, string>;
