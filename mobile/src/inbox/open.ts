import { hourOrFirstPage } from "@/hours/availability";
import { MY_CONTENT_PATH, pathFor, READINGS_PATH, type Reminder } from "@/reminders/model";
import { routeForIncoming } from "@/routes/links";
import { inOwningTab, owningTab, type Nav } from "@/routes/nav";
import { READINGS_SESSION, SESSION_ID } from "./completions";
import type { InboxEntry } from "./store";

/**
 * Where a reminder opens (1.2, C2): its prayer, IN My Content, with `?session=<reminderId>`, so
 * the page shows Back at the top left and Complete at the top right (src/components/Screen.tsx
 * draws src/inbox/SessionComplete.tsx), and Back returns to My Content. The day's readings
 * open on the calendar (it opens on today) as the session "readings"; a reminder with no page of
 * its own (a moment of prayer) opens My Content itself.
 */
const IN_MY_CONTENT = "/(tabs)/(content)";
const DATED = /^\d{4}-\d{2}-\d{2}$/;
/** Saved › Prayers & Devotions, in the Saved tab (src/mycontent/saved.ts SAVED_PAGES.prayers). */
const PRAYERS_IN_SAVED = `${IN_MY_CONTENT}/saved/prayers-devotions`;
/** The card Prayers & Devotions puts the screen reader on as it opens (`?card=<reminderId>`). */
export const CARD_PARAM = "card";
/**
 * When that was asked (`&opened=<ms>`): the page already open in the Saved tab is the one shown
 * again (its words change, it is not opened anew), and each opening puts the reader on the card.
 */
export const OPENED_PARAM = "opened";

/**
 * Pure and tested (1.5 round 5, lane bell): a reminder with no page of its own (a moment of
 * prayer) opened from the bell: its own card on Saved › Prayers & Devotions, which the screen
 * reader is put on as the page opens (in place of the heading), with Saved's first page under
 * it. Saved's first page itself would put the reader back on what was last pressed there.
 */
export function cardHref(reminderId: string): string {
  if (!SESSION_ID.test(reminderId)) return PRAYERS_IN_SAVED;
  return `${PRAYERS_IN_SAVED}?${CARD_PARAM}=${encodeURIComponent(reminderId)}`;
}

/**
 * Pure and tested: what a notification request id says (the scheduler's ids, model.ts):
 * `r:<reminderId>` (daily, weekly), `r:<reminderId>:<date>` (every two weeks) and
 * `readings:<date>`. Null for any other id.
 */
export function parseRequestId(
  id: string,
): { reminderId: string } | { readings: true; date: string } | null {
  const readings = /^readings:(\d{4}-\d{2}-\d{2})$/.exec(id);
  if (readings) return { readings: true, date: readings[1]! };
  const m = /^r:([^:]+)(?::(\d{4}-\d{2}-\d{2}))?$/.exec(id);
  if (m && SESSION_ID.test(m[1]!) && (!m[2] || DATED.test(m[2]))) return { reminderId: m[1]! };
  return null;
}

