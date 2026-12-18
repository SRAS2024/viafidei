/**
 * 1.5: the bell's panel once every notification that came has been prayed (src/inbox/visible.ts:
 * a prayer marked prayed, by Complete or by Pray along prayed to its end, leaves the bell, and
 * "Mark as not prayed" brings it back). Spread after the base dictionary and the earlier parts
 * (../../en.ts). Every language file of this part has exactly these keys (a missing or extra one
 * is a type error).
 */
export const v15inboxen = {
  /** The panel's first line then: notifications came, and none is still to pray. */
  "inbox.nothingNow": "No notifications right now.",
  /** Its second line: why they are gone (the app's words for the mark, myContent.session.done). */
  "inbox.prayedLeave": "Prayers marked as prayed disappear from this list.",
} as const;
export type V15InboxKey = keyof typeof v15inboxen;
export type V15InboxDict = Record<V15InboxKey, string>;
