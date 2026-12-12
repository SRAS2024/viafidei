/**
 * Lane write (1.4): what is said of the journals, goals, steps and milestones that were saved on
 * this phone and are not in the account yet, and of what becomes of them. Spread after the base
 * dictionary and the earlier parts (../../en.ts). Every language file of this part has exactly
 * these keys (a missing or extra one is a type error).
 */
export const v14wen = {
  /** In a list, on the row of something that is only on this phone so far; spoken with the row. */
  "waits.new": "Not in your account yet",
  "waits.change": "Your changes are not in your account yet",
  /** The same, where the member has to look at it: the Terms & Conditions, a change elsewhere. */
  "waits.new.why": "Not in your account. Open it to see why.",
  "waits.change.why": "Your changes are not in your account. Open it to see why.",
  /** After Save without the internet. */
  "waits.saved": "Saved on this device. It goes to your account when you are online again.",
  /** After Save, for the journal of a goal that is not in the account yet itself. */
  "waits.savedAfterGoal": "Saved on this device. It goes to your account once its goal is there.",
  /** On its page. */
  "waits.new.page":
    "This is only on this device so far. It goes to your account by itself when you are online again.",
  "waits.change.page":
    "Your changes are only on this device so far. They go to your account by themselves when you are online again.",
  "waits.afterGoal":
    "This is only on this device so far. It goes to your account by itself once its goal is there.",
  /** Why it is not in the account yet. */
  "waits.server":
    "This is not in your account yet because of a problem on our side. It is kept on this device and sent again by itself.",
  "waits.tooMany":
    "This is not in your account yet, because there were too many changes in a short time. It is kept on this device and sent again by itself.",
  /** The account does not take it like this: too long, for one. */
  "waits.invalid":
    "This could not be saved as it is written. What you wrote is still here. Change it, then save it again.",
  /** Saved without the internet, while the phone's storage takes nothing either. */
  "waits.notKept":
    "This is not in your account yet, and this device cannot keep it right now. Its storage may be full. Leave the app open until you are online again, or free some space.",
  /** Complete, archive, restore, delete: what cannot be undone is not kept for later. */
  "waits.needsInternet":
    "This needs the internet, and no answer came back. Check your connection, then try again.",
  /** What was written here met newer words, or a thing that has gone or was finished. */
  "waits.changed.journal":
    "This journal was changed elsewhere too. What you wrote is still here, and the newer version has not been replaced.",
  "waits.changed.goal":
    "This goal was changed elsewhere too. What you wrote is still here, and the newer version has not been replaced.",
  "waits.missing.journal":
    "This journal is no longer in your account. What you wrote is still here, and you can save it as a new journal.",
  "waits.missing.goal":
    "This goal is no longer in your account. What you wrote is still here, and you can save it as a new goal.",
  "waits.completed":
    "This goal was completed elsewhere, so it can no longer be changed. What you wrote is still here, and you can save it as a journal.",
  /** What can become of it. */
  "waits.openMine": "Open my version",
  "waits.openNewer": "Open the newer version",
  "waits.keepMine": "Keep my version",
  "waits.keepNewer": "Keep the newer version",
  "waits.keepAsNew": "Keep my version as a new journal",
  "waits.asNewJournal": "Save as a new journal",
  "waits.asNewGoal": "Save as a new goal",
  "waits.asJournal": "Save as a journal",
  "waits.discard": "Discard what I wrote",
  /** Before it is lost. */
  "waits.discardTitle": "Discard what you wrote?",
  "waits.discardBody": "It is not in your account, so it will be lost.",
  "waits.discarded": "What you wrote has been discarded.",
  /** Edit, on the card of a personal milestone that is only on this phone so far, as it is spoken. */
  "milestones.editNamed": "Edit the milestone “{name}”",
  /** The page that it opens. */
  "milestones.editTitle": "Edit milestone",
} as const;

export type V14WDict = Record<keyof typeof v14wen, string>;