/** A page a notification or an inbox entry may open, or null (the link check refuses it). */
function safePath(url: unknown): string | null {
  if (typeof url !== "string") return null;
  if (url.split(/[?#]/)[0] === MY_CONTENT_PATH) return MY_CONTENT_PATH;
  const route = routeForIncoming(url);
  return route === "/" ? null : route;
}

/**
 * Pure and tested: the page `path` opened in My Content as the session `session` (a reminder's
 * id, or "readings"); a prayer's title goes along so the page is named the moment it opens. A
 * page My Content does not have (Profile's own) opens as itself, in its own tab.
 */
export function sessionHref(path: string, session: string, title?: string): string {
  const pathname = path.split(/[?#]/)[0] ?? path;
  if (pathname === MY_CONTENT_PATH || !SESSION_ID.test(session)) return MY_CONTENT_PATH;
  if (owningTab(`${pathname}?session=${session}`) !== "(content)") return inOwningTab(path);
  const query = [
    ...(title?.trim() ? [`title=${encodeURIComponent(title.trim().slice(0, 200))}`] : []),
    `session=${encodeURIComponent(session)}`,
  ];
  return `${IN_MY_CONTENT}${pathname}?${query.join("&")}`;
}

/**
 * The day's readings as a session (My Content's Praying, the readings' notification), opened
 * at the readings themselves (the calendar's `part=readings`), not at the calendar's top.
 */
export function readingsSessionHref(): string {
  return `${sessionHref(READINGS_PATH, READINGS_SESSION)}&part=readings`;
}

/** Pure and tested: a prayer of My Content opened to pray (null: it has no page, a moment of prayer). */
export function sessionHrefFor(r: Reminder): string | null {
  const path = pathFor(r);
  if (path === MY_CONTENT_PATH) return null;
  return sessionHref(path, r.id, r.kind === "prayer" ? r.prayer?.title : undefined);
}

/**
 * Pure and tested: the page a tapped notification opens. A reminder's (its data names it, or
 * its request id does: one scheduled by 1.1) opens as a session in My Content; null for any
 * other notification (the caller opens its `data.url` as before).
 */
export function notificationRoute(
  data: unknown,
  identifier: string,
  title?: string,
): string | null {
  const d = (data && typeof data === "object" ? data : {}) as Record<string, unknown>;
  const parsed = parseRequestId(identifier);
  // One notice for several prayers: all of them are in My Content.
  if (d.kind === "several") return MY_CONTENT_PATH;
  if (d.kind === "readings" || (parsed && "readings" in parsed)) return readingsSessionHref();
  const reminderId =
    typeof d.reminderId === "string" && SESSION_ID.test(d.reminderId)
      ? d.reminderId
      : parsed && "reminderId" in parsed
        ? parsed.reminderId
        : null;
  if (!reminderId) return null;
  const path = safePath(d.url);
  // A moment of prayer (in 1.1 its page was "/") opens My Content.
  if (!path || path === MY_CONTENT_PATH) return MY_CONTENT_PATH;
  // An item's reminder (a prayer, a novena, a devotion) is titled with the item's name; 1.1's
  // data had no kind, and its items were all prayers.
  const named = d.kind === "prayer" || path.startsWith("/prayers/");
  return sessionHref(path, reminderId, named ? title : undefined);
}

/**
 * The page an inbox entry opens (1.2 contract, refined by stream D): a reminder's prayer opens
 * in My Content as its session (Back + Complete), the readings on the calendar, a moment of
 * prayer at its own card on Saved › Prayers & Devotions (1.5 round 5); anything else at
 * its own page, in the tab that shows it. Null for an entry with no page of its own: tapping it
 * only closes the panel (it never opens a second main page).
 */
export function inboxHref(entry: InboxEntry): string | null {
  if (entry.kind === "readings") return readingsSessionHref();
  const path = safePath(entry.url);
  if (entry.reminderId && SESSION_ID.test(entry.reminderId)) {
    // A moment of prayer: its own card (1.5 round 5), not Saved's first page.
    if (!path || path === MY_CONTENT_PATH) return cardHref(entry.reminderId);
    // An item's reminder (a prayer, a novena, a devotion) is titled with the item's name.
    const named = entry.kind === "prayer" || path.startsWith("/prayers/");
    return sessionHref(path, entry.reminderId, named ? entry.title : undefined);
  }
  return path ?? null;
}

/**
 * Opens an entry (the bell's panel): My Content's first page stays under a prayer opened there,
 * so its Back arrow returns to My Content even when the tab had not been opened yet. False
 * (nothing opened) for an entry with no page of its own.
 */
export function openInboxEntry(nav: Pick<Nav, "push">, entry: InboxEntry): boolean {
  const href = inboxHref(entry);
  if (!href) return false;
  // A card asked for: each opening is its own (1.5 round 5).
  const opened = href.startsWith(`${PRAYERS_IN_SAVED}?${CARD_PARAM}=`)
    ? `${href}&${OPENED_PARAM}=${Date.now()}`
    : href;
  nav.push(hourOrFirstPage(opened), { withAnchor: true });
  return true;
}
