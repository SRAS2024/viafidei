/**
 * A ticket's status, and the owner's rules for how it moves.
 *
 * Three values, stored as text (`SupportTicket.status`):
 *
 * - `active`    — in the Queue (unless somebody has it in Mine);
 * - `escalated` — in Escalated, until somebody chooses Closed or Active;
 * - `closed`    — in Closed, until the customer writes again.
 *
 * The rules (the owner's words):
 *
 * - replying to an Active ticket closes it (`statusAfterReply`);
 * - replying to an Escalated ticket keeps it Escalated — only choosing
 *   Closed closes it;
 * - when the customer replies, a Closed ticket reopens as Active and returns
 *   to the Queue; an Escalated one stays Escalated and an Active one stays
 *   Active (`statusAfterCustomerMessage`);
 * - the status pill sets any of the three, explicitly.
 *
 * This module imports nothing, so the console's client components (the
 * status pill, its hotkey) can use the same labels and the same prefix rule
 * as the server.
 */

/** Whether a ticket's row is in Spam: it can be read, and nothing else until it is taken out. */
export function inSpam(row: { spamAt?: Date | null }): boolean {
  return (row.spamAt ?? null) !== null;
}

export const TICKET_STATUSES = ["active", "escalated", "closed"] as const;

export type TicketStatus = (typeof TICKET_STATUSES)[number];

/** The open statuses: what Mine lists, and what counts toward an admin's ten. */
export const OPEN_STATUSES = ["active", "escalated"] as const;

/** What the pill and the lists say. */
export const STATUS_LABEL: Record<TicketStatus, string> = {
  active: "Active",
  escalated: "Escalated",
  closed: "Closed",
};

export function isTicketStatus(value: unknown): value is TicketStatus {
  return typeof value === "string" && (TICKET_STATUSES as readonly string[]).includes(value);
}

/** A stored status read back: anything unexpected reads as Active, the state that keeps a ticket in front of somebody. */
export function statusOf(stored: string | null | undefined): TicketStatus {
  return isTicketStatus(stored) ? stored : "active";
}

/** The status after an admin's reply is sent. */
export function statusAfterReply(current: TicketStatus): TicketStatus {
  return current === "active" ? "closed" : current;
}

/** The status after the customer writes again. */
export function statusAfterCustomerMessage(current: TicketStatus): TicketStatus {
  return current === "closed" ? "active" : current;
}

/**
 * The status the `s` hotkey's typed text names: the one status whose label
 * starts with it, ignoring case and surrounding spaces (`a`, `ac` → Active;
 * `e`, `esc` → Escalated; `c`, `cl`, `clo` → Closed), or null when it names
 * none — empty text included — and then nothing happens.
 */
export function statusForTyped(typed: string): TicketStatus | null {
  const wanted = typed.trim().toLowerCase();
  if (wanted === "") return null;
  const matches = TICKET_STATUSES.filter((status) =>
    STATUS_LABEL[status].toLowerCase().startsWith(wanted),
  );
  return matches.length === 1 ? (matches[0] as TicketStatus) : null;
}

/** Where a ticket comes from (`SupportTicket.channel`). */
export const CHANNELS = ["site", "ios", "android", "email"] as const;
export type Channel = (typeof CHANNELS)[number];

export const CHANNEL_LABEL: Record<Channel, string> = {
  site: "The website",
  ios: "The iPhone app",
  android: "The Android app",
  email: "Email",
};

export function isChannel(value: unknown): value is Channel {
  return typeof value === "string" && (CHANNELS as readonly string[]).includes(value);
}

export function channelLabel(channel: string): string {
  return isChannel(channel) ? CHANNEL_LABEL[channel] : CHANNEL_LABEL.site;
}
