/**
 * The words that the parts of 1.4 share (its design, section 2); each has its own in v14a to
 * v14g. Goals, Milestones, Account management, Delete account, Log out and Create account are
 * the words the app already had. Spread after the base dictionary and the 1.1, 1.2 and 1.3
 * parts (../../en.ts). Every language file of this part has exactly these keys (a missing or
 * extra one is a type error).
 */
export const v14en = {
  /** The page with the opening, Part 1 and Part 3 of the Agreement, and every row and link to it. */
  "terms.title": "Terms & Conditions",
  /** The page with Part 2 of the Agreement, and every row and link to it. */
  "privacy.title": "Privacy Policy",
  /** Profile's third row, and its page's heading. */
  "profilePage.settings": "Profile settings",
  /** The line under the name, and the erase row in Profile settings, name the streak with it. */
  "streak.title": "Prayer streak",
  /**
   * The one agreement control: before + link + after, drawn as one line and spoken as one
   * sentence. `agree.link` is the underlined part and its own link stop: the page's name as this
   * sentence needs it (German and Latin decline it). The spaces belong to the words; where the
   * link opens or closes the sentence, the side with nothing is empty.
   */
  "agree.before": "I Agree with ",
  "agree.link": "Terms & Conditions",
  "agree.after": "",
  /** The row in Profile settings that ends every sign-in. */
  "account.logOutEverywhere": "Log out of every device",
  /** The two sides of the toggle on the Goals page. */
  "goals.inProgress": "In progress",
  "goals.completed": "Completed",
  /** The three sides of the toggle on the Milestones page. */
  "milestones.sacraments": "Sacraments",
  "milestones.spiritual": "Spiritual",
  "milestones.personal": "Personal",
  /**
   * What did not work, said alike on Goals, Milestones and Journals. First a page the server
   * could not give because of a problem of its own: with no copy on the phone, then over one.
   */
  "error.notLoaded":
    "This page could not be loaded because of a problem on our side. Nothing has been lost. Please try again in a moment.",
  "error.notUpdated":
    "This page could not be updated because of a problem on our side. Showing what was saved on this device.",
  /** A change that got no answer (offline, or lost on the way: it may have been made). */
  "error.noAnswer":
    "No answer came back, so this change may not have been made. Check your connection, then try again.",
  /** The server takes so many changes a minute, and no more. */
  "error.tooManyChanges":
    "That was too many changes in a short time. Wait a minute, then try again.",
  /** Under a field, which says its own name first. */
  "error.tooLong":
    "This is {count} characters long and the limit is {max}. Shorten it, then try again.",
  /** What was written waits for the Terms & Conditions. */
  "agreement.notSaved":
    "This is not saved yet. Accept the current Terms & Conditions to save it. Your writing is still here.",
} as const;
export type V14Key = keyof typeof v14en;
export type V14Dict = Record<V14Key, string>;
