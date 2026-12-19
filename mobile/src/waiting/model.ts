/**
 * What a member saves goes to their account, and until it is there it waits on this phone (1.4):
 * any number of new journals, goals, steps and milestones, and of changes to the ones the account
 * has. Each stands in its list at once, with a word that says it waits, and is sent as soon as it
 * can be, once (the app makes the ids: src/api/ids.ts). The three stores keep what waits
 * (src/store/journals.ts, goals.ts, milestones.ts); the rules they share are in this folder.
 */

/**
 * How a round of sending ended:
 * - "done": nothing is left that can be sent. What is left, if anything, waits for the member
 *   (it was changed elsewhere too, or has gone there), and its page says so.
 * - "offline": no answer came.
 * - "held": the account takes nothing before the Terms & Conditions are accepted, or the login
 *   has ended.
 * - "later": too many at once, or a fault of the server; or something has to follow something
 *   that could not go yet (the entry of a goal). It goes on by itself.
 */
export type Sent = "done" | "offline" | "held" | "later";

/** Why the account did not take what was sent, as the pages tell the reasons apart. */
export const WHYS = [
  /** The current Terms & Conditions are waiting to be accepted. */
  "agreement",
  /** It is too long, or not complete. */
  "invalid",
  /** The same words were changed elsewhere meanwhile. */
  "changed",
  /**
   * The account has it, and this phone cannot tell whether it was changed there since it was
   * written here: kept by 1.4 as gone from the account, without the account's time of what it was
   * written over (polish lane data, round 3: src/waiting/listed.ts). It goes nowhere by itself.
   */
  "unsure",
  /** It is no longer in the account. */
  "missing",
  /** The goal was finished elsewhere: it takes no more changes. */
  "completed",
  /** Too many at once. */
  "rate_limited",
  /** A fault of the server. */
  "server",
  /** An older server, which has nothing of the kind. */
  "unavailable",
] as const;
export type Why = (typeof WHYS)[number];

/** One thing that waits: a new one, or a change to one that the account has. */
export type Waiting<Fields extends object, Thing> = {
  /** Its own: the app's for a new one (sent twice, it is made once), else the account's. */
  id: string;
  /** What was written, whole, as the server keeps it. */
  fields: Fields;
  /** For a change, the thing as it was when the writing began; null for a new one. */
  base: Thing | null;
  /** When it was saved here: what waits is sent in this order. */
  at: string;
  /** What has been sent of it without its being known whether it arrived. */
  sent: Partial<Fields>[];
  /** Why the account did not take it; null while nothing but the internet was in the way. */
  why: Why | null;
  /**
   * For one taken for gone from the account ("missing"): what it was written over, as this phone
   * had it, and the account's own time of the newest version this phone had (polish lane data).
   * When the account lists it again, a later time there says that it was changed elsewhere
   * meanwhile (src/waiting/listed.ts): the phone's clock is never compared with the account's.
   * 1.4 kept neither: without `seen` it cannot be told ("unsure").
   */
  was?: Thing;
  seen?: string;
};

/** What a list and a page say of a thing that waits. */
export type Waits = { is: "new" | "change"; why: Why | null };

/**
 * The reasons that only the member can settle: accept the Terms & Conditions, shorten it, or say
 * what is to become of it. The others pass by themselves, and it is sent again.
 */
const FOR_THE_MEMBER: readonly Why[] = [
  "agreement",
  "invalid",
  "changed",
  "unsure",
  "missing",
  "completed",
];

/** Pure and tested: whether it goes no further until the member has looked at it. */
export const needsMember = (why: Why | null): boolean =>
  why !== null && FOR_THE_MEMBER.includes(why);

/**
 * Pure and tested: whether the member says which words stand, theirs or the account's: they were
 * changed elsewhere too, or this phone cannot tell whether they were ("unsure"). The page shows
 * the account's words meanwhile, and the same ways on.
 */
export const isChoice = (why: Why | null): boolean => why === "changed" || why === "unsure";

/**
 * Pure and tested: whether another try as it stands can change nothing, so it is not sent until
 * the member has chosen. (What waits for the Terms & Conditions goes once they are accepted.)
 */
export const isSettled = (why: Why | null): boolean => why !== "agreement" && needsMember(why);

/**
 * Pure and tested: why a thing that waits is not in the account, as far as it is known: until the
 * Terms & Conditions are accepted (`held`) nothing that waits is sent.
 */
export const whyNow = (why: Why | null, held: boolean): Why | null =>
  why ?? (held ? "agreement" : null);

/** Pure and tested: the oldest first, as it was saved. */
export const inOrder = <W extends { at: string }>(waiting: readonly W[]): W[] =>
  [...waiting].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
