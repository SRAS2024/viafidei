/**
 * Ticket labels: Via Fidei counts its own tickets (#V5) and those in Spam (#S2). The stored
 * number stays a plain integer. Imports nothing, so client components may use it.
 */

export const TICKET_LETTER = "V";
export const SPAM_LETTER = "S";

export interface Numbered {
  number: number | null;
  spamNumber: number | null;
}

/** "V5", or "S2" for a ticket in Spam: what stands in an address and in an email's subject. */
export function ticketCode(ticket: Numbered): string {
  if (ticket.spamNumber !== null) return `${SPAM_LETTER}${ticket.spamNumber}`;
  return `${TICKET_LETTER}${ticket.number ?? 0}`;
}

/** "#V5", as it is shown and spoken. */
export function ticketLabel(ticket: Numbered): string {
  return `#${ticketCode(ticket)}`;
}

/** The ticket's page in the console. */
export function ticketHref(ticket: Numbered): string {
  return `/admin/support/${ticketCode(ticket)}`;
}

export type TicketRef =
  | { by: "number"; number: number; lettered: boolean }
  | { by: "spam"; number: number }
  | { by: "id"; id: string };

/** "V5", "#V5" (also as an address writes it, "%23V5"), "v5", "5", "#5" or "#S2"; null for anything else. */
export function parseTicketRef(
  value: string | null | undefined,
): Exclude<TicketRef, { by: "id" }> | null {
  const match = /^\s*(?:#|%23)?([A-Za-z]?)(\d{1,9})\s*$/.exec(value ?? "");
  if (match === null) return null;
  const number = Number(match[2]);
  if (number < 1) return null;
  const letter = (match[1] ?? "").toUpperCase();
  if (letter === "" || letter === TICKET_LETTER) {
    return { by: "number", number, lettered: letter !== "" };
  }
  return letter === SPAM_LETTER ? { by: "spam", number } : null;
}

/**
 * The same, or a ticket's id, which is what the console's own pages name a ticket by: a move
 * to Spam sets a number free, so a page left open may carry one that is another ticket's now.
 */
export function ticketRefParam(value: string | null | undefined): TicketRef | null {
  const ref = parseTicketRef(value);
  if (ref !== null) return ref;
  return /^[a-z0-9][a-z0-9-]{19,63}$/.test(value ?? "") ? { by: "id", id: value! } : null;
}

/** Every `[#12]` and `[#V12]` token taken out of a subject. */
export function withoutTokens(subject: string): string {
  return subject
    .replace(new RegExp(`\\s*\\[#[${TICKET_LETTER}${SPAM_LETTER}]?\\d{1,9}\\]\\s*`, "gi"), " ")
    .trim();
}
