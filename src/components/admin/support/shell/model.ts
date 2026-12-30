import type { TicketRow } from "@/lib/support/lists";
import {
  SPAM_PAGE,
  SUPPORT_LIST_INFO,
  SUPPORT_LISTS,
  type SupportList,
} from "@/lib/support/list-names";
import {
  SUPPORT_DONE,
  SUPPORT_ERRORS,
  isSupportDone,
  isSupportError,
  statedRefusal,
} from "@/lib/support/outcomes";
import { PAGE_WINDOW, type PageWindow } from "@/lib/support/pagination";

/**
 * Every word the Support area's frame and lists say, and every decision they
 * make, with no React in it: the Support sidebar's items and their counts,
 * the five lists' titles, captions and empty sentences, a ticket row's cells
 * in words, the page buttons, the assignment notice, and the `?done=` /
 * `?error=` line.
 *
 * Kept apart from the components so the tests can hold the words
 * directly, and so the two Client Components (the sidebar and
 * the Availability switch) and the Server Components share one source. It
 * imports only the Support desk's pure modules, and `TicketRow` as a type.
 *
 * Times are said in words a screen reader reads well — "3 hours ago", never
 * "3h"; a moment is written "Oct 26, 3:14 PM" in the reader's own zone by
 * the console's one `LocalTime` (`components/admin/LocalTime.tsx`).
 */

/** The three lists the sidebar counts. */
export interface SupportCounts {
  queue: number;
  mine: number;
  escalated: number;
}

/* ---------------------------------------------------------------------- */
/* Numbers and times in words                                               */
/* ---------------------------------------------------------------------- */

function plural(count: number, one: string, many = `${one}s`): string {
  return `${count.toLocaleString("en-US")} ${count === 1 ? one : many}`;
}

/** "1 ticket", "4 tickets", "1,000 tickets". */
export function ticketCount(count: number): string {
  return plural(count, "ticket");
}

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/**
 * How long ago, in words: "just now" under a minute (and for a moment a
 * clock running ahead puts in the future), then minutes, hours, days, weeks,
 * months and years — "2 hours ago", "1 week ago".
 */
export function ago(at: Date, now: Date): string {
  const elapsed = now.getTime() - at.getTime();
  if (!Number.isFinite(elapsed)) return "at an unknown time";
  if (elapsed < MINUTE) return "just now";
  if (elapsed < HOUR) return `${plural(Math.floor(elapsed / MINUTE), "minute")} ago`;
  if (elapsed < DAY) return `${plural(Math.floor(elapsed / HOUR), "hour")} ago`;
  const days = Math.floor(elapsed / DAY);
  if (days < 7) return `${plural(days, "day")} ago`;
  if (days < 30) return `${plural(Math.floor(days / 7), "week")} ago`;
  if (days < 365) return `${plural(Math.max(1, Math.floor(days / 30)), "month")} ago`;
  return `${plural(Math.floor(days / 365), "year")} ago`;
}

/* ---------------------------------------------------------------------- */
/* The Support sidebar                                                      */
/* ---------------------------------------------------------------------- */

/** Where the back arrow goes, and what it is called. */
export const BACK_TO_ADMIN = { href: "/admin", label: "Back to admin" } as const;

/** The Support sidebar's landmark name. */
export const SUPPORT_NAV_LABEL = "Support";

export interface SidebarItem {
  list: SupportList;
  label: string;
  href: string;
  /** This list's page is the one open (aria-current="page"). */
  current: boolean;
  /** The count beside it (Queue, Mine, Escalated), or null when it has none or it could not be read. */
  count: number | null;
}

/** Whether a list's page is the one at `pathname` — exactly: a ticket's page (`/admin/support/12`) is no list's. */
export function isCurrentList(pathname: string | null | undefined, list: SupportList): boolean {
  if (typeof pathname !== "string") return false;
  const trimmed = pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
  return trimmed === SUPPORT_LIST_INFO[list].path;
}

/** The five lists, in their order (Queue, Mine, Escalated, Closed, History). */
export function sidebarItems(
  pathname: string | null | undefined,
  counts: SupportCounts | null,
): SidebarItem[] {
  return SUPPORT_LISTS.map((list) => {
    const info = SUPPORT_LIST_INFO[list];
    const count =
      counts === null
        ? null
        : list === "queue" || list === "mine" || list === "escalated"
          ? counts[list]
          : null;
    return {
      list,
      label: info.label,
      href: info.path,
      current: isCurrentList(pathname, list),
      count:
        typeof count === "number" && Number.isFinite(count) && count >= 0
          ? Math.floor(count)
          : null,
    };
  });
}

