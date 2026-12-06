/**
 * Lane saved (1.3): the Saved tab, its five cards and their pages, saved readings, the sacrament paintings and the trimmed Profile (T1, R1, K1).
 * Spread after the base dictionary, the 1.1 parts and the 1.2 parts (../../en.ts), so a key here wins: a key
 * that changes a base word must be listed in ./overrides.ts. Every language file of this part has exactly
 * these keys (a missing or extra one is a type error).
 */
export const v13ben = {
  "tabs.saved": "Saved",
  "saved.prayers": "Prayers & Devotions",
  "saved.readings": "Saved Readings",
  "saved.saints": "Saints",
  "saved.sacraments": "Sacraments",
  "saved.journals": "Journals",
  "saved.prayersHint": "Your prayers and devotions, with their reminders.",
  "saved.readingsHint": "The days' readings you saved.",
  "saved.saintsHint": "Saints, Our Lady, popes and Doctors of the Church you saved.",
  "saved.sacramentsHint": "The sacraments you saved, each with its painting.",
  "saved.journalsHint": "Your journals.",
  "saved.all": "All saved content ({count})",
  "saved.allHint": "Everything you saved, with filters by kind.",
  "saved.empty.prayers": "No Prayers or Devotions",
  "saved.empty.readings": "No Readings",
  "saved.empty.saints": "No Saints",
  "saved.empty.sacraments": "No Sacraments",
  "saved.prayDailyHint": "Adds it to Prayers & Devotions in Saved, with a reminder every day.",
  "saved.prayDailyOnHint":
    "It is in Prayers & Devotions, in Saved. Opens its reminder: the time, the days, or remove it.",
  "saved.prayDailyAdded":
    "Added to Prayers & Devotions in Saved. A reminder comes every day at {time}.",
  "saved.prayNovenaHint":
    "Adds its nine days to Prayers & Devotions in Saved, with a reminder each day.",
  "saved.prayNovenaAdded":
    "Added to Prayers & Devotions in Saved for nine days, until {date}. A reminder comes each day at {time}.",
  "saved.removeNamed": "Remove {title} from Prayers & Devotions",
  "saved.action.remove": "Remove from Prayers & Devotions",
  "saved.said.reminderOff": "Reminder off for {title}. It stays in Prayers & Devotions.",
  "saved.said.removed": "{title} was removed from Prayers & Devotions.",
  "saved.said.added": "{title} was added to Prayers & Devotions.",
  "saved.removeTitle": "Remove from Prayers & Devotions?",
  "saved.removeBody":
    "“{title}” will be removed from Saved, with its reminder. Your downloads stay.",
  "saved.remindMeDetail":
    "A notification at this time. Off, the prayer stays in Prayers & Devotions.",
  "saved.addToPrayers": "Add to Prayers & Devotions",
  "saved.sacramentArt": "{name}: a detail of The Seven Sacraments by Rogier van der Weyden",
  "saved.sacramentHint": "Opens its page.",
  "savedReadings.saveHint": "Keeps these readings in Saved Readings, in Saved.",
  "savedReadings.savedHint": "They are in Saved Readings. Removes them, after asking.",
  "savedReadings.added": "{title} added to Saved Readings.",
  "savedReadings.removed": "{title} removed from Saved Readings.",
  "savedReadings.removeAsk": "Remove these readings from Saved Readings?",
  "savedReadings.openHint": "Opens that day's readings in the Calendar.",
  "savedReadings.removeNamed": "Remove {title} from Saved Readings",
  "savedReadings.action.remove": "Remove from Saved Readings",
  "profilePage.downloadsGroup": "Downloads",
} as const;

export type V13BKey = keyof typeof v13ben;
export type V13BDict = Record<V13BKey, string>;
