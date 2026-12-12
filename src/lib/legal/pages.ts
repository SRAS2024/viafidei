/**
 * The one Agreement, shown as two pages (owner, 2026-12-11): the Terms & Conditions, with
 * its opening, Part 1 and Part 3, and the Privacy Policy, which is Part 2. The complete
 * text stays at /agreement. The text, its version and its hashes are the same whichever
 * page shows them, and so is every anchor (/privacy#section-38, /terms#section-21).
 *
 * Plain values only: the sign-up form uses them in the browser too.
 */
export const TERMS_PATH = "/terms";
export const PRIVACY_PATH = "/privacy";

/** The parts each page shows, by the anchor they have in every language (./markdown PART_IDS). */
export const TERMS_PART_IDS: readonly string[] = ["terms-of-use", "giving"];
export const PRIVACY_PART_IDS: readonly string[] = ["privacy-policy"];