/** One link of the Support sidebar. */
export interface NavItem {
  key: string;
  label: string;
  href: string;
  current: boolean;
  count: number | null;
}

function samePage(pathname: string | null | undefined, href: string): boolean {
  if (typeof pathname !== "string") return false;
  return (
    (pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname) === href
  );
}

/** The whole Support sidebar: the five lists, then Spam. */
export function navItems(
  pathname: string | null | undefined,
  counts: SupportCounts | null,
): NavItem[] {
  return [
    ...sidebarItems(pathname, counts).map(({ list, ...item }) => ({ key: list, ...item })),
    {
      key: "spam",
      label: SPAM_PAGE.label,
      href: SPAM_PAGE.path,
      current: samePage(pathname, SPAM_PAGE.path),
      count: null,
    },
  ];
}

/** What the sidebar link is called: "Queue, 4 tickets", or "History" with no count. */
export function sidebarName(item: Pick<SidebarItem, "label" | "count">): string {
  return item.count === null ? item.label : `${item.label}, ${ticketCount(item.count)}`;
}

/* ---------------------------------------------------------------------- */
/* The Availability switch                                                  */
/* ---------------------------------------------------------------------- */

export const AVAILABILITY_ENDPOINT = "/api/admin/support/availability";

export const AVAILABILITY_LABEL = "Availability";

export const AVAILABILITY_HINT =
  "When on, new tickets and tickets a person reopens can be assigned to you automatically, until you have 10 open. When off, none are. Tickets you already have stay yours either way.";

/** The visible state beside the switch; the switch itself says it as aria-checked. */
export function availabilityState(on: boolean): "On" | "Off" {
  return on ? "On" : "Off";
}

/** The sentence after the switch moved, the route's own (`SUPPORT_DONE`). */
export function availabilitySentence(on: boolean): string {
  return on ? SUPPORT_DONE.available : SUPPORT_DONE.unavailable;
}

/**
 * The sentence for a switch that did not move: the route's own refusal when
 * it sent one, else one written here from the status. Nothing a request
 * carried comes back in it.
 */
export function availabilityFailure(
  reply: { status: number; data: Record<string, unknown> | null } | null,
): string {
  if (reply === null) return "No connection. Availability was not changed.";
  const stated = statedRefusal(reply.data);
  if (stated !== null) return stated;
  if (reply.status === 401) return "Your admin session has ended. Sign in again.";
  if (reply.status === 403) return SUPPORT_ERRORS.forbidden;
  if (reply.status === 429) return SUPPORT_ERRORS.rate;
  return "That did not go through. Availability was not changed.";
}

/* ---------------------------------------------------------------------- */
/* The five lists                                                           */
/* ---------------------------------------------------------------------- */

/** One line under each list's heading: what it holds. */
export const LIST_ABOUT: Record<SupportList, string> = {
  queue: "Every Active ticket, assigned or not. Escalated and Closed tickets are not in the Queue.",
  mine: "Tickets assigned to you that are not closed: Active and Escalated.",
  escalated:
    "Escalated tickets. A reply does not close one; choose Closed in its status to close it.",
  closed: "Closed tickets, most recently closed first. A person’s answer reopens one as Active.",
  history: "Every ticket but the ones in Spam, newest first.",
};

const ORDER: Record<SupportList, string> = {
  queue: "oldest waiting first",
  mine: "oldest waiting first",
  escalated: "oldest waiting first",
  closed: "most recently closed first",
  history: "newest first",
};

/** When a list is empty, the one plain sentence it shows instead of a table. */
export const EMPTY_LIST: Record<SupportList, string> = {
  queue: "No Active tickets in the Queue.",
  mine: "No open tickets are assigned to you.",
  escalated: "No escalated tickets.",
  closed: "No closed tickets.",
  history: "No tickets yet.",
};

/** What a list says when it could not be read. */
export const LIST_PROBLEM = "The tickets could not be read just now. Reload the page to try again.";

