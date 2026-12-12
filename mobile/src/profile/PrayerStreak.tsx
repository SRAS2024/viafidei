import type { ReactNode } from "react";

/**
 * The prayer streak in Profile (1.4, design D6). Both draw themselves or nothing, so the pages
 * that hold them stand as they are while there is no streak to show. The skeleton's are null;
 * the streak lane draws them here.
 */

/**
 * The line under the member's name ("Prayer streak 🔥 5 days"), while a streak of two days or
 * more is alive. It brings its own space above it: without a streak nothing is left under the
 * name.
 */
export function PrayerStreak(): ReactNode {
  return null;
}

/**
 * Profile settings' "Erase prayer streak", while there are prayer days to erase. It stands in
 * the panels' column after Help & about, so it draws a panel of its own (Group) with its row.
 */
export function ErasePrayerStreakRow(): ReactNode {
  return null;
}
