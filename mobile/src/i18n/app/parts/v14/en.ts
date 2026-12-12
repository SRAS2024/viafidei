/**
 * The words every lane of 1.4 shares (its design, section 2). Owned by the skeleton: a lane uses
 * them from here and adds its own words in its own part (v14a to v14g). Goals, Milestones,
 * Account management, Delete account, Log out and Create account are the words the app already
 * had. Spread after the base dictionary and the 1.1, 1.2 and 1.3 parts (../../en.ts). Every
 * language file of this part has exactly these keys (a missing or extra one is a type error).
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
} as const;
export type V14Key = keyof typeof v14en;
export type V14Dict = Record<V14Key, string>;
