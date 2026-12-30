/**
 * The Support area's five lists by name: what the Support sidebar draws and
 * what `listTickets` (`lists.ts`) reads. No imports, so the sidebar (a Client
 * Component) and the server agree on the names, the paths and which lists
 * have pages.
 */

export const SUPPORT_LISTS = ["queue", "mine", "escalated", "closed", "history"] as const;

export type SupportList = (typeof SUPPORT_LISTS)[number];

export function isSupportList(value: unknown): value is SupportList {
  return typeof value === "string" && (SUPPORT_LISTS as readonly string[]).includes(value);
}

/** Each list's name in the Support sidebar, its page, and whether it has pages. */
export const SUPPORT_LIST_INFO: Record<
  SupportList,
  { label: string; path: string; paginated: boolean }
> = {
  queue: { label: "Queue", path: "/admin/support", paginated: false },
  mine: { label: "Mine", path: "/admin/support/mine", paginated: false },
  escalated: { label: "Escalated", path: "/admin/support/escalated", paginated: true },
  closed: { label: "Closed", path: "/admin/support/closed", paginated: true },
  history: { label: "History", path: "/admin/support/history", paginated: true },
};

/** The entry after the lists. Its tickets have no number of their own, so they are in none of the five. */
export const SPAM_PAGE = { label: "Spam", path: "/admin/support/spam" } as const;

/**
 * What a link to a ticket is called, wherever tickets are listed (the five
 * lists, Spam, an account's page, Mine's notice, search): "Ticket
 * V12: A question about the rosary" — the label first, without its number sign, then the
 * subject — so VoiceOver's list of links reads one ticket per entry, each
 * the same way.
 */
export function ticketLinkName(label: string, subject: string): string {
  const trimmed = subject.replace(/\s+/g, " ").trim();
  return `Ticket ${label.replace(/^#/, "")}: ${trimmed === "" ? "No subject" : trimmed}`;
}

/** Where a plain form sent from the Support area goes when its own page is not a valid answer. */
export const SUPPORT_HOME = "/admin/support";

const PAGED_LISTS = Object.values(SUPPORT_LIST_INFO)
  .filter((info) => info.paginated)
  .map((info) => info.path);

/**
 * The Support area page a plain form (the Availability switch, posted without JavaScript)
 * was sent from, to send it back there: one of the five lists, with its `?page=N` when it
 * has pages, Spam, or a ticket (`/admin/support/V5`, `…/S2`, `…/5`, or its id). Anything
 * else, however it is written (another origin, `//host`, a backslash, an encoded character,
 * another admin page), is the Queue, so the field can never send anybody off the Support area.
 */
export function supportReturnPath(value: unknown): string {
  if (typeof value !== "string" || value.length > 100) return SUPPORT_HOME;
  const match =
    /^(\/admin\/support(?:\/(?:mine|escalated|closed|history|spam|[VS]?[1-9][0-9]{0,8}|[a-z0-9][a-z0-9-]{19,63}))?)(?:\?page=([1-9][0-9]{0,5}))?$/.exec(
      value,
    );
  if (match === null) return SUPPORT_HOME;
  const path = match[1] ?? SUPPORT_HOME;
  if (match[2] === undefined) return path;
  return PAGED_LISTS.includes(path) ? `${path}?page=${match[2]}` : path;
}

/**
 * What the desk says about an emailed ticket whose address is a member's: a From header
 * proves nothing, so the match is shown to the admin and grants the sender nothing.
 */
export function addressMatchNote(memberName: string): string {
  const name =
    memberName.trim() === "" ? "a Via Fidei account" : `the account of ${memberName.trim()}`;
  return `The address is the one on ${name}. That is not proof of who wrote.`;
}