/** The tab title (the admin layout's template adds the rest): "Queue · Support", "Closed, page 2 · Support". */
export function listTitle(list: SupportList, page = 1): string {
  const info = SUPPORT_LIST_INFO[list];
  const paged = info.paginated && Number.isSafeInteger(page) && page > 1 ? `, page ${page}` : "";
  return `${info.label}${paged} · Support`;
}

/**
 * The table's caption: the list, how many, in what order, and which page —
 * "Closed: 134 tickets, most recently closed first. Page 2 of 7."
 */
export function listCaption(
  list: SupportList,
  total: number,
  window: PageWindow | null,
  truncated: boolean,
  shown: number,
): string {
  const info = SUPPORT_LIST_INFO[list];
  const parts = [`${info.label}: ${ticketCount(total)}, ${ORDER[list]}.`];
  if (window !== null) parts.push(`Page ${window.page} of ${window.pageCount}.`);
  if (truncated) parts.push(`Showing the first ${shown.toLocaleString("en-US")}.`);
  return parts.join(" ");
}

/** The heading of the last column: when it closed in Closed, how long the person has waited everywhere else. */
export function lastColumnHeading(list: SupportList): string {
  return list === "closed" ? "Closed" : "Waiting since";
}

/* ---------------------------------------------------------------------- */
/* A ticket row, cell by cell                                               */
/* ---------------------------------------------------------------------- */

/** The subject, or words for a ticket without one. */
export function subjectText(subject: string): string {
  const trimmed = subject.trim();
  return trimmed.length === 0 ? "No subject" : trimmed;
}

/** Who wrote it: a signed-in member, or somebody who gave their address. */
export function customerStanding(row: Pick<TicketRow, "member">): "Member" | "Visitor" {
  return row.member ? "Member" : "Visitor";
}

const SOURCE_PHRASE: Record<string, string> = {
  site: "from the website",
  ios: "from the iPhone app",
  android: "from the Android app",
  email: "by email",
};

/** How it arrived, as a phrase: "from the iPhone app", "by email". */
export function sourcePhrase(source: string): string {
  return SOURCE_PHRASE[source] ?? "from the website";
}

/** The second line of the From cell: "Member, from the iPhone app", "By email". */
export function customerDetail(row: Pick<TicketRow, "member" | "source">): string {
  if (row.source === "email") return "By email";
  return `${customerStanding(row)}, ${sourcePhrase(row.source)}`;
}

/** The Assigned to cell: "You" for one's own, a name, or "Unassigned". */
export function assigneeText(assignee: TicketRow["assignee"], actorKey: string): string {
  if (assignee === null) return "Unassigned";
  return assignee.key === actorKey ? "You" : assignee.name;
}

/** The latest message's first line, or words when it has no text (a message of files alone). */
export function previewText(preview: string): string {
  return preview.trim().length === 0 ? "No text" : preview;
}

/** The last column's words for one row. */
export function lastColumnText(
  list: SupportList,
  row: Pick<TicketRow, "closedAt" | "waitingSince">,
  now: Date,
): { text: string; at: Date | null } {
  if (list === "closed")
    return row.closedAt === null
      ? { text: "Not recorded", at: null }
      : { text: ago(row.closedAt, now), at: row.closedAt };
  return row.waitingSince === null
    ? { text: "Not waiting", at: null }
    : { text: ago(row.waitingSince, now), at: row.waitingSince };
}

/* ---------------------------------------------------------------------- */
/* Spam, and what a search found                                            */
/* ---------------------------------------------------------------------- */

/** One row of such a table, in words: what the page draws and what the search route answers with. */
export interface MixedRow {
  key: string;
  label: string;
  href: string;
  subject: string;
  name: string;
  contact: string;
  state: string;
  lastMessage: { at: string; words: string };
  movedToSpam: { at: string; words: string } | null;
}

export function mixedRow(row: TicketRow, now: Date): MixedRow {
  return {
    key: row.id,
    label: row.label,
    href: row.href,
    subject: subjectText(row.subject),
    name: row.customerName.trim() === "" ? "No name" : row.customerName,
    contact: row.contact,
    state: row.statusLabel,
    lastMessage: { at: row.lastActivityAt.toISOString(), words: ago(row.lastActivityAt, now) },
    movedToSpam:
      row.spamAt === null ? null : { at: row.spamAt.toISOString(), words: ago(row.spamAt, now) },
  };
}

export const SPAM_ABOUT =
  "Tickets moved to Spam, the latest moved first. Whoever sent one can no longer write to Support. Open a ticket and choose Not spam to undo it.";

