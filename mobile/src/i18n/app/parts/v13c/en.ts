/**
 * Lane journals (1.3): journals in the Saved tab (J1).
 * Spread after the base dictionary, the 1.1 parts and the 1.2 parts (../../en.ts), so a key here wins: a key
 * that changes a base word must be listed in ./overrides.ts. Every language file of this part has exactly
 * these keys (a missing or extra one is a type error).
 */
export const v13cen = {
  "journals.empty": "No Journals",
  "journals.unavailable": "Journals aren't available yet.",
  "journals.open.hint": "Opens this journal.",
  "journals.new.hint": "Opens a blank journal to write in.",
  "journals.more": "More",
  "journals.more.hint": "Edit or delete this journal.",
  "journals.format": "Formatting",
  "journals.format.bold": "Bold",
  "journals.format.italic": "Italic",
  "journals.format.heading": "Heading",
  "journals.format.quote": "Quote",
  "journals.format.bullet": "Bulleted list",
  "journals.format.numbered": "Numbered list",
  "journals.format.hint": "Adds this mark to your writing at the cursor.",
  "journals.format.added": "{name} added.",
  "journals.body.hint": "The formatting buttons are above the keyboard.",
  "journals.titleRequired": "Add a title to save this journal.",
  "journals.saved": "Journal saved.",
  "journals.deleted": "Journal deleted.",
  "journals.deleteTitle": "Delete “{title}”?",
  "journals.deleteBody": "This cannot be undone.",
  "journals.date.hint": "Opens a calendar to choose the date.",
  "journals.discard": "Discard draft",
  "journals.discard.hint": "Clears the unsaved writing and starts again.",
  "journals.discarded": "Draft discarded.",
  "journals.gone": "This journal is no longer here.",
  "journals.quote": "Quote",
} as const;

export type V13CKey = keyof typeof v13cen;
export type V13CDict = Record<V13CKey, string>;
