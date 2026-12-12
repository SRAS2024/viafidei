/**
 * Lane milestones (1.4): the Milestones pages. Spread after the base dictionary, the earlier
 * parts and v14 (../../en.ts), so a key here wins: a key that changes a base word must be
 * listed in ./overrides.ts. Every language file of this part has exactly these keys (a missing
 * or extra one is a type error).
 */
export const v14fen = {
  // The page.
  "milestones.toggle": "Milestones to show",
  "milestones.preset.first-communion": "First Holy Communion",
  "milestones.preset.reconciliation": "First Reconciliation",
  "milestones.preset.pilgrimage": "Pilgrimage",
  "milestones.preset.consecration-mary": "Consecration to Our Lady",
  "milestones.preset.retreat": "Spiritual Retreat",
  "milestones.preset.rosary-daily": "Daily Rosary habit",
  "milestones.preset.scripture-reading": "Completed Scripture reading",
  "milestones.preset.divine-mercy": "Divine Mercy Novena",
  "milestones.record.hint": "Records this milestone.",
  "milestones.add.hint": "Opens a page for its title and description.",
  "milestones.recorded": "Recorded milestones",
  "milestones.none": "None recorded yet.",
  // Said: how many are in the list, and what has just happened.
  "milestones.count.one": "{count} milestone recorded.",
  "milestones.count.few": "{count} milestones recorded.",
  "milestones.count.many": "{count} milestones recorded.",
  "milestones.count.other": "{count} milestones recorded.",
  "milestones.said.recorded": "“{name}” has been recorded.",
  "milestones.said.removed": "“{name}” has been removed from your milestones.",
  // Removing one.
  "milestones.removeNamed": "Remove “{name}” from your milestones",
  "milestones.removing": "Removing…",
  "milestones.goalStays": "The goal it came from stays completed.",
  // What did not work, and what to do about it.
  "milestones.unavailable": "Milestones aren't available yet.",
  "milestones.notLoaded":
    "This page could not be loaded because of a problem on our side. Nothing has been lost. Please try again in a moment.",
  "milestones.notUpdated":
    "Your milestones could not be updated because of a problem on our side. Showing what was saved on this device.",
  "milestones.noAnswer":
    "No answer came back, so this change may not be saved. Check your connection, then try again.",
  "milestones.rateLimited":
    "Too many changes in a short time, so nothing was changed. Wait a minute, then try again.",
  "milestones.recordFailed": "Could not record that milestone. Please try again.",
  "milestones.held":
    "This milestone is not recorded yet. Accept the current Terms & Conditions, and it will be recorded.",
  // A personal milestone's own page.
  "milestones.titleRequired": "Add a title to save this milestone.",
  "milestones.descriptionTooLong":
    "This description is {count} characters long and the limit is {max}. Shorten it, then save again. Nothing has been lost.",
  "milestones.form.noAnswer":
    "No answer came back, so this may not be saved yet. Your writing is still here. Check your connection, then save again.",
  "milestones.form.held":
    "This is not saved yet. Your writing is still here. Accept the current Terms & Conditions, and it will be saved.",
} as const;
export type V14FKey = keyof typeof v14fen;
export type V14FDict = Record<V14FKey, string>;
