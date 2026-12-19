import type { BaseKey } from "../../en";

/** The base keys this part changes (defined again here in all 12 languages). */
export const OVERRIDES = [
  "item.favoriteHint",
  "item.favorited",
  "item.unfavorited",
  "favorites.onThisPhone",
  "favorites.empty",
  "favorites.synced",
  "favorites.removeFromFavorites",
  "favorites.removeNamed",
  "favorites.removed",
  "reminders.savedPrayer",
] as const satisfies readonly BaseKey[];