export const EMPTY_SPAM = "No tickets in Spam.";

export function spamCaption(total: number, more: boolean): string {
  return `Spam: ${more ? `the latest ${ticketCount(total)}, and there are more` : ticketCount(total)}, the latest moved first.`;
}

/** What a search says aloud: "3 tickets found." */
export function foundSentence(found: number, more: boolean): string {
  if (found === 0) return "No tickets found.";
  return more
    ? `The latest ${ticketCount(found)} found. There are more; type more of the name or the address.`
    : `${ticketCount(found)} found.`;
}

/* ---------------------------------------------------------------------- */
/* Page buttons                                                             */
/* ---------------------------------------------------------------------- */

/** A page's address: the list's own path for page 1, `?page=N` after. */
export function pageHref(path: string, page: number): string {
  return page <= 1 ? path : `${path}?page=${page}`;
}

export interface PageButton {
  page: number;
  href: string;
  /** "Page 3". */
  label: string;
  current: boolean;
}

export interface PaginationModel {
  /** `<`: where it goes and what it is called, or null when it is dimmed (the first window). */
  previous: { href: string; label: string } | null;
  /** `>`: likewise, or null when no page lies beyond this window. */
  next: { href: string; label: string } | null;
  /** The squares of this window, `1 2 3 4 5` or `6 7 8 9 10`. */
  pages: PageButton[];
}

export const PAGES_LABEL = "Pages";
export const PREVIOUS_PAGES = "Previous pages";
export const NEXT_PAGES = "Next pages";

function range(from: number, to: number): string {
  return from === to ? `page ${from}` : `${from} to ${to}`;
}

/**
 * The page buttons for one window, from `pageWindow` (`lib/support/pagination.ts`):
 * `<` goes to the first page of the window before and `>` to the first page
 * of the window after, each named with the pages it reaches ("Next pages, 6
 * to 10"); a dimmed one is named plainly ("Previous pages").
 */
export function paginationModel(path: string, window: PageWindow): PaginationModel {
  const previous = window.previousWindowPage;
  const next = window.nextWindowPage;
  return {
    previous:
      previous === null
        ? null
        : {
            href: pageHref(path, previous),
            label: `${PREVIOUS_PAGES}, ${range(previous, Math.min(previous + PAGE_WINDOW - 1, window.pageCount))}`,
          },
    next:
      next === null
        ? null
        : {
            href: pageHref(path, next),
            label: `${NEXT_PAGES}, ${range(next, Math.min(next + PAGE_WINDOW - 1, window.pageCount))}`,
          },
    pages: window.pages.map((page) => ({
      page,
      href: pageHref(path, page),
      label: `Page ${page}`,
      current: page === window.page,
    })),
  };
}

/* ---------------------------------------------------------------------- */
/* The assignment notice (Mine)                                             */
/* ---------------------------------------------------------------------- */

/** "Most recently assigned to you by Jane Doe", or "… automatically" when routing did it. */
export function assignmentLead(notice: {
  automatic: boolean;
  assignedByName: string | null;
}): string {
  const by = notice.assignedByName?.trim() ?? "";
  return notice.automatic || by.length === 0
    ? "Most recently assigned to you automatically"
    : `Most recently assigned to you by ${by}`;
}

/* ---------------------------------------------------------------------- */
/* The outcome line                                                         */
/* ---------------------------------------------------------------------- */

export interface ListOutcome {
  role: "status" | "alert";
  message: string;
}

function one(value: string | string[] | undefined): string | undefined {
  return typeof value === "string" ? value : undefined;
}

/**
 * The `?done=` / `?error=` a plain form was sent back with (the Availability
 * switch without JavaScript), as its sentence from the closed sets in
 * `lib/support/outcomes.ts`; a code not in them prints nothing, so nothing a
 * link carries reaches the screen. A refusal wins over a success.
 */
export function listOutcome(params: {
  done?: string | string[];
  error?: string | string[];
}): ListOutcome | null {
  const error = one(params.error);
  if (error !== undefined)
    return isSupportError(error) ? { role: "alert", message: SUPPORT_ERRORS[error] } : null;
  const done = one(params.done);
  if (done !== undefined && isSupportDone(done))
    return { role: "status", message: SUPPORT_DONE[done] };
  return null;
}
