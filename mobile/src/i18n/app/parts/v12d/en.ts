/**
 * Stream D (1.2): My Content (the prayers you pray, saved, downloaded, reminders), the prayer page opened from a reminder (Back + Complete) and the notifications inbox.
 * Spread after the base dictionary and the 1.1 parts (../../en.ts), so a key here wins: a key that
 * changes a base word must be listed in ./overrides.ts. Every language file of this part has
 * exactly these keys (a missing or extra one is a type error).
 */
export const v12den = {
  "myContent.lede":
    "The prayers you pray each day, what you have saved, and what is kept on this device.",
  "myContent.praying": "Praying",
  "myContent.prayingLede":
    "Open a prayer to pray it, then mark it complete. Each one can remind you at its time.",
  "myContent.saved": "Saved",
  "myContent.downloaded": "Downloaded",
  "myContent.state.done": "Prayed today",
  "myContent.state.due": "Due today at {time}",
  "myContent.state.later": "Next: {date}",
  "myContent.state.ended": "Its nine days ended on {date}",
  "myContent.until": "Nine days, until {date}",
  "myContent.reminderOff": "Reminder off",
  "myContent.reminderFor": "Reminder for {title}",
  "myContent.complete": "Complete",
  "myContent.prayed": "Prayed",
  "myContent.completeNamed": "Mark {title} as prayed today",
  "myContent.uncompleteNamed": "Mark {title} as not prayed today",
  "myContent.editNamed": "Edit the reminder for {title}",
  "myContent.removeNamed": "Remove {title} from Praying",
  "myContent.action.complete": "Mark as prayed",
  "myContent.action.uncomplete": "Mark as not prayed",
  "myContent.action.reminderOn": "Turn reminder on",
  "myContent.action.reminderOff": "Turn reminder off",
  "myContent.action.edit": "Edit reminder",
  "myContent.action.remove": "Remove from Praying",
  "myContent.prayHint": "Opens it to pray.",
  "myContent.said.done": "{title} marked as prayed today.",
  "myContent.said.undone": "{title} marked as not prayed today.",
  "myContent.said.reminderOn": "Reminder on for {title}.",
  "myContent.said.reminderOff": "Reminder off for {title}. It stays in Praying.",
  "myContent.said.removed": "{title} was removed from Praying.",
  "myContent.said.added": "{title} was added to Praying.",
  "myContent.removeTitle": "Remove from Praying?",
  "myContent.removeBody":
    "“{title}” and its reminder will be removed. Your favorites and downloads stay.",
  "myContent.add": "Add a prayer",
  "myContent.addHint": "Choose a prayer, an Hour, the Rosary or the Chaplet, and when to pray it.",
  "myContent.prayingEmpty":
    "No prayers here yet. Choose Pray this daily on any prayer, or add one here.",
  "myContent.allSaved": "All your favorites ({count})",
  "myContent.allDownloads": "All downloads ({count})",
  "myContent.what": "What to pray",
  "myContent.kind.hour": "An Hour of the Liturgy of the Hours",
  "myContent.kind.readings": "The day's readings",
  "myContent.chooseHour": "Which Hour",
  "myContent.remindMe": "Remind me",
  "myContent.remindMeDetail": "A notification at this time. Off, the prayer stays in Praying.",
  "myContent.prayerFromPage": "Or open any prayer and choose Pray this daily.",
  "myContent.findPrayer": "Find a prayer",
  "myContent.findNovena": "Find a novena",
  "myContent.findDevotion": "Find a devotion",
  "myContent.addToPraying": "Add to Praying",
  "myContent.saveChanges": "Save",
  "myContent.session.hint": "Marks this prayer as prayed today and goes back.",
  "myContent.session.undoHint": "Marks it as not prayed today.",
  "myContent.session.done": "Marked as prayed.",
  "myContent.session.undone": "Marked as not prayed.",
} as const;

export type V12DKey = keyof typeof v12den;
export type V12DDict = Record<V12DKey, string>;
