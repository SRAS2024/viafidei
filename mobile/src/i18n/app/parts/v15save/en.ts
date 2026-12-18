/**
 * Lane save (1.5): "Favorite" is retired as the save action, as the owner asked. The box on a
 * page draws "Save", then "Saved" (the website's own words for it, site:common.saveItem and
 * site:common.savedItem, which the Save readings box already draws); what was a favorite is the
 * member's saved content, kept in Saved. Ids, routes, storage keys and the API keep their names.
 * The journal's own star (a member's favorite entries) is another thing and keeps its words.
 * Spread after the base dictionary and the earlier parts (../../en.ts). Every language file of
 * this part has exactly these keys (a missing or extra one is a type error).
 */
export const v15saveen = {
  /** The Save box's hint while the page is not saved. */
  "item.favoriteHint": "Keeps this page in Saved.",
  /** Said once the page is saved, and once it is taken away from the page's own box. */
  "item.favorited": "{title} saved.",
  "item.unfavorited": "{title} removed from your saved content.",
  /** All saved content: where it is kept, signed out and signed in. */
  "favorites.onThisPhone":
    "Kept on this device. Log in, and your saved content follows you to your other devices and to the website.",
  /** It names the box by the words it draws (site:common.saveItem). */
  "favorites.empty": "Nothing yet. Choose “Save” on any prayer, saint or guide to keep it here.",
  "favorites.synced":
    "Kept with your account: your saved content follows you to your other devices and to the website.",
  /** On a page that is no longer published, for one the member had saved. */
  "favorites.removeFromFavorites": "Remove from saved content",
  /** A card's Remove, as it is spoken. */
  "favorites.removeNamed": "Remove {title} from saved content",
  "favorites.removed": "{title} was removed from your saved content.",
  /** After a reminder for a prayer is added: the prayer is saved too, and downloaded. */
  "reminders.savedPrayer":
    "Reminder saved. The prayer is in Saved and is being downloaded for offline use.",
  /** The Save box's hint once the page is saved: pressing it asks before taking it away. */
  "item.savedHint": "It is in Saved. Removes it, after asking.",
  /** What the Save box asks before a saved page is taken away. */
  "item.removeAsk": "Remove this from your saved content?",
  /** The page that "All saved content (3)" in Saved opens: its title is the row's words. */
  "saved.allTitle": "All saved content",
  /** The name of that page's kinds (the chips over its list). */
  "saved.filterLabel": "Filter saved content by type",
} as const;

export type V15SaveDict = Record<keyof typeof v15saveen, string>;
