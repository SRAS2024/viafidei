/**
 * Stream A (1.2): the four tabs, the Explore header (lockup, bell, search, menu), the bookshelf menu, the notifications panel and the Explore home page.
 * Spread after the base dictionary and the 1.1 parts (../../en.ts), so a key here wins: a key that
 * changes a base word must be listed in ./overrides.ts. Every language file of this part has
 * exactly these keys (a missing or extra one is a type error).
 */
export const v12aen = {
  "tabs.explore": "Explore",
  "tabs.myParish": "My Parish",
  "tabs.myContent": "My Content",
  "explore.lockup": "Via Fidei, Home",
  "explore.searchIn": "Search {section}",
  "explore.fact": "{label}: {value}",
  "menu.title": "Contents",
  "menu.hint": "Lists every part of Via Fidei.",
  "menu.inGroup": "Under {group}",
  "bell.label": "Notifications",
  "bell.hint": "Shows your notifications.",
  "bell.hintClose": "Hides your notifications.",
  "bell.unread": "Unread: {count}",
  "inbox.empty": "No notifications yet.",
  "inbox.emptyBody": "When a prayer you asked to be reminded of is due, it appears here.",
  "inbox.unread": "Unread",
  "inbox.today": "Today, {time}",
  "inbox.yesterday": "Yesterday, {time}",
  "notFound.action": "Go to the main page",
  "calendar.churchNote":
    "The main page and the Calendar follow the Church you choose. Where a Church's own calendar is not yet in Via Fidei, the app says so instead of showing another Church's days.",
} as const;

export type V12AKey = keyof typeof v12aen;
export type V12ADict = Record<V12AKey, string>;
